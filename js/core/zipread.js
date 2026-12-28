/* zipread.js - read normal ZIP files (including .docx / .xlsx / .pptx).
   Uses the browser's built-in DecompressionStream; no external library. */
(function (root) {
  'use strict';

  var Bytes = (root.CleanRoom && root.CleanRoom.Bytes) ||
    (typeof require === 'function' ? require('./bytes.js') : null);

  function isZip(bytes) {
    var b = Bytes.toBytes(bytes);
    return b.length >= 4 && b[0] === 0x50 && b[1] === 0x4b &&
      (b[2] === 0x03 || b[2] === 0x05 || b[2] === 0x07);
  }

  async function inflateRaw(bytes) {
    if (typeof DecompressionStream === 'function') {
      var ds = new DecompressionStream('deflate-raw');
      var stream = new Blob([bytes]).stream().pipeThrough(ds);
      return new Uint8Array(await new Response(stream).arrayBuffer());
    }
    if (typeof require === 'function') {
      return new Uint8Array(require('zlib').inflateRawSync(Buffer.from(bytes)));
    }
    throw new Error('This browser is too old to read compressed Office files. Please update it.');
  }

  async function readZip(input) {
    var bytes = Bytes.toBytes(input);
    // Find the End of Central Directory record (scan backwards, max 65 KB)
    var eocd = -1;
    var min = Math.max(0, bytes.length - 65557);
    for (var i = bytes.length - 22; i >= min; i--) {
      if (bytes[i] === 0x50 && bytes[i + 1] === 0x4b &&
          bytes[i + 2] === 0x05 && bytes[i + 3] === 0x06) {
        eocd = i;
        break;
      }
    }
    if (eocd < 0) throw new Error('Not a valid ZIP file.');

    var view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    var count = view.getUint16(eocd + 10, true);
    var cdOffset = view.getUint32(eocd + 16, true);
    var pos = cdOffset;
    var result = [];

    for (var n = 0; n < count; n++) {
      if (view.getUint32(pos, true) !== 0x02014b50) {
        throw new Error('ZIP central directory is damaged.');
      }
      var method = view.getUint16(pos + 10, true);
      var compSize = view.getUint32(pos + 20, true);
      var nameLen = view.getUint16(pos + 28, true);
      var extraLen = view.getUint16(pos + 30, true);
      var commentLen = view.getUint16(pos + 32, true);
      var localOffset = view.getUint32(pos + 42, true);
      var name = Bytes.text(bytes.slice(pos + 46, pos + 46 + nameLen));

      var localNameLen = view.getUint16(localOffset + 26, true);
      var localExtraLen = view.getUint16(localOffset + 28, true);
      var dataStart = localOffset + 30 + localNameLen + localExtraLen;
      var raw = bytes.slice(dataStart, dataStart + compSize);

      if (name.endsWith('/')) {
        result.push({ name: name, data: new Uint8Array(0) });
      } else if (method === 0) {
        result.push({ name: name, data: raw });
      } else if (method === 8) {
        result.push({ name: name, data: await inflateRaw(raw) });
      } else {
        throw new Error('Unsupported ZIP compression method ' + method + ' in ' + name);
      }
      pos += 46 + nameLen + extraLen + commentLen;
    }
    return result;
  }

  var api = { isZip: isZip, readZip: readZip };
  root.CleanRoom = root.CleanRoom || {};
  root.CleanRoom.ZipRead = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
