/* jobs/clean.js - "Clean before sharing" job.
   Removes hidden metadata and writes a per-file proof record. */
(function (root) {
  'use strict';

  var ns = root.CleanRoom || {};
  var Bytes = ns.Bytes, Hash = ns.Hash, Metadata = ns.Metadata;

  function makeRecord(file, bytes, output, info) {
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
    return Metadata.scrubFile(bytes, file.name, options).then(function (info) {
      return makeRecord(file, bytes, info.bytes, info);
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
  ns.Jobs = ns.Jobs || {};
  ns.Jobs.Clean = api;
  root.CleanRoom = ns;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
