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

  function build(records, jobLabel) {
    var now = new Date().toISOString();
    var removedCount = 0;
    records.forEach(function (r) { removedCount += (r.found || []).length; });
    var summary = {
      app: 'CleanRoom',
      job: jobLabel,
      createdAt: now,
      filesProcessed: records.length,
      itemsFoundOrChanged: removedCount,
      bytesUploaded: 0,
      files: records.map(function (r) {
        return {
          input: r.inputName,
          output: r.outputName,
          status: r.status,
          sizeBefore: r.inputBytes.length,
          sizeAfter: r.outputBytes ? r.outputBytes.length : null,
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
        '<small>' + Bytes.formatBytes(r.inputBytes.length) + ' → ' +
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
      records.length + ' file(s) handled, ' + removedCount + ' metadata item(s) or change(s) recorded.</p>\n' +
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

  var api = { build: build };
  ns.Proof = api;
  root.CleanRoom = ns;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
