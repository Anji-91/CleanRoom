/* sw.js - caches the app so CleanRoom keeps working without internet.
   Only caches the app's own static files. Never handles user documents. */
var CACHE = 'cleanroom-v6';
var FILES = [
  './', './index.html', './guides.html', './css/style.css', './icon.svg',
  './icon-192.png', './icon-512.png', './manifest.webmanifest',
  './lib/pdf-lib.min.js', './js/app.js', './js/proof.js', './js/i18n.js',
  './js/community-recipes.js',
  './js/core/bytes.js', './js/core/hash.js', './js/core/zip.js',
  './js/core/zipread.js', './js/core/metadata.js', './js/core/pdf-redact.js',
  './js/core/packet.js', './js/core/accessibility.js',
  './js/core/recipes.js', './js/core/history.js', './js/core/watchdog.js',
  './js/jobs/clean.js', './js/jobs/upload.js', './js/jobs/readable.js',
  './js/jobs/checkup.js', './js/jobs/packet.js', './js/jobs/audit.js',
  './dist/CleanRoom.html',
  './README.html', './PRIVACY.html', './SECURITY.html', './FUNDING.html',
  './GOVERNANCE.html', './ROADMAP.html', './CHANGELOG.html', './CODE_OF_CONDUCT.html'
];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(FILES); }).then(function () {
    return self.skipWaiting();
  }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; })
      .map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET') return;
  if (new URL(e.request.url).origin !== self.location.origin) return;
  e.respondWith(caches.match(e.request).then(function (cached) {
    return cached || fetch(e.request).then(function (res) {
      if (res.ok) {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put(e.request, copy); });
      }
      return res;
    });
  }));
});
