/* jobs/checkup.js - read-only privacy diagnostic (CR—04).
   Shows what a file reveals BEFORE changing anything. No output files are
   produced; the user decides whether to run "Clean before sharing". */
(function (root) {
  'use strict';

  function deps() { return root.CleanRoom || {}; }

  function riskOf(found) {
    if (!found.length) return 'Nothing hidden found';
    var joined = found.join(' ').toLowerCase();
    if (/gps|exif|12-digit|email|phone|author|creator|comment/i.test(joined)) {
      return 'Review before sharing';
    }
    return 'Some metadata present';
  }

  function run(file, bytes) {
    var Bytes = deps().Bytes, Hash = deps().Hash;
    var Metadata = deps().Metadata, PdfRedact = deps().PdfRedact;
    return Metadata.scrubFile(bytes, file.name, { redactPii: true }).then(function (info) {
      var found = (info.found || []).slice();
      if (Bytes.ext(file.name) === 'pdf' && PdfRedact) {
        return PdfRedact.process(bytes, [], true, 'inspect').then(function (res) {
          if (res.matches) {
            found.push(res.matches + ' private pattern(s) in PDF text: ' +
              res.findings.slice(0, 4).map(function (f) { return f.text; }).join(', '));
          }
          return found;
        }).catch(function (err) {
          found.push('PDF text could not be fully checked: ' + err.message);
          return found;
        });
      }
      return found;
    }).then(function (found) {
      return {
        inputName: file.name,
        outputName: null,
        inputBytes: bytes,
        outputBytes: null,
        shaBefore: Hash.sha256(bytes),
        shaAfter: null,
        found: found,
        note: riskOf(found),
        status: 'done',
        diagnostic: true,
        changed: false
      };
    }).catch(function (err) {
      return {
        inputName: file.name, outputName: null,
        inputBytes: bytes, outputBytes: null,
        shaBefore: Hash.sha256(bytes), shaAfter: null,
        found: [], note: 'Could not inspect: ' + err.message,
        status: 'error', diagnostic: true, changed: false
      };
    });
  }

  var api = { run: run, riskOf: riskOf };
  var ns = deps();
  ns.Jobs = ns.Jobs || {};
  ns.Jobs.Checkup = api;
  root.CleanRoom = ns;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
