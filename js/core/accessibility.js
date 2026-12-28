/* accessibility.js - CR—06 read-only readability & accessibility check.
   Looks for the things that make documents hard to read: tiny text, low
   contrast, no headings, missing image descriptions, no page title.
   Approximate by design — always says what it checked and what it could not. */
(function (root) {
  'use strict';

  var ns = root.CleanRoom || {};
  var Bytes = ns.Bytes || (typeof require === 'function' ? require('./bytes.js') : null);
  var ZipRead = ns.ZipRead || (typeof require === 'function' ? require('./zipread.js') : null);

  function contrastRatio(r, g, b) {
    function lin(c) {
      c /= 255;
      return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    }
    var L = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
    return (1.05) / (L + 0.05); // against white background
  }

  async function auditPdf(bytes) {
    var PDFLib = root.PDFLib;
    var doc = await PDFLib.PDFDocument.load(bytes, { updateMetadata: false });
    var issues = [];
    var checked = [];
    var minSize = 999;
    var minContrast = 21;
    var allText = '';

    doc.getPages().forEach(function (page) {
      var contents = page.node.get(PDFLib.PDFName.of('Contents'));
      if (!contents) return;
      var refs = contents instanceof PDFLib.PDFArray ? contents.asArray() : [contents];
      refs.forEach(function (ref) {
        var obj = ref instanceof PDFLib.PDFRef ? doc.context.lookup(ref) : ref;
        if (!obj) return;
        var raw = obj instanceof PDFLib.PDFRawStream
          ? PDFLib.decodePDFRawStream(obj).decode()
          : (typeof obj.getUnencodedContents === 'function' ? obj.getUnencodedContents() : null);
        if (!raw) return;
        var content = Bytes.text(raw);
        checked.push('text operators on ' + doc.getPageCount() + ' page(s)');
        var sizes = content.match(/(\d+(?:\.\d+)?)\s+Tf/g) || [];
        sizes.forEach(function (s) {
          var n = parseFloat(s);
          if (n > 0 && n < minSize) minSize = n;
        });
        var colors = content.match(/([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+rg/g) || [];
        colors.forEach(function (c) {
          var parts = c.split(/\s+/).map(Number);
          var ratio = contrastRatio(parts[0] * 255, parts[1] * 255, parts[2] * 255);
          if (ratio < minContrast) minContrast = ratio;
        });
        var extract = root.CleanRoom.PdfRedact && root.CleanRoom.PdfRedact.extractStrings;
        if (extract) allText += extract(content).join(' ');
      });
    });

    if (minSize < 999) {
      checked.push('font sizes');
      if (minSize < 11) issues.push('Very small text found (' + minSize + ' pt). Aim for 14–20 pt for easy reading.');
      else if (minSize < 14) issues.push('Small text found (' + minSize + ' pt). Larger print helps low-vision readers.');
    } else {
      issues.push('No standard text-size operators found — this PDF may be scanned images or use custom fonts.');
    }
    if (minContrast < 4.5 && minContrast <= 21) {
      checked.push('text colour contrast');
      issues.push('Low text contrast detected (about ' + minContrast.toFixed(1) + ':1 against white; WCAG AA asks for 4.5:1).');
    }
    if (!doc.getTitle()) issues.push('PDF has no document title (screen readers and bookmarks use it).');
    if (allText.trim().length < 40) issues.push('Very little selectable text was found — a readable copy may need OCR.');
    return { issues: issues, checked: checked, kind: 'PDF document' };
  }

  async function auditHtml(bytes) {
    var html = Bytes.text(bytes);
    var issues = [];
    var checked = ['language tag', 'headings', 'image descriptions', 'page title'];
    if (!/<html[^>]+lang\s*=/i.test(html)) issues.push('No language declared on <html> (add lang="en", etc.).');
    if (!/<h1[\s>]/i.test(html)) issues.push('No main heading (<h1>) found.');
    if (!/<title[\s>][^<]+/i.test(html)) issues.push('No page title found.');
    var imgs = html.match(/<img\b[^>]*>/gi) || [];
    var noAlt = imgs.filter(function (tag) { return !/\balt\s*=/i.test(tag); });
    if (noAlt.length) issues.push(noAlt.length + ' image(s) without alt text.');
    return { issues: issues, checked: checked, kind: 'HTML page' };
  }

  async function auditOffice(bytes, filename) {
    var ext = Bytes.ext(filename);
    var entries = await ZipRead.readZip(bytes);
    var map = {};
    entries.forEach(function (e) { map[e.name] = e; });
    var issues = [];
    var checked = ['document structure', 'headings', 'image descriptions'];
    if (ext === 'docx') {
      var xml = map['word/document.xml'] ? Bytes.text(map['word/document.xml'].data) : '';
      if (!/w:pStyle[^>]*w:val="Heading/i.test(xml)) issues.push('No heading styles found — add Headings so screen readers can navigate.');
      var imgs2 = (xml.match(/<wp:docPr\b[^>]*>/g) || []);
      var noDesc = imgs2.filter(function (t) { return !/descr\s*=\s*"[^"]+"/.test(t); });
      if (noDesc.length) issues.push(noDesc.length + ' image(s) without a text description.');
    } else if (ext === 'xlsx') {
      if (!map['xl/worksheets/sheet1.xml']) issues.push('No readable worksheet found.');
      checked = ['worksheet structure'];
    } else if (ext === 'pptx') {
      var slides = entries.filter(function (e) { return /^ppt\/slides\/slide\d+\.xml$/i.test(e.name); });
      if (!slides.length) issues.push('No readable slides found.');
      checked = ['slide structure'];
    }
    return { issues: issues, checked: checked, kind: 'Office document' };
  }

  async function auditText(bytes) {
    var content = Bytes.text(bytes);
    var lines = content.split('\n');
    var longLines = lines.filter(function (l) { return l.length > 110; }).length;
    var words = content.trim().split(/\s+/).filter(Boolean);
    var upper = words.filter(function (w) { return /^[A-Z]{3,}$/.test(w); }).length;
    var issues = [];
    if (longLines) issues.push(longLines + ' very long line(s) (>110 characters) — shorter lines are easier to scan.');
    if (words.length > 20 && upper / words.length > 0.3) issues.push('Lots of ALL-CAPS text — hard to read for many people.');
    return { issues: issues, checked: ['line length', 'capitalisation'], kind: 'Plain text' };
  }

  async function audit(file, bytes) {
    var ext = Bytes.ext(file.name);
    try {
      var res;
      if (ext === 'pdf') res = await auditPdf(bytes);
      else if (ext === 'html' || ext === 'htm') res = await auditHtml(bytes);
      else if (['docx', 'xlsx', 'pptx'].indexOf(ext) >= 0) res = await auditOffice(bytes, file.name);
      else if (['txt', 'md', 'csv', 'json', 'log'].indexOf(ext) >= 0) res = await auditText(bytes);
      else return {
        inputName: file.name, outputName: null, inputBytes: bytes, outputBytes: null,
        shaBefore: '', shaAfter: null, found: ['Format not supported for this check'],
        note: 'Not checked', status: 'error', diagnostic: true
      };

      var score = Math.max(0, 100 - res.issues.length * 18);
      var found = res.issues.length
        ? res.issues.map(function (i) { return i; })
        : ['No common readability problems found'];
      found.push('Checked: ' + res.checked.join(', '));
      return {
        inputName: file.name,
        outputName: null,
        inputBytes: bytes,
        outputBytes: null,
        shaBefore: '', shaAfter: null,
        found: found,
        note: (res.issues.length ? res.issues.length + ' issue(s) · ' : 'Looks clear · ') +
          'readability score ' + score + '/100 · read-only',
        status: 'done',
        diagnostic: true,
        score: score,
        kind: res.kind
      };
    } catch (err) {
      return {
        inputName: file.name, outputName: null, inputBytes: bytes, outputBytes: null,
        shaBefore: '', shaAfter: null,
        found: ['Could not check: ' + err.message],
        note: 'Not checked', status: 'error', diagnostic: true
      };
    }
  }

  var api = { audit: audit, contrastRatio: contrastRatio, auditText: auditText };
  ns.Accessibility = api;
  root.CleanRoom = ns;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
