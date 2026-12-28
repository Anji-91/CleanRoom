/* metadata.js - find and remove hidden personal data from common files.
   Returns { bytes, found: [human-readable names], note: string }.
   Every step happens in memory on your device. Nothing is sent anywhere. */
(function (root) {
  'use strict';

  var ns = root.CleanRoom || {};
  var Bytes = ns.Bytes || (typeof require === 'function' ? require('./bytes.js') : null);
  var Zip = ns.Zip || (typeof require === 'function' ? require('./zip.js') : null);
  var ZipRead = ns.ZipRead || (typeof require === 'function' ? require('./zipread.js') : null);

  function ascii(bytes, start, end) {
    var out = '';
    for (var i = start; i < end && i < bytes.length; i++) out += String.fromCharCode(bytes[i]);
    return out;
  }

  function u32be(b, p) {
    return ((b[p] << 24) | (b[p + 1] << 16) | (b[p + 2] << 8) | b[p + 3]) >>> 0;
  }

  function u32le(b, p) {
    return (b[p] | (b[p + 1] << 8) | (b[p + 2] << 16) | (b[p + 3] << 24)) >>> 0;
  }

  function u16be(b, p) {
    return (b[p] << 8) | b[p + 1];
  }

  function u16le(b, p) {
    return b[p] | (b[p + 1] << 8);
  }

  /* ---------- JPEG: APP1 EXIF/XMP, APP13 IPTC, COM comments ---------- */
  function scrubJpeg(input) {
    var b = Bytes.toBytes(input);
    if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) return null;
    var out = [b.slice(0, 2)];
    var found = [];
    var p = 2;

    while (p + 4 <= b.length) {
      if (b[p] !== 0xff) { out.push(b.slice(p)); break; }
      var m = p;
      while (m < b.length && b[m] === 0xff) m++;
      if (m >= b.length) break;
      var marker = b[m];
      if (marker === 0xd9 || marker === 0xda || (marker >= 0xd0 && marker <= 0xd7)) {
        // Start of Scan or end marker: the image data that follows is untouched.
        out.push(b.slice(p));
        break;
      }
      var len = u16be(b, m + 1);
      if (len < 2 || m + 1 + len > b.length) { out.push(b.slice(p)); break; }
      var segStart = m - p;
      var segEnd = m + 1 + len;
      var segment = b.slice(m + 1, segEnd);
      var head = ascii(segment, 2, Math.min(segment.length, 42));
      var label = null;

      if (marker === 0xe1 && head.indexOf('Exif\0\0') === 0) label = 'EXIF (camera, date, GPS)';
      else if (marker === 0xe1 && head.indexOf('http://ns.adobe.com/xap/1.0/') === 0) label = 'XMP metadata';
      else if (marker === 0xed && head.indexOf('Photoshop 3.0') === 0) label = 'Photoshop / IPTC metadata';
      else if (marker === 0xfe) label = 'JPEG comment';

      if (label) {
        found.push(label + ' (' + Bytes.formatBytes(len + 2) + ')');
      } else {
        out.push(b.slice(p + segStart, p + segEnd));
      }
      p = segEnd;
    }
    return { bytes: Bytes.concat(out), found: found, note: 'JPEG image' };
  }

  /* ---------- PNG: text, time and EXIF chunks ---------- */
  function scrubPng(input) {
    var b = Bytes.toBytes(input);
    var sig = [137, 80, 78, 71, 13, 10, 26, 10];
    if (b.length < 8) return null;
    for (var k = 0; k < 8; k++) if (b[k] !== sig[k]) return null;

    var out = [b.slice(0, 8)];
    var found = [];
    var labels = {
      eXIf: 'EXIF (camera, date, GPS)',
      tEXt: 'PNG text metadata',
      iTXt: 'PNG international text metadata',
      zTXt: 'PNG compressed text metadata',
      tIME: 'PNG last-modified time'
    };
    var p = 8;
    while (p + 12 <= b.length) {
      var len = u32be(b, p);
      var type = ascii(b, p + 4, p + 8);
      var end = p + 12 + len;
      if (end > b.length) break;
      if (labels[type]) {
        found.push(labels[type] + ' (' + Bytes.formatBytes(len + 12) + ')');
      } else {
        out.push(b.slice(p, end));
      }
      if (type === 'IEND') break;
      p = end;
    }
    return { bytes: Bytes.concat(out), found: found, note: 'PNG image' };
  }

  /* ---------- WebP: EXIF / XMP / comment chunks ---------- */
  function scrubWebp(input) {
    var b = Bytes.toBytes(input);
    if (b.length < 16 || ascii(b, 0, 4) !== 'RIFF' || ascii(b, 8, 12) !== 'WEBP') return null;
    var outHeader = b.slice(0, 12);
    var chunks = [b.slice(0, 12)];
    var found = [];
    var labels = { EXIF: 'EXIF (camera, date, GPS)', 'XMP ': 'XMP metadata', ICMT: 'WebP comment' };
    var p = 12;
    while (p + 8 <= b.length) {
      var id = ascii(b, p, p + 4);
      var size = u32le(b, p + 4);
      var padded = size + (size % 2);
      var end = p + 8 + padded;
      if (end > b.length) break;
      if (labels[id]) found.push(labels[id] + ' (' + Bytes.formatBytes(size + 8) + ')');
      else chunks.push(b.slice(p, end));
      p = end;
    }
    var body = Bytes.concat(chunks.slice(1));
    var result = new Uint8Array(outHeader.length + body.length);
    result.set(outHeader);
    result.set(body, outHeader.length);
    var view = new DataView(result.buffer);
    view.setUint32(4, result.length - 8, true);
    return { bytes: result, found: found, note: 'WebP image' };
  }

  /* ---------- PDF: Info dictionary + XMP Metadata ---------- */
  function scrubPdf(input) {
    var b = Bytes.toBytes(input);
    if (!(ascii(b, 0, 5) === '%PDF-')) return null;
    var PDFLib = root.PDFLib;
    if (!PDFLib) throw new Error('PDF engine (lib/pdf-lib.min.js) is not loaded.');

    var found = [];
    var raw = Bytes.text(b);
    if (/\/Metadata\b/.test(raw)) found.push('Embedded XMP metadata');

    return PDFLib.PDFDocument.load(b, { updateMetadata: false })
      .then(function (doc) {
        var fields = [
          ['getTitle', 'PDF title'], ['getAuthor', 'PDF author'],
          ['getSubject', 'PDF subject'], ['getKeywords', 'PDF keywords'],
          ['getCreator', 'PDF creator application'], ['getProducer', 'PDF producer'],
          ['getCreationDate', 'PDF creation date'], ['getModDate', 'PDF modification date']
        ];
        fields.forEach(function (pair) {
          var value;
          try { value = doc[pair[0]](); } catch (e) { value = null; }
          // Report the field name only, never echo private values into the proof slip.
          if (value) found.push(pair[1] + ' (cleared)');
          try { doc[pair[0].replace('get', 'set')](''); } catch (e) { /* optional field */ }
        });

        try {
          var metaRef = doc.catalog.get(PDFLib.PDFName.of('Metadata'));
          if (metaRef) {
            doc.catalog.delete(PDFLib.PDFName.of('Metadata'));
            if (metaRef instanceof PDFLib.PDFRef && doc.context.delete) {
              doc.context.delete(metaRef);
            }
          }
        } catch (e) { /* best effort */ }

        return doc.save({ useObjectStreams: false, updateMetadata: false });
      })
      .then(function (outBytes) {
        return { bytes: Bytes.toBytes(outBytes), found: found, note: 'PDF document' };
      });
  }

  /* ---------- Office files (.docx / .xlsx / .pptx) are ZIPs of XML ---------- */
  var CORE_TAGS = 'dc:creator|cp:lastModifiedBy|dc:title|dc:subject|dc:description|' +
                  'cp:keywords|cp:category|cp:contentStatus|dcterms:created|dcterms:modified';
  var APP_TAGS = 'Company|Manager';

  function stripXmlTags(xml, tagPattern) {
    var removed = [];
    var re = new RegExp('<(' + tagPattern + ')(\\s[^>]*)?>[\\s\\S]*?<\\/\\1\\s*>', 'gi');
    xml = xml.replace(re, function (match, name) {
      removed.push(name);
      return '';
    });
    var selfRe = new RegExp('<(' + tagPattern + ')(\\s[^>]*)?\\/>', 'gi');
    xml = xml.replace(selfRe, function (match, name) {
      removed.push(name);
      return '';
    });
    return { xml: xml, removed: removed };
  }

  function scrubOffice(input) {
    var b = Bytes.toBytes(input);
    if (!ZipRead.isZip(b)) return null;
    return ZipRead.readZip(b).then(function (entries) {
      var names = entries.map(function (e) { return e.name; });
      var isOffice = names.indexOf('[Content_Types].xml') >= 0;
      if (!isOffice) return null;

      var found = [];
      var kept = [];
      entries.forEach(function (entry) {
        var n = entry.name;
        if (/^docProps\/thumbnail\./i.test(n) ||
            /(^|\/)comments?[0-9]*\.xml$/i.test(n) ||
            /^word\/people\.xml$/i.test(n) ||
            /^docProps\/custom\.xml$/i.test(n) ||
            /^ppt\/notesSlides\/notesSlide[0-9]+\.xml$/i.test(n)) {
          found.push('Removed hidden part: ' + n);
          return;
        }
        if (n === 'docProps/core.xml' || n === 'docProps/app.xml') {
          var pattern = n === 'docProps/core.xml' ? CORE_TAGS : APP_TAGS;
          var res = stripXmlTags(Bytes.text(entry.data), pattern);
          res.removed.forEach(function (tag) { found.push('Removed ' + tag + ' from ' + n); });
          kept.push({ name: n, data: Bytes.utf8(res.xml) });
          return;
        }
        kept.push(entry);
      });
      return { bytes: Zip.createZip(kept), found: found, note: 'Office document' };
    });
  }

  /* ---------- Plain text: optional email / phone redaction ---------- */
  var TEXT_EXT = { txt: 1, md: 1, csv: 1, html: 1, htm: 1, json: 1, log: 1, xml: 1, srt: 1, vtt: 1 };

  function scrubText(input, filename, redactPii) {
    var ext = Bytes.ext(filename);
    if (!TEXT_EXT[ext]) return null;
    var content = Bytes.text(input);
    var found = [];
    if (redactPii) {
      var before = content;
      content = content.replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, function () {
        found.push('Email address');
        return '[email hidden]';
      });
      content = content.replace(/(^|[^\d])(\+?\d[\d\s().-]{8,}\d)(?!\d)/g, function (match, beforeChar) {
        found.push('Phone number');
        return beforeChar + '[phone hidden]';
      });
      if (before !== content && found.length === 0) found.push('Contact details');
    }
    return { bytes: Bytes.utf8(content), found: found, note: 'Text file' };
  }

  function scrubFile(bytes, filename, options) {
    options = options || {};
    var p = Promise.resolve(null);
    var ext = Bytes.ext(filename);

    if (ext === 'jpg' || ext === 'jpeg') p = Promise.resolve(scrubJpeg(bytes));
    else if (ext === 'png') p = Promise.resolve(scrubPng(bytes));
    else if (ext === 'webp') p = Promise.resolve(scrubWebp(bytes));
    else if (ext === 'pdf') p = Promise.resolve(scrubPdf(bytes));
    else if (['docx', 'xlsx', 'pptx'].indexOf(ext) >= 0) p = Promise.resolve(scrubOffice(bytes));
    else p = Promise.resolve(null);

    return p.then(function (res) {
      if (res) return res;
      var textRes = scrubText(bytes, filename, options.redactPii);
      if (textRes) return textRes;
      return {
        bytes: Bytes.toBytes(bytes), found: [],
        note: 'Unsupported format - copied unchanged (nothing removed)'
      };
    });
  }

  var api = {
    scrubJpeg: scrubJpeg, scrubPng: scrubPng, scrubWebp: scrubWebp,
    scrubPdf: scrubPdf, scrubOffice: scrubOffice, scrubText: scrubText,
    scrubFile: scrubFile
  };
  ns.Metadata = api;
  root.CleanRoom = ns;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
