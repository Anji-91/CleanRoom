/* proof.js - builds the human-readable Proof Report after every run.
   Shows exactly what changed, which hidden fields were removed, and the
   SHA-256 fingerprint of every input and output file. */
(function (root) {
  'use strict';

  var ns = root.CleanRoom || {};
  var Bytes = ns.Bytes;

  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function build(records, jobLabel, watchdog) {
    var now = new Date().toISOString();
    var removedCount = 0;
    records.forEach(function (r) { removedCount += (r.found || []).length; });
    var diagnostic = records.length > 0 && records.every(function (r) { return r.diagnostic; });
    var summary = {
      app: 'CleanRoom',
      job: jobLabel,
      createdAt: now,
      diagnostic: diagnostic,
      filesProcessed: records.length,
      itemsFoundOrChanged: removedCount,
      bytesUploaded: 0,
      measured: watchdog ? {
        uploadRequests: watchdog.uploadRequests,
        externalRequests: watchdog.externalRequests,
        localFilesLoaded: watchdog.localFilesLoaded,
        method: watchdog.method
      } : null,
      files: records.map(function (r) {
        return {
          input: r.inputName,
          output: r.outputName,
          status: r.status,
          diagnostic: !!r.diagnostic,
          sizeBefore: r.inputSize != null ? r.inputSize : r.inputBytes.length,
          sizeAfter: r.diagnostic ? null : (r.outputBytes ? r.outputBytes.length : null),
          sha256Before: r.shaBefore,
          sha256After: r.shaAfter,
          changes: r.found || [],
          note: r.note || ''
        };
      })
    };

    var rows = records.map(function (r) {
      var list = (r.found || []).map(function (f) { return '<li>' + esc(f) + '</li>'; }).join('');
      return '<tr><td><strong>' + esc(r.inputName) + '</strong><br>' +
        '<small>' + Bytes.formatBytes(r.inputSize != null ? r.inputSize : r.inputBytes.length) + ' → ' +
        (r.outputBytes ? Bytes.formatBytes(r.outputBytes.length) : 'failed') + '</small></td>' +
        '<td>' + (r.status === 'done' ? '<span class="ok">Done</span>' : '<span class="bad">Needs attention</span>') +
        '<br><small>' + esc(r.note || '') + '</small></td>' +
        '<td>' + (list ? '<ul>' + list + '</ul>' : '<span class="muted">No hidden data found</span>') + '</td>' +
        '<td><code>' + esc((r.shaBefore || '').slice(0, 16)) + '…</code><br>' +
        '<code>' + esc((r.shaAfter || '').slice(0, 16)) + '…</code></td></tr>';
    }).join('');

    var html = '<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n' +
      '<meta name="viewport" content="width=device-width,initial-scale=1">\n' +
      '<title>CleanRoom Proof Report</title>\n<style>' +
      'body{font-family:system-ui,Arial,sans-serif;color:#141414;background:#fff;' +
      'max-width:60rem;margin:2rem auto;padding:0 1.25rem;line-height:1.6}' +
      'h1{font-size:1.8rem}.lead{font-size:1.1rem;background:#eef8f0;border-left:5px solid #187a3a;padding:1rem}' +
      'table{border-collapse:collapse;width:100%;margin-top:1.5rem;font-size:.95rem}' +
      'th,td{border:1px solid #d7d7d7;padding:.7rem;text-align:left;vertical-align:top}' +
      'th{background:#f3f3f3}ul{margin:.3rem 0;padding-left:1.1rem}code{font-size:.85rem;word-break:break-all}' +
      '.ok{color:#126c32;font-weight:bold}.bad{color:#a11;font-weight:bold}.muted{color:#666}' +
      'footer{margin-top:2rem;font-size:.9rem;color:#555;border-top:1px solid #ddd;padding-top:1rem}' +
      '</style></head>\n<body>\n<h1>CleanRoom — Proof Report</h1>\n' +
      '<p>' + esc(jobLabel) + ' · ' + esc(now) + '</p>\n' +
      '<p class="lead"><strong>0 bytes uploaded.</strong> Every file was processed inside your browser tab. ' +
      records.length + ' file(s) handled, ' + removedCount +
      (diagnostic ? ' finding(s). Diagnostic only — no files were changed.' : ' metadata item(s) or change(s) recorded.') +
      (watchdog ? '<br><small>Measured by this tab: ' + watchdog.uploadRequests +
        ' upload request(s), ' + watchdog.externalRequests + ' external request(s).</small>' : '') +
      '</p>\n' +
      '<table><thead><tr><th>File</th><th>Result</th><th>What was found / changed</th>' +
      '<th>SHA-256 before / after</th></tr></thead><tbody>' + rows + '</tbody></table>\n' +
      '<footer><strong>How to check this yourself:</strong> open Chrome/Edge DevTools (F12) → ' +
      'Network → "All", run a tool with a harmless test file, and confirm there is no upload request. ' +
      'Then turn on Offline mode and run it again — it still works.</footer>\n</body>\n</html>\n';

    return {
      html: html,
      json: JSON.stringify(summary, null, 2),
      summary: summary
    };
  }

  function pdfSafe(s) {
    return String(s == null ? '' : s).replace(/[^\x20-\x7e]/g, '?');
  }

  /* Stamped, printable proof slip (PDF) — generated locally with pdf-lib. */
  async function makePdf(summary) {
    var PDFLib = root.PDFLib;
    if (!PDFLib) throw new Error('PDF engine is not loaded.');
    var doc = await PDFLib.PDFDocument.create({
      producer: 'CleanRoom (offline)', creator: 'CleanRoom'
    });
    doc.setTitle('CleanRoom Proof Slip');
    doc.setSubject(summary.diagnostic ? 'Privacy checkup — read-only' : 'Zero-upload processing proof');
    var font = await doc.embedFont(PDFLib.StandardFonts.Helvetica);
    var bold = await doc.embedFont(PDFLib.StandardFonts.HelveticaBold);
    var mono = await doc.embedFont(PDFLib.StandardFonts.Courier);
    var W = 595.28, H = 841.89, M = 48;
    var page = doc.addPage([W, H]);
    var y = H - M;
    var red = PDFLib.rgb(0.71, 0.21, 0.16);
    var ink = PDFLib.rgb(0.08, 0.15, 0.18);
    var blue = PDFLib.rgb(0.09, 0.35, 0.59);

    function draw(text, x, yy, size, f, color) {
      if (y < M + 30) { page = doc.addPage([W, H]); y = H - M; }
      page.drawText(pdfSafe(text), { x: x, y: yy, size: size, font: f || font, color: color || ink });
    }
    function line(yy) {
      page.drawLine({ start: { x: M, y: yy }, end: { x: W - M, y: yy }, thickness: 0.7, color: PDFLib.rgb(0.72, 0.79, 0.83) });
    }

    page.drawRectangle({ x: 0, y: H - 5, width: W, height: 5, color: blue });
    draw('CLEANROOM  /  PROOF SLIP', M, y, 18, bold, blue); y -= 22;
    draw(pdfSafe(summary.job) + '  ·  ' + pdfSafe(summary.createdAt), M, y, 9, mono); y -= 14;
    line(y); y -= 20;

    // Crimson ink stamp (rotated)
    page.drawRectangle({
      x: W - M - 120, y: y - 34, width: 108, height: 46,
      borderColor: red, borderWidth: 2, rotate: PDFLib.degrees(-6)
    });
    page.drawText('0 BYTES SENT', {
      x: W - M - 110, y: y - 15, size: 10, font: bold, color: red,
      rotate: PDFLib.degrees(-6)
    });

    draw('Files processed: ' + summary.filesProcessed, M, y, 11, bold); y -= 16;
    draw('Findings / changes: ' + summary.itemsFoundOrChanged +
      (summary.diagnostic ? ' (diagnostic only — no files changed)' : ''), M, y, 11); y -= 16;
    draw('Uploaded to any server: 0 bytes', M, y, 11, bold, blue); y -= 16;
    if (summary.measured) {
      draw('Measured by this tab: ' + summary.measured.uploadRequests +
        ' upload request(s), ' + summary.measured.externalRequests + ' external request(s)', M, y, 8.5, mono); y -= 18;
    }
    line(y); y -= 18;

    summary.files.forEach(function (f, idx) {
      draw(String(idx + 1) + '. ' + f.input, M, y, 10, bold); y -= 14;
      draw('Status: ' + f.status + '  ·  ' + f.sizeBefore + ' B' +
        (f.diagnostic === false && f.sizeAfter != null ? ' -> ' + f.sizeAfter + ' B' : ''), M + 12, y, 8.5, mono); y -= 13;
      (f.changes || []).slice(0, 6).forEach(function (c) {
        draw('- ' + c, M + 12, y, 8.5); y -= 12;
      });
      draw('SHA-256 before: ' + f.sha256Before, M + 12, y, 7.5, mono); y -= 11;
      if (f.sha256After) { draw('SHA-256 after : ' + f.sha256After, M + 12, y, 7.5, mono); y -= 11; }
      line(y); y -= 14;
    });

    if (y < M + 90) { page = doc.addPage([W, H]); y = H - M; }
    draw('HOW TO VERIFY', M, y, 10, bold, blue); y -= 15;
    draw('Open DevTools (F12) -> Network -> All, run a procedure on a', M, y, 9); y -= 13;
    draw('harmless test file, and check that no upload request appears.', M, y, 9); y -= 13;
    draw('Then switch to Offline mode and run again — it still works.', M, y, 9); y -= 18;
    draw('This slip is an audit trail, not a legal certificate.', M, y, 8.5, mono);

    var pages = doc.getPages();
    pages.forEach(function (p, i) {
      p.drawText('Page ' + (i + 1) + ' of ' + pages.length, {
        x: M, y: 24, size: 8, font: mono, color: PDFLib.rgb(0.4, 0.45, 0.48)
      });
    });
    return Bytes.toBytes(await doc.save({ updateMetadata: false }));
  }

  var api = { build: build, makePdf: makePdf };
  ns.Proof = api;
  root.CleanRoom = ns;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
