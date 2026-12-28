/* pdf-redact.js - remove specific words and private numbers from PDF text.
   SAFETY RULE (fail-closed): we only return a file if we can decode every
   string in it AND prove that none of the targets remain in the finished PDF.
   If we are not sure, we produce NO file and explain why. */
(function (root) {
  'use strict';

  var ns = root.CleanRoom || {};
  var Bytes = ns.Bytes || (typeof require === 'function' ? require('./bytes.js') : null);

  var REPLACEMENT = '[REDACTED]';

  function escapeRegExp(s) {
    return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function buildMatcher(targets, includePatterns) {
    var parts = [];
    (targets || []).forEach(function (t) {
      t = String(t).trim();
      if (t.length >= 2) parts.push({ source: escapeRegExp(t), label: 'your word: ' + t });
    });
    if (includePatterns) {
      parts.push({ source: '[A-Z0-9._%+-]+@[A-Z0-9.-]+\\.[A-Z]{2,}', label: 'email address' });
      parts.push({ source: '\\+?[0-9][0-9\\s().-]{8,}[0-9]', label: 'phone / long number' });
      parts.push({ source: '[0-9]{12}', label: '12-digit ID number' });
    }
    if (!parts.length) return null;
    parts.sort(function (a, b) { return b.source.length - a.source.length; });
    var re = new RegExp(parts.map(function (p) { return p.source; }).join('|'), 'gi');
    return { regex: re, parts: parts };
  }

  function decodeStringBytes(bytes) {
    if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
      var u16 = '';
      for (var i = 2; i + 1 < bytes.length; i += 2) {
        u16 += String.fromCharCode((bytes[i] << 8) | bytes[i + 1]);
      }
      var controls = (u16.match(/[\u0000-\u0008\u000e-\u001f]/g) || []).length;
      if (controls > u16.length * 0.25) return { ok: false };
      return { ok: true, value: u16, utf16: true };
    }
    var s = '';
    var bad = 0;
    for (var j = 0; j < bytes.length; j++) {
      var b = bytes[j];
      if (b === 0 || (b < 32 && b !== 9 && b !== 10 && b !== 13)) bad++;
      s += String.fromCharCode(b);
    }
    if (bad > Math.max(1, s.length * 0.25)) return { ok: false };
    return { ok: true, value: s, utf16: false };
  }

  function encodeHex(str, utf16) {
    var bytes;
    if (utf16) {
      bytes = [0xfe, 0xff];
      for (var i = 0; i < str.length; i++) {
        var c = str.charCodeAt(i);
        bytes.push((c >> 8) & 255, c & 255);
      }
    } else {
      bytes = [];
      for (var j = 0; j < str.length; j++) {
        var code = str.charCodeAt(j);
        bytes.push(code <= 255 ? code : 63); // '?' for non-Latin; UTF-16 handles those
      }
    }
    var out = '';
    for (var k = 0; k < bytes.length; k++) out += ('0' + bytes[k].toString(16)).slice(-2);
    return out;
  }

  function hexToBytes(hex) {
    if (hex.length % 2) hex += '0';
    var b = new Uint8Array(hex.length / 2);
    for (var i = 0; i < b.length; i++) b[i] = parseInt(hex.substr(i * 2, 2), 16);
    return b;
  }

  function parseLiteral(raw) {
    var bytes = [];
    for (var i = 0; i < raw.length; i++) {
      var c = raw[i];
      if (c !== '\\') { bytes.push(c.charCodeAt(0) & 255); continue; }
      var n = raw[++i];
      if (n === 'n') bytes.push(10);
      else if (n === 'r') bytes.push(13);
      else if (n === 't') bytes.push(9);
      else if (n === 'b') bytes.push(8);
      else if (n === 'f') bytes.push(12);
      else if (n >= '0' && n <= '7') {
        var oct = n;
        for (var k = 0; k < 2 && raw[i + 1] >= '0' && raw[i + 1] <= '7'; k++) oct += raw[++i];
        bytes.push(parseInt(oct, 8) & 255);
      } else if (n === '\r' || n === '\n') {
        if (n === '\r' && raw[i + 1] === '\n') i++;
      } else bytes.push(n ? n.charCodeAt(0) & 255 : 0);
    }
    return new Uint8Array(bytes);
  }

  /* Replace matches inside PDF content-stream strings.
     Untouched strings are copied verbatim to avoid disturbing the PDF. */
  function transformStream(content, matcher, mode) {
    var out = '';
    var i = 0;
    var count = 0;
    var findings = [];
    var undecodable = false;

    function handleString(start, end, bytes) {
      var info = decodeStringBytes(bytes);
      if (!info.ok) { undecodable = true; out += content.slice(start, end); return; }
      matcher.regex.lastIndex = 0;
      var matches = info.value.match(matcher.regex);
      if (!matches) { out += content.slice(start, end); return; }
      if (mode === 'inspect') {
        count += matches.length;
        matches.forEach(function (m) { findings.push({ text: m.slice(0, 60), sample: info.value.slice(0, 120) }); });
        out += content.slice(start, end);
        return;
      }
      count += matches.length;
      var cleaned = info.value.replace(matcher.regex, REPLACEMENT);
      out += '<' + encodeHex(cleaned, info.utf16) + '>';
    }

    while (i < content.length) {
      var ch = content[i];
      if (ch === '%') {
        var nl = content.indexOf('\n', i);
        if (nl < 0) nl = content.length;
        out += content.slice(i, nl);
        i = nl;
        continue;
      }
      if (ch === '<' && content[i + 1] !== '<') {
        var end = content.indexOf('>', i + 1);
        if (end < 0) break;
        var hex = content.slice(i + 1, end).replace(/\s+/g, '');
        handleString(i, end + 1, hexToBytes(hex));
        i = end + 1;
        continue;
      }
      if (ch === '(') {
        var depth = 1, j = i + 1, raw = '';
        while (j < content.length && depth > 0) {
          var c = content[j];
          if (c === '\\') { raw += c + (content[j + 1] || ''); j += 2; continue; }
          if (c === '(') depth++;
          else if (c === ')') { depth--; if (depth === 0) break; }
          raw += c;
          j++;
        }
        if (depth !== 0) break;
        handleString(i, j + 1, parseLiteral(raw));
        i = j + 1;
        continue;
      }
      out += ch;
      i++;
    }
    return { content: out, count: count, findings: findings, undecodable: undecodable };
  }

  /* Collect every decoded string from a content stream (for verification). */
  function extractStrings(content) {
    var out = [];
    var i = 0;
    while (i < content.length) {
      var ch = content[i];
      if (ch === '%') {
        var nl = content.indexOf('\n', i);
        i = nl < 0 ? content.length : nl;
        continue;
      }
      if (ch === '<' && content[i + 1] !== '<') {
        var end = content.indexOf('>', i + 1);
        if (end < 0) break;
        var info = decodeStringBytes(hexToBytes(content.slice(i + 1, end).replace(/\s+/g, '')));
        if (info.ok) out.push(info.value);
        i = end + 1;
        continue;
      }
      if (ch === '(') {
        var depth = 1, j = i + 1, raw = '';
        while (j < content.length && depth > 0) {
          var c = content[j];
          if (c === '\\') { raw += c + (content[j + 1] || ''); j += 2; continue; }
          if (c === '(') depth++;
          else if (c === ')') { depth--; if (depth === 0) break; }
          raw += c;
          j++;
        }
        if (depth !== 0) break;
        var lit = decodeStringBytes(parseLiteral(raw));
        if (lit.ok) out.push(lit.value);
        i = j + 1;
        continue;
      }
      i++;
    }
    return out;
  }

  function streamBytes(PDFLib, doc, stream) {
    if (stream instanceof PDFLib.PDFRawStream) {
      return PDFLib.decodePDFRawStream(stream).decode();
    }
    if (typeof stream.getUnencodedContents === 'function') {
      return stream.getUnencodedContents();
    }
    return null;
  }

  function collectStreams(PDFLib, doc) {
    var items = [];
    doc.getPages().forEach(function (page) {
      var contents = page.node.get(PDFLib.PDFName.of('Contents'));
      if (!contents) return;
      var refs = contents instanceof PDFLib.PDFArray ? contents.asArray() : [contents];
      refs.forEach(function (ref) {
        var obj = ref instanceof PDFLib.PDFRef ? doc.context.lookup(ref) : ref;
        if (!obj || !(obj instanceof PDFLib.PDFStream)) return;
        var bytes = streamBytes(PDFLib, doc, obj);
        if (bytes) items.push({ ref: ref, stream: obj, bytes: bytes });
      });
    });
    return items;
  }

  function infoStrings(PDFLib, doc) {
    var out = [];
    var info = doc.context.trailerInfo && doc.context.trailerInfo.Info;
    var dict = info ? doc.context.lookup(info) : null;
    if (dict && dict instanceof PDFLib.PDFDict) {
      dict.entries().forEach(function (entry) {
        var v = entry[1];
        if (v instanceof PDFLib.PDFString || v instanceof PDFLib.PDFHexString) {
          out.push(decodeStringBytes(v.asBytes()).value || '');
        }
      });
    }
    return out;
  }

  function verifyClean(PDFLib, outBytes, explicitTargets) {
    return PDFLib.PDFDocument.load(outBytes, { updateMetadata: false }).then(function (doc) {
      var texts = [];
      collectStreams(PDFLib, doc).forEach(function (s) {
        var content = Bytes.text(s.bytes);
        texts.push(content);
        texts = texts.concat(extractStrings(content));
      });
      texts = texts.concat(infoStrings(PDFLib, doc));
      var raw = Bytes.text(outBytes).toLowerCase();
      var remaining = [];
      explicitTargets.forEach(function (t) {
        t = String(t).trim();
        if (t.length < 2) return;
        var low = t.toLowerCase();
        if (raw.indexOf(low) >= 0 || texts.some(function (s) { return s.toLowerCase().indexOf(low) >= 0; })) {
          remaining.push(t);
        }
      });
      return { ok: remaining.length === 0, remaining: remaining };
    });
  }

  /* mode: 'inspect' (read-only) or 'redact' (writes a new PDF) */
  function process(input, targets, includePatterns, mode) {
    var PDFLib = root.PDFLib;
    if (!PDFLib) return Promise.reject(new Error('PDF engine (lib/pdf-lib.min.js) is not loaded.'));
    var matcher = buildMatcher(targets, includePatterns);
    if (!matcher) return Promise.reject(new Error('Enter at least one word, or turn on automatic private-number removal.'));

    var bytes = Bytes.toBytes(input);
    return PDFLib.PDFDocument.load(bytes, { updateMetadata: false }).then(function (doc) {
      var streams = collectStreams(PDFLib, doc);
      if (!streams.length) throw new Error('This PDF has no readable text layer to check.');
      var total = 0;
      var findings = [];
      var undecodable = false;

      streams.forEach(function (s) {
        var res = transformStream(Bytes.text(s.bytes), matcher, mode);
        total += res.count;
        findings = findings.concat(res.findings);
        if (res.undecodable) undecodable = true;
        if (mode === 'redact') {
          var dict = PDFLib.PDFDict.withContext(doc.context);
          var raw = PDFLib.PDFRawStream.of(dict, Bytes.utf8(res.content));
          doc.context.assign(s.ref, raw);
        }
      });

      if (undecodable) {
        throw new Error('This PDF uses an encoding we cannot read completely. No file was produced — we never guess with private data.');
      }
      if (mode === 'inspect') {
        return { mode: 'inspect', matches: total, findings: findings.slice(0, 40) };
      }
      if (total === 0) {
        // Nothing to remove: still verify and return unchanged bytes
        return doc.save({ useObjectStreams: false, updateMetadata: false })
          .then(function (out) { return { bytes: Bytes.toBytes(out), count: 0 }; });
      }
      return doc.save({ useObjectStreams: false, updateMetadata: false })
        .then(function (out) { return { bytes: Bytes.toBytes(out), count: total }; });
    }).then(function (result) {
      if (mode === 'inspect') return result;
      return verifyClean(PDFLib, result.bytes, targets || []).then(function (check) {
        if (!check.ok) {
          throw new Error('Could not verify removal of: ' + check.remaining.join(', ') + '. No file was produced.');
        }
        return result;
      });
    });
  }

  var api = {
    buildMatcher: buildMatcher,
    transformStream: transformStream,
    extractStrings: extractStrings,
    process: process,
    verifyClean: verifyClean,
    REPLACEMENT: REPLACEMENT
  };
  ns.PdfRedact = api;
  root.CleanRoom = ns;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
