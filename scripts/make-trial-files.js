/* make-trial-files.js - generates harmless synthetic trial files for the
   beginner walkthrough and for anyone who wants to try CleanRoom themselves.
   Run with: node scripts/make-trial-files.js
   All names, emails and ID numbers below are fake. */
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const PDFLib = require('../lib/pdf-lib.min.js');
const Zip = require('../js/core/zip.js');

const OUT = path.resolve(__dirname, '..', 'trial-files');
fs.mkdirSync(OUT, { recursive: true });
const B = (s) => Buffer.from(s, 'utf8');
const u32 = (n) => Buffer.from([(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]);
function pngChunk(type, data) {
  const t = Buffer.from(type, 'ascii');
  const body = Buffer.concat([t, data]);
  return Buffer.concat([u32(data.length), body, u32(zlib.crc32(body) >>> 0)]);
}

async function main() {
  // 1. PDF with private text + author metadata
  {
    const doc = await PDFLib.PDFDocument.create();
    doc.setTitle('Quarterly Report');
    doc.setAuthor('Ram Kumar');
    doc.setCreator('Private Scanner 2.1');
    const f = await doc.embedFont(PDFLib.StandardFonts.Helvetica);
    const p = doc.addPage([520, 400]);
    p.drawText('QUARTERLY REPORT', { x: 36, y: 340, size: 18, font: f });
    p.drawText('Applicant: Ram Kumar', { x: 36, y: 300, size: 12, font: f });
    p.drawText('Email: ram.kumar@example.com', { x: 36, y: 276, size: 12, font: f });
    p.drawText('ID: 123456789012', { x: 36, y: 252, size: 12, font: f });
    p.drawText('Status: Approved for review.', { x: 36, y: 210, size: 12, font: f });
    fs.writeFileSync(path.join(OUT, '01-private-report.pdf'),
      Buffer.from(await doc.save({ updateMetadata: false })));
  }

  // 2. Tiny light-grey print PDF (for readability check)
  {
    const doc = await PDFLib.PDFDocument.create();
    const f = await doc.embedFont(PDFLib.StandardFonts.Helvetica);
    const p = doc.addPage([520, 400]);
    p.drawText('Please bring two passport photos and your ID to the office.', {
      x: 36, y: 300, size: 8, font: f, color: PDFLib.rgb(0.82, 0.84, 0.86)
    });
    fs.writeFileSync(path.join(OUT, '05-tiny-print.pdf'),
      Buffer.from(await doc.save({ updateMetadata: false })));
  }

  // 3. Simple receipt PDF (for packet builder)
  {
    const doc = await PDFLib.PDFDocument.create();
    doc.setTitle('Stationery Receipt');
    const f = await doc.embedFont(PDFLib.StandardFonts.Helvetica);
    const p = doc.addPage([520, 400]);
    p.drawText('RECEIPT  -  STATIONERY', { x: 36, y: 320, size: 16, font: f });
    p.drawText('Notebook x2        120', { x: 36, y: 275, size: 12, font: f });
    p.drawText('Pens x5             80', { x: 36, y: 250, size: 12, font: f });
    p.drawText('Total              200', { x: 36, y: 210, size: 12, font: f });
    fs.writeFileSync(path.join(OUT, '06-receipt.pdf'),
      Buffer.from(await doc.save({ updateMetadata: false })));
  }

  // 4. DOCX with hidden author + comment part
  {
    const docXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
      '<w:body><w:p><w:r><w:t>Dear landlord, please find my application attached.</w:t></w:r></w:p>' +
      '<w:p><w:r><w:t>I have enclosed my ID and two reference letters.</w:t></w:r></w:p>' +
      '</w:body></w:document>';
    const core = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" ' +
      'xmlns:dc="http://purl.org/dc/elements/1.1/">' +
      '<dc:title>Housing Application</dc:title><dc:creator>Anjani Singh</dc:creator>' +
      '<cp:lastModifiedBy>Revisor One</cp:lastModifiedBy></cp:coreProperties>';
    const zip = Zip.createZip([
      { name: '[Content_Types].xml', data: '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>' },
      { name: 'word/document.xml', data: docXml },
      { name: 'docProps/core.xml', data: core },
      { name: 'word/comments.xml', data: '<w:comments><w:comment>Private note</w:comment></w:comments>' },
      { name: 'docProps/thumbnail.jpeg', data: [0xff, 0xd8, 0xff, 0xd9] }
    ]);
    fs.writeFileSync(path.join(OUT, '02-letter.docx'), Buffer.from(zip));
  }

  // 5. Valid PNG with hidden tEXt / eXIf chunks
  {
    const w = 320, h = 240;
    const raw = Buffer.concat(Array.from({ length: h }, () =>
      Buffer.concat([Buffer.from([0]), Buffer.alloc(w * 3, 180)])));
    const ihdr = Buffer.concat([u32(w), u32(h), Buffer.from([8, 2, 0, 0, 0])]);
    const png = Buffer.concat([
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
      pngChunk('IHDR', ihdr),
      pngChunk('tEXt', B('Author\0Secret Camera')),
      pngChunk('eXIf', B('GPS 28.6139, 77.2090')),
      pngChunk('IDAT', zlib.deflateSync(raw)),
      pngChunk('IEND', Buffer.alloc(0))
    ]);
    fs.writeFileSync(path.join(OUT, '03-photo.png'), png);
  }

  // 6. Plain text with contact details and ALL CAPS line
  {
    fs.writeFileSync(path.join(OUT, '04-notes.txt'),
      'IMPORTANT NOTES FOR THIS WALKTHROUGH\n' +
      'Contact Ram Kumar at ram.kumar@example.com or 9876543210.\n' +
      'This is a harmless synthetic file created only for the CleanRoom beginner demo.\n');
  }

  fs.writeFileSync(path.join(OUT, 'README.txt'),
    'CleanRoom synthetic trial files\n' +
    '==============================\n' +
    'Every name, email, phone number and ID here is fake.\n' +
    'Use these files to follow the beginner walkthrough video.\n\n' +
    '01-private-report.pdf  -> CR-01 (clean + verified PDF redaction) & CR-04 (checkup)\n' +
    '02-letter.docx         -> CR-01 (Office metadata) & CR-02 (make easy to read)\n' +
    '03-photo.png           -> CR-01 (EXIF/GPS strip) & CR-03 (upload-ready photo)\n' +
    '04-notes.txt           -> CR-01 (hide emails/phones) & CR-02 (large-print / HTML)\n' +
    '05-tiny-print.pdf      -> CR-06 (readability check) then CR-02 (fix)\n' +
    '06-receipt.pdf         -> CR-05 (build one PDF packet with 01 + 03)\n');
  console.log('Created synthetic trial files in', OUT);
}

main().catch(e => { console.error(e); process.exit(1); });
