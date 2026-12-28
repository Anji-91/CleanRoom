/* recipes.js - share a procedure setup as a tiny JSON file or URL link.
   Strict allowlist validation: recipes can only set known options to safe
   values. No code, no URLs to fetch, no accounts, no server. */
(function (root) {
  'use strict';

  var ns = root.CleanRoom || {};
  var Bytes = ns.Bytes || (typeof require === 'function' ? require('./bytes.js') : null);

  var JOBS = ['clean', 'readable', 'upload', 'checkup', 'packet', 'audit'];
  var FORMATS = ['jpeg', 'webp', 'png'];
  var PAPERS = ['a4', 'letter'];
  var SHEETS = ['', 'uscis', 'eu'];

  function clampNum(v, min, max, fallback) {
    var n = Number(v);
    if (!isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, Math.round(n)));
  }

  function str(v, max, fallback) {
    if (typeof v !== 'string') return fallback;
    return v.slice(0, max);
  }

  function bool(v, fallback) {
    return typeof v === 'boolean' ? v : fallback;
  }

  function validate(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return { ok: false, errors: ['Recipe must be a JSON object.'] };
    }
    if (raw.app && raw.app !== 'CleanRoom') {
      return { ok: false, errors: ['This recipe is not for CleanRoom.'] };
    }
    if (JOBS.indexOf(raw.job) < 0) {
      return { ok: false, errors: ['Unknown procedure in recipe.'] };
    }
    var o = raw.options && typeof raw.options === 'object' ? raw.options : {};
    var clean = {
      redactPii: bool(o.redactPii, false),
      redactPdf: bool(o.redactPdf, false),
      redactWords: str(o.redactWords, 1000, ''),
      fontSize: [16, 20, 24].indexOf(Number(o.fontSize)) >= 0 ? Number(o.fontSize) : 20,
      format: FORMATS.indexOf(o.format) >= 0 ? o.format : 'jpeg',
      targetKB: clampNum(o.targetKB, 0, 50000, 0),
      maxEdge: clampNum(o.maxEdge, 0, 8000, 0),
      sheet: SHEETS.indexOf(o.sheet) >= 0 ? o.sheet : '',
      maxKB: clampNum(o.maxKB, 0, 50000, 0),
      paper: PAPERS.indexOf(o.paper) >= 0 ? o.paper : 'a4',
      title: str(o.title, 120, ''),
      recipient: str(o.recipient, 120, ''),
      cover: bool(o.cover, true),
      checklist: bool(o.checklist, true),
      order: null
    };
    if (Array.isArray(o.order) && o.order.length <= 500 &&
        o.order.every(function (n) { return Number.isInteger(n) && n >= 0 && n < 500; })) {
      clean.order = o.order.slice();
    }
    return {
      ok: true,
      recipe: { app: 'CleanRoom', version: 1, name: str(raw.name, 80, 'Shared recipe'), job: raw.job, options: clean }
    };
  }

  function toBase64Url(text) {
    var bytes = Bytes.utf8(text);
    var bin = '';
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function fromBase64Url(s) {
    var b64 = s.replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) b64 += '=';
    var bin = atob(b64);
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return Bytes.text(bytes);
  }

  function encodeHash(recipe) {
    return '#recipe=' + toBase64Url(JSON.stringify(recipe));
  }

  function readHash(hash) {
    if (!hash || hash.indexOf('#recipe=') !== 0) return { ok: false, errors: ['No recipe in link.'] };
    var payload = hash.slice('#recipe='.length);
    if (payload.length > 8000) return { ok: false, errors: ['Recipe link is too long.'] };
    try {
      return validate(JSON.parse(fromBase64Url(payload)));
    } catch (e) {
      return { ok: false, errors: ['Recipe link is damaged.'] };
    }
  }

  var api = { validate: validate, encodeHash: encodeHash, readHash: readHash };
  ns.Recipes = api;
  root.CleanRoom = ns;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
