/* jobs/clean.js - "Clean before sharing" job.
   Removes hidden metadata and writes a per-file proof record. */
(function (root) {
  'use strict';

  // Resolve shared engines at call time so file order never matters.
  function deps() { return root.CleanRoom || {}; }

  function makeRecord(file, bytes, output, info) {
    var Bytes = deps().Bytes, Hash = deps().Hash;
    return {
      inputName: file.name,
      outputName: file.name,
      inputBytes: bytes,
      outputBytes: output,
      shaBefore: Hash.sha256(bytes),
      shaAfter: Hash.sha256(output),
      found: info.found || [],
      note: info.note || '',
      status: 'done',
      changed: !Bytes.equals(bytes, output)
    };
  }

  function run(file, bytes, options) {
    options = options || {};
    var Bytes = deps().Bytes, Hash = deps().Hash;
    var Metadata = deps().Metadata, PdfRedact = deps().PdfRedact;
    return Metadata.scrubFile(bytes, file.name, options).then(function (info) {
      var isPdf = Bytes.ext(file.name) === 'pdf';
      if (!isPdf || !options.redactPdf || !PdfRedact) {
        return makeRecord(file, bytes, info.bytes, info);
      }
      // PDF text redaction: fail-closed, verified after writing.
      return PdfRedact.process(info.bytes, options.redactTargets || [], true, 'redact')
        .then(function (res) {
          info.found = (info.found || []).concat(
            'Redacted ' + res.count + ' match(es) in PDF text — verified 0 remaining'
          );
          info.note = 'PDF metadata + verified text redaction';
          var record = makeRecord(file, bytes, res.bytes, info);
          record.outputName = Bytes.baseName(file.name) + '-redacted.pdf';
          return record;
        });
    }).catch(function (err) {
      return {
        inputName: file.name,
        outputName: file.name,
        inputBytes: bytes,
        outputBytes: null,
        shaBefore: Hash.sha256(bytes),
        shaAfter: null,
        found: [],
        note: 'Could not clean this file: ' + (err && err.message ? err.message : String(err)),
        status: 'error',
        changed: false
      };
    });
  }

  var api = { run: run, makeRecord: makeRecord };
  var ns = deps();
  ns.Jobs = ns.Jobs || {};
  ns.Jobs.Clean = api;
  root.CleanRoom = ns;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
