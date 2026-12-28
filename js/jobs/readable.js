/* jobs/readable.js - "Make it easy to read" job.
   Turns everyday documents into a large-print, high-contrast PDF and a
   clean accessible HTML page (good for low vision, elderly users, screen readers).
   Everything happens locally. */
(function (root) {
  'use strict';

  var ns = root.CleanRoom || {};
  var Bytes = ns.Bytes, Hash = ns.Hash, ZipRead = ns.ZipRead;

  function decodeEntities(s) {
    return s.replace(/&nbsp;/gi, ' ')
      .replace(/&amp;/gi, '&').replace(/&lt;/gi, '<').replace(/&gt;/gi, '>')
      .replace(/&quot;/gi, '"').replace(/&#39;/gi, "'")
      .replace(/&#(\d+);/g, function (_, n) { return String.fromCharCode(Number(n)); });
  }

  function xmlToText(xml) {
    return decodeEntities(
      xml.replace(/<[^>]+>/g, ' ')
        .replace(/[ \t]+/g, ' ')
        .replace(/\n[ \t]+/g, '\n')
    ).replace(/\n{3,}/g, '\n\n').trim();
  }

  function htmlToText(html) {
    return decodeEntities(
      html.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
        .replace(/<\/(p|div|h[1-6]|li|tr|br)>/gi, '\n')
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<[^>]+>/g, ' ')
    ).replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  }

  async function extractText(bytes, filename) {
    var ext = Bytes.ext(filename);
    var text = Bytes.text(bytes);

    if (ext === 'html' || ext === 'htm') return htmlToText(text);
    if (['txt', 'md', 'csv', 'json', 'log', 'xml', 'srt', 'vtt'].indexOf(ext) >= 0) return text.trim();

    if (!ZipRead.isZip(bytes)) return null;

    var entries = await ZipRead.readZip(bytes);
    var map = {};
    entries.forEach(function (e) { map[e.name] = e; });

    if (ext === 'docx' && map['word/document.xml']) {
      return xmlToText(Bytes.text(map['word/document.xml'].data)
        .replace(/<\/w:p>/g, '\n').replace(/<w:tab\s*\/>/g, '\t'));
    }
    if (ext === 'pptx') {
      var slides = entries.filter(function (e) { return /^ppt\/slides\/slide\d+\.xml$/i.test(e.name); })
        .sort(function (a, b) {
          return Number(/(\d+)/.exec(a.name)[1]) - Number(/(\d+)/.exec(b.name)[1]);
        });
      if (slides.length) {
        return slides.map(function (s, i) {
          return '--- Slide ' + (i + 1) + ' ---\n' +
            xmlToText(Bytes.text(s.data).replace(/<\/a:p>/g, '\n'));
        }).join('\n\n');
      }
    }
    if (ext === 'xlsx') {
      var shared = '';
      if (map['xl/sharedStrings.xml']) {
        var sxml = Bytes.text(map['xl/sharedStrings.xml'].data);
        shared = (sxml.match(/<si>[\s\S]*?<\/si>/g) || []).map(xmlToText);
      }
      var sheets = entries.filter(function (e) { return /^xl\/worksheets\/sheet\d+\.xml$/i.test(e.name); });
      if (sheets.length) {
        var xml = Bytes.text(sheets[0].data);
        var rows = (xml.match(/<row[\s\S]*?<\/row>/g) || []).map(function (row) {
          return (row.match(/<c[\s\S]*?<\/c>|<c[^>]*\/>/g) || []).map(function (cell) {
            var v = /<v>([\s\S]*?)<\/v>/.exec(cell);
            if (!v) {
              var inline = /<is>([\s\S]*?)<\/is>/.exec(cell);
              return inline ? xmlToText(inline[1]) : '';
            }
            var type = /t="([^"]+)"/.exec(cell);
            return type && type[1] === 's' ? (shared[Number(v[1])] || '') : v[1];
          }).join(' | ');
        });
        return rows.join('\n');
      }
    }
    return null;
  }

  function escapeHtml(s) {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function makeAccessibleHtml(title, bodyText) {
    var paragraphs = bodyText.split(/\n{2,}/).filter(Boolean).map(function (block) {
      if (/^--- .+ ---$/.test(block.trim())) return '<h2>' + escapeHtml(block.trim()) + '</h2>';
      return '<p>' + escapeHtml(block).replace(/\n/g, '<br>') + '</p>';
    }).join('\n');
    return '<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n' +
      '<meta name="viewport" content="width=device-width, initial-scale=1">\n' +
      '<title>' + escapeHtml(title) + '</title>\n<style>\n' +
      'body{font-family:system-ui,Arial,sans-serif;font-size:22px;line-height:1.7;' +
      'color:#101010;background:#fff;max-width:44rem;margin:2rem auto;padding:0 1.25rem}\n' +
      'h1{font-size:2rem;line-height:1.3}h2{font-size:1.4rem;margin-top:2rem}' +
      'p{margin:0 0 1.2rem;white-space:pre-wrap}\n' +
      'a{color:#0033aa}@media print{body{font-size:16pt}}\n' +
      '</style>\n</head>\n<body>\n<main>\n<h1>' + escapeHtml(title) + '</h1>\n' +
      paragraphs + '\n</main>\n</body>\n</html>\n';
  }

  function wrapLine(line, font, size, maxWidth) {
    var words = line.split(/\s+/);
    var out = [];
    var current = '';
    words.forEach(function (word) {
      var candidate = current ? current + ' ' + word : word;
      if (font.widthOfTextAtSize(candidate, size) <= maxWidth) { current = candidate; return; }
      if (current) out.push(current);
      current = '';
      // Very long single word: break by characters
      if (font.widthOfTextAtSize(word, size) > maxWidth) {
        var chunk = '';
        for (var i = 0; i < word.length; i++) {
          if (font.widthOfTextAtSize(chunk + word[i], size) > maxWidth && chunk) {
            out.push(chunk); chunk = word[i];
          } else chunk += word[i];
        }
        current = chunk;
      } else current = word;
    });
    if (current) out.push(current);
    return out.length ? out : [''];
  }

  function safeForPdf(s) {
    // Standard PDF Helvetica supports Western Latin characters only.
    return s.replace(/[^\x20-\x7e£€¥©®™°±×÷]/g, '?');
  }

  async function makeLargePrintPdf(title, bodyText, fontSize) {
    var PDFLib = root.PDFLib;
    if (!PDFLib) throw new Error('PDF engine (lib/pdf-lib.min.js) is not loaded.');
    var doc = await PDFLib.PDFDocument.create({ producer: 'CleanRoom (offline)', creator: 'CleanRoom' });
    doc.setTitle(title);
    doc.setSubject('Large-print accessible document');
    var font = await doc.embedFont(PDFLib.StandardFonts.Helvetica);
    var bold = await doc.embedFont(PDFLib.StandardFonts.HelveticaBold);
    var size = fontSize || 20;
    var margin = 54;
    var A4 = [595.28, 841.89];
    var maxWidth = A4[0] - margin * 2;
    var lineHeight = size * 1.45;
    var page = doc.addPage(A4);
    var y = A4[1] - margin;
    var pageNo = 1;

    function newPage() {
      page = doc.addPage(A4);
      y = A4[1] - margin;
      pageNo++;
    }

    // Title
    var titleLines = wrapLine(safeForPdf(title), bold, size + 6, maxWidth);
    titleLines.forEach(function (line) {
      if (y < margin + lineHeight) newPage();
      page.drawText(line, { x: margin, y: y, size: size + 6, font: bold });
      y -= lineHeight * 1.3;
    });
    y -= lineHeight * 0.5;

    var nonLatin = /[^\x20-\x7e£€¥©®™°±×÷]/.test(bodyText);
    var lines = [];
    bodyText.split('\n').forEach(function (raw) {
      if (!raw.trim()) { lines.push(''); return; }
      wrapLine(safeForPdf(raw), font, size, maxWidth).forEach(function (l) { lines.push(l); });
    });

    lines.forEach(function (line) {
      if (y < margin + lineHeight) newPage();
      if (line) page.drawText(line, { x: margin, y: y, size: size, font: font });
      y -= lineHeight;
    });

    var pages = doc.getPages();
    pages.forEach(function (p, i) {
      p.drawText('Page ' + (i + 1) + ' of ' + pages.length, {
        x: margin, y: 28, size: 10, font: font
      });
    });
    var bytes = await doc.save({ updateMetadata: false });
    return { bytes: Bytes.toBytes(bytes), nonLatin: nonLatin };
  }

  async function run(file, bytes, options) {
    options = options || {};
    var size = Number(options.fontSize) || 20;
    var base = Bytes.baseName(file.name);
    try {
      var body = await extractText(bytes, file.name);
      if (!body) throw new Error('This format is not supported yet. Use TXT, MD, CSV, HTML, JSON, DOCX, XLSX or PPTX.');
      if (!body.trim()) throw new Error('No readable text was found in this file.');

      var htmlStr = makeAccessibleHtml(base, body);
      var pdf = await makeLargePrintPdf(base, body, size);
      var found = ['Extracted readable text', 'Large-print PDF (' + size + ' pt, high contrast)',
        'Accessible HTML version included'];
      if (pdf.nonLatin) {
        found.push('Note: non-Latin letters are preserved in the HTML version; PDF uses Western Latin only');
      }
      return {
        inputName: file.name,
        outputName: base + '-large-print.pdf',
        inputBytes: bytes,
        outputBytes: pdf.bytes,
        shaBefore: Hash.sha256(bytes),
        shaAfter: Hash.sha256(pdf.bytes),
        extraFiles: [{ name: base + '-accessible.html', data: Bytes.utf8(htmlStr) }],
        found: found,
        note: 'Easy-to-read document',
        status: 'done',
        changed: true
      };
    } catch (err) {
      return {
        inputName: file.name, outputName: file.name,
        inputBytes: bytes, outputBytes: null,
        shaBefore: Hash.sha256(bytes), shaAfter: null,
        found: [], note: 'Could not make readable copy: ' + err.message,
        status: 'error', changed: false
      };
    }
  }

  var api = {
    run: run, extractText: extractText,
    makeAccessibleHtml: makeAccessibleHtml, makeLargePrintPdf: makeLargePrintPdf
  };
  ns.Jobs = ns.Jobs || {};
  ns.Jobs.Readable = api;
  root.CleanRoom = ns;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
