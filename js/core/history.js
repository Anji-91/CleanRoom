/* history.js - OPTIONAL local result history (off by default).
   Only if the user ticks "Remember results on this device", output files are
   saved in this browser's IndexedDB for up to 24 hours, so a refresh does not
   lose them. Nothing is ever uploaded. One click erases everything. */
(function (root) {
  'use strict';

  var ns = root.CleanRoom || {};
  var DB = 'CleanRoomLocal';
  var TTL = 24 * 60 * 60 * 1000;

  function open() {
    return new Promise(function (resolve, reject) {
      if (typeof indexedDB === 'undefined') return reject(new Error('Local history not supported here.'));
      var req = indexedDB.open(DB, 1);
      req.onupgradeneeded = function () {
        var db = req.result;
        if (!db.objectStoreNames.contains('sessions')) {
          db.createObjectStore('sessions', { keyPath: 'id', autoIncrement: true });
        }
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error || new Error('Could not open local history.')); };
    });
  }

  async function prune(db) {
    var cutoff = Date.now() - TTL;
    var tx = db.transaction('sessions', 'readwrite');
    var store = tx.objectStore('sessions');
    var keys = await new Promise(function (resolve, reject) {
      var r = store.getAllKeys();
      r.onsuccess = function () { resolve(r.result); };
      r.onerror = function () { reject(r.error); };
    });
    for (var i = 0; i < keys.length; i++) {
      var rec = await new Promise(function (resolve) {
        var r = store.get(keys[i]);
        r.onsuccess = function () { resolve(r.result); };
        r.onerror = function () { resolve(null); };
      });
      if (rec && rec.createdAt < cutoff) store.delete(keys[i]);
    }
  }

  async function save(entry) {
    var db = await open();
    await prune(db);
    return new Promise(function (resolve, reject) {
      var tx = db.transaction('sessions', 'readwrite');
      tx.objectStore('sessions').add({
        createdAt: Date.now(),
        job: entry.job,
        name: entry.name,
        files: entry.files.map(function (f) {
          return {
            outputName: f.outputName,
            note: f.note,
            blob: new Blob([f.data], { type: f.mime || 'application/octet-stream' })
          };
        }),
        proofHtml: entry.proofHtml || ''
      });
      tx.oncomplete = function () { db.close(); resolve(true); };
      tx.onerror = function () { db.close(); reject(tx.error); };
    });
  }

  async function list() {
    var db = await open();
    await prune(db);
    return new Promise(function (resolve, reject) {
      var tx = db.transaction('sessions', 'readonly');
      var r = tx.objectStore('sessions').getAll();
      r.onsuccess = function () { db.close(); resolve(r.result.reverse()); };
      r.onerror = function () { db.close(); reject(r.error); };
    });
  }

  async function eraseAll() {
    var db = await open();
    return new Promise(function (resolve, reject) {
      var tx = db.transaction('sessions', 'readwrite');
      tx.objectStore('sessions').clear();
      tx.oncomplete = function () { db.close(); resolve(true); };
      tx.onerror = function () { db.close(); reject(tx.error); };
    });
  }

  var api = { save: save, list: list, eraseAll: eraseAll, TTL: TTL };
  ns.History = api;
  root.CleanRoom = ns;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
