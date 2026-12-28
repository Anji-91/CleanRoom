/* bytes.js - tiny helpers for working with files as raw bytes.
   Plain JavaScript, no libraries, runs in the browser AND in Node.js. */
(function (root) {
  'use strict';

  var encoder = new TextEncoder();
  var decoder = new TextDecoder('utf-8', { fatal: false });

  function utf8(text) {
    return encoder.encode(String(text));
  }

  function text(bytes) {
    return decoder.decode(toBytes(bytes));
  }

  function toBytes(value) {
    if (value instanceof Uint8Array) return value;
    if (value instanceof ArrayBuffer) return new Uint8Array(value);
    if (Array.isArray(value)) return new Uint8Array(value);
    if (typeof value === 'number') return new Uint8Array([value & 255]);
    if (typeof value === 'string') return utf8(value);
    throw new Error('Expected bytes, got ' + typeof value);
  }

  function concat(parts) {
    var arrays = parts.map(toBytes);
    var total = 0;
    for (var i = 0; i < arrays.length; i++) total += arrays[i].length;
    var out = new Uint8Array(total);
    var pos = 0;
    for (var j = 0; j < arrays.length; j++) {
      out.set(arrays[j], pos);
      pos += arrays[j].length;
    }
    return out;
  }

  function slice(bytes, start, end) {
    return toBytes(bytes).slice(start, end);
  }

  function equals(a, b) {
    var x = toBytes(a);
    var y = toBytes(b);
    if (x.length !== y.length) return false;
    for (var i = 0; i < x.length; i++) if (x[i] !== y[i]) return false;
    return true;
  }

  function formatBytes(n) {
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB';
    if (n < 1024 * 1024 * 1024) return (n / 1048576).toFixed(2) + ' MB';
    return (n / 1073741824).toFixed(2) + ' GB';
  }

  function ext(name) {
    var m = /\.([a-z0-9]+)$/i.exec(String(name || ''));
    return m ? m[1].toLowerCase() : '';
  }

  function baseName(name) {
    return String(name || 'file').replace(/\.[^.]+$/, '');
  }

  function safeName(name) {
    return String(name || 'file').replace(/[^a-zA-Z0-9._ -]/g, '_').slice(0, 120);
  }

  function readFile(file) {
    if (file.arrayBuffer) return file.arrayBuffer().then(toBytes);
    return new Promise(function (resolve, reject) {
      var r = new FileReader();
      r.onload = function () { resolve(toBytes(r.result)); };
      r.onerror = function () { reject(r.error || new Error('Could not read file')); };
      r.readAsArrayBuffer(file);
    });
  }

  function download(blobOrBytes, filename, mime) {
    var blob = blobOrBytes instanceof Blob
      ? blobOrBytes
      : new Blob([toBytes(blobOrBytes)], { type: mime || 'application/octet-stream' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
  }

  var api = {
    utf8: utf8, text: text, toBytes: toBytes, concat: concat,
    slice: slice, equals: equals, formatBytes: formatBytes,
    ext: ext, baseName: baseName, safeName: safeName,
    readFile: readFile, download: download
  };

  root.CleanRoom = root.CleanRoom || {};
  root.CleanRoom.Bytes = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
