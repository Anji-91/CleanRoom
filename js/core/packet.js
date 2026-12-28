/* packet.js - CR—05 Packet Builder.
   Combines PDFs and images into one tidy PDF with a cover sheet and checklist.
   Optional exact-size limit is fail-closed: if we cannot meet it, no file is
   produced rather than silently giving you something a portal will reject. */
(function (root) {
  'use strict';

  var ns = root.CleanRoom || {};
  var Bytes = ns.Bytes || (typeof require === 'function' ? require('./bytes.js') : null);

  function pdfSafe(s) {
    return String(s == null ? '' : s).replace(/[^\x20-\x7e]/g, '?');
  }

  function wrapLines(text, font, size, maxWidth) {
    var words = pdfSafe(text).split(/\s+/).filter(Boolean);
    var lines = [];
    var cur = '';
    words.forEach(function (w) {
      var next = cur ? cur + ' ' + w : w;
      if (font.widthOfTextAtSize(next, size) <= maxWidth) { cur = next; return; }
      if (cur) lines.push(cur);
      cur = w;
    });
    if (cur) lines.push(cur);
    return lines;
  }

  /* Convert WebP to PNG/JPG using Canvas when available (browser only). */
  function normaliseImage(file, bytes) {
    var ext = Bytes.ext(file.name);
    if (ext === 'jpg' || ext === 'jpeg') return Promise.resolve({ bytes: bytes, type: 'jpg' });
    if (ext === 'png') return Promise.resolve({ bytes: bytes, type: 'png' });
    if (ext !== 'webp') return Promise.reject(new Error('Unsupported image in packet: ' + file.name));
    if (typeof createImageBitmap !== 'function') {
      return Promise.reject(new Error('This browser cannot include WebP in a PDF. Convert to JPG or PNG first.'));
    }
    return createImageBitmap(new Blob([bytes], { type: 'image/webp' })).then(function (img) {
      var c = document.createElement('canvas');
      c.width = img.width; c.height = img.height;
      c.getContext('2d').drawImage(img, 0, 0);
      return new Promise(function (resolve, reject) {
        c.toBlob(function (blob) {
          if (!blob) return reject(new Error('Could not convert ' + file.name));
          blob.arrayBuffer().then(function (ab) { resolve({ bytes: new Uint8Array(ab), type: 'png' }); }, reject);
        }, 'image/png');
      });
    });
  }

  function drawCover(doc, opts, font, bold, W, H, M, fileNames) {
    var page = doc.addPage([W, H]);
    var blue = root.PDFLib.rgb(0.09, 0.35, 0.59);
    var red = root.PDFLib.rgb(0.71, 0.21, 0.16);
    var ink = root.PDFLib.rgb(0.08, 0.15, 0.18);
    page.drawRectangle({ x: 0, y: H - 5, width: W, height: 5, color: blue });

    var y = H - M - 18;
    page.drawText('CLEANROOM  /  FILE PACKET', { x: M, y: y, size: 9, font: bold, color: blue });
    y -= 26;
    var title = opts.title && String(opts.title).trim() ? String(opts.title).trim() : 'Document Packet';
    wrapLines(title, bold, 20, W - 2 * M).forEach(function (line) {
      page.drawText(line, { x: M, y: y, size: 20, font: bold, color: ink });
      y -= 26;
    });
    y -= 6;
    page.drawText('Prepared ' + new Date().toLocaleDateString(), { x: M, y: y, size: 10, font, color: ink });
    y -= 14;
    if (opts.recipient && String(opts.recipient).trim()) {
      wrapLines('For: ' + String(opts.recipient).trim(), font, 10, W - 2 * M).forEach(function (line) {
        page.drawText(line, { x: M, y: y, size: 10, font, color: ink });
        y -= 14;
      });
    }
    y -= 16;
    page.drawLine({ start: { x: M, y: y }, end: { x: W - M, y: y }, thickness: 0.8, color: blue });
    y -= 22;

    if (opts.checklist !== false) {
      page.drawText('CONTENTS CHECKLIST', { x: M, y: y, size: 10, font: bold, color: blue });
      y -= 20;
      fileNames.forEach(function (name, i) {
        var line = (i + 1) + '.  ' + pdfSafe(name);
        wrapLines(line, font, 10, W - 2 * M - 18).forEach(function (part, k) {
          page.drawText(k === 0 ? part : '   ' + part, { x: M, y: y, size: 10, font, color: ink });
          y -= 14;
        });
      });
      y -= 18;
      page.drawRectangle({ x: M, y: y - 22, width: 150, height: 30, borderColor: red, borderWidth: 1.5 });
      page.drawText('0 BYTES SENT', { x: M + 12, y: y - 10, size: 9, font: bold, color: red });
    }
  }

  async function build(items, options) {
    var PDFLib = root.PDFLib;
    if (!PDFLib) throw new Error('PDF engine (lib/pdf-lib.min.js) is not loaded.');
    options = options || {};
    if (!items.length) throw new Error('Add at least one file to build a packet.');
    var maxKB = Number(options.maxKB) || 0;
    var scale = 1;

    function attempt() {
      return (async function () {
        var doc = await PDFLib.PDFDocument.create({ producer: 'CleanRoom (offline)', creator: 'CleanRoom' });
        var font = await doc.embedFont(PDFLib.StandardFonts.Helvetica);
        var bold = await doc.embedFont(PDFLib.StandardFonts.HelveticaBold);
        var isLetter = options.paper === 'letter';
        var W = isLetter ? 612 : 595.28;
        var H = isLetter ? 792 : 841.89;
        var M = 48;
        var names = [];
        var pdfCount = 0;
        var imgCount = 0;

        // Cover sheet with the chosen order
        var displayNames = [];
        for (var p = 0; p < items.length; p++) {
          displayNames.push(items[p].file.name);
        }
        if (options.cover !== false) drawCover(doc, options, font, bold, W, H, M, displayNames);

        // Add each source in order
        for (var i = 0; i < items.length; i++) {
          var file = items[i].file;
          var bytes = items[i].bytes;
          var ext = Bytes.ext(file.name);
          if (ext === 'pdf') {
            var src = await PDFLib.PDFDocument.load(bytes, { updateMetadata: false });
            var pages = await doc.copyPages(src, src.getPageIndices());
            pages.forEach(function (page) { doc.addPage(page); });
            pdfCount += pages.length;
            names.push(file.name);
          } else {
            var img = await normaliseImage(file, bytes);
            var embedded = img.type === 'png'
              ? await doc.embedPng(img.bytes)
              : await doc.embedJpg(img.bytes);
            var iw = embedded.width, ih = embedded.height;
            var maxW = W - 2 * M, maxH = H - 2 * M;
            var fit = Math.min(1, (maxW * scale) / iw, (maxH * scale) / ih);
            var dw = iw * fit, dh = ih * fit;
            var page2 = doc.addPage([W, H]);
            page2.drawImage(embedded, { x: (W - dw) / 2, y: (H - dh) / 2, width: dw, height: dh });
            imgCount++;
            names.push(file.name);
          }
        }
        var out = await doc.save({ useObjectStreams: false, updateMetadata: false });
        return { bytes: Bytes.toBytes(out), pages: doc.getPageCount(), pdfCount: pdfCount, imgCount: imgCount, names: names };
      })();
    }

    var result = await attempt();
    if (maxKB > 0 && result.bytes.length > maxKB * 1024) {
      // Only retry by shrinking embedded images; PDF pages cannot be re-compressed here.
      for (var step = 0; step < 4 && result.bytes.length > maxKB * 1024 && result.imgCount > 0; step++) {
        scale *= 0.72;
        result = await attempt();
      }
    }
    if (maxKB > 0 && result.bytes.length > maxKB * 1024) {
      throw new Error('Packet is ' + Bytes.formatBytes(result.bytes.length) +
        ', above the ' + maxKB + ' KB limit. No file was produced — split the packet or raise the limit.');
    }
    // Strip all metadata from the assembled PDF before returning.
    var Metadata = root.CleanRoom && root.CleanRoom.Metadata;
    if (Metadata) {
      var clean = await Metadata.scrubPdf(result.bytes);
      result.bytes = clean.bytes;
    }
    result.scale = scale;
    return result;
  }

  var api = { build: build, normaliseImage: normaliseImage, pdfSafe: pdfSafe };
  ns.Packet = api;
  root.CleanRoom = ns;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
