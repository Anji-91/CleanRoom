/* jobs/audit.js - CR—06 wrapper: read-only accessibility / readability audit. */
(function (root) {
  'use strict';

  function deps() { return root.CleanRoom || {}; }

  function run(file, bytes) {
    return deps().Accessibility.audit(file, bytes);
  }

  var api = { run: run };
  var ns = deps();
  ns.Jobs = ns.Jobs || {};
  ns.Jobs.Audit = api;
  root.CleanRoom = ns;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
