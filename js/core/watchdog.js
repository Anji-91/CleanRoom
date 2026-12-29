/* watchdog.js - measures what this tab actually sends.
   Reads the browser's own performance resource list and watches new requests.
   Counts: upload-like requests (fetch / XHR / beacon / ping) and any request
   to a different origin. Purely observational — adds no network activity. */
(function (root) {
  'use strict';

  var ns = root.CleanRoom || {};
  var origin = (typeof location !== 'undefined' && location.origin) || '';
  var seen = { upload: 0, external: 0, total: 0 };
  var samples = [];

  function classify(entry, pageOrigin) {
    var type = entry.initiatorType || '';
    var url = entry.name || '';
    var base = pageOrigin || origin;
    var isUpload = /^(fetch|xmlhttprequest|beacon|ping|other)$/.test(type) &&
      !/\.(js|css|html|svg|png|woff2?)(\?|$)/i.test(url);
    var isExternal = false;
    try {
      if (url.indexOf('data:') === 0 || url.indexOf('blob:') === 0) isExternal = false;
      else if (base) isExternal = new URL(url).origin !== base;
      else isExternal = /^https?:\/\//i.test(url);
    } catch (e) { /* ignore odd URLs */ }
    return { isUpload: isUpload, isExternal: isExternal, type: type, url: url };
  }

  function scan() {
    var entries = (typeof performance !== 'undefined' && performance.getEntriesByType)
      ? performance.getEntriesByType('resource') : [];
    var upload = 0, external = 0;
    samples = [];
    entries.forEach(function (e) {
      var c = classify(e);
      if (c.isUpload) upload++;
      if (c.isExternal) external++;
      if (c.isUpload || c.isExternal) samples.push(c.type + ': ' + c.url.slice(0, 120));
    });
    seen = { upload: upload, external: external, total: entries.length };
    return snapshot();
  }

  function snapshot() {
    return {
      uploadRequests: seen.upload,
      externalRequests: seen.external,
      localFilesLoaded: seen.total,
      samples: samples.slice(0, 10),
      measuredAt: new Date().toISOString(),
      method: 'Browser Performance Resource Timing (DevTools Network -> All is the gold standard)'
    };
  }

  function start() {
    if (typeof PerformanceObserver === 'function') {
      try {
        var obs = new PerformanceObserver(function (list) {
          list.getEntries().forEach(function (e) {
            var c = classify(e);
            seen.total++;
            if (c.isUpload) seen.upload++;
            if (c.isExternal) seen.external++;
            if (c.isUpload || c.isExternal) samples.push(c.type + ': ' + c.url.slice(0, 120));
          });
        });
        obs.observe({ type: 'resource', buffered: true });
      } catch (e) { /* older browser: scan() still works */ }
    }
    return scan();
  }

  var api = { start: start, scan: scan, snapshot: snapshot, classify: classify };
  ns.Watchdog = api;
  root.CleanRoom = ns;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
