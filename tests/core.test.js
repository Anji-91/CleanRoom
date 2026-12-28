/* Automated tests for CleanRoom's core engines.
   Run with: node --test tests/*.test.js  (no npm install needed) */
const test = require('node:test');
const assert = require('node:assert/strict');

global.PDFLib = require('../lib/pdf-lib.min.js');
global.CleanRoom = global.CleanRoom || {};
const Bytes = require('../js/core/bytes.js');
const Hash = require('../js/core/hash.js');
const Zip = require('../js/core/zip.js');
const ZipRead = require('../js/core/zipread.js');
const Metadata = require('../js/core/metadata.js');
const Proof = require('../js/proof.js');
const Clean = require('../js/jobs/clean.js');
const Readable = require('../js/jobs/readable.js');

const B = global.CleanRoom.Bytes;

test('SHA-256 matches official test vectors', () => {
  assert.equal(Hash.sha256(Bytes.utf8('')),
    'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  assert.equal(Hash.sha256(Bytes.utf8('abc')),
    'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
});

test('ZIP writer and reader round-trip', async () => {
  const z = Zip.createZip([
    { name: 'hello.txt', data: 'Hello CleanRoom' },
    { name: 'folder/data.bin', data: new Uint8Array([1, 2, 3, 255]) }
  ]);
  assert.equal(ZipRead.isZip(z), true);
  const entries = await ZipRead.readZip(z);
  assert.equal(entries.length, 2);
  assert.equal(B.text(entries[0].data), 'Hello CleanRoom');
  assert.deepEqual(Array.from(entries[1].data), [1, 2, 3, 255]);
});

function u16(n) { return [(n >> 8) & 255, n & 255]; }
function u32(n) { return [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]; }

test('JPEG EXIF and comment segments are removed, image data kept', () => {
  const exif = Bytes.concat([Bytes.utf8('Exif\0\0'), new Uint8Array(20).fill(7)]);
  const comment = Bytes.utf8('Taken at my home');
  const scan = new Uint8Array([0xff, 0xda, 0x00, 0x08, 1, 2, 3, 4, 5, 6, 0xff, 0xd9]);
  const jpg = Bytes.concat([
    [0xff, 0xd8],
    0xff, 0xe1, ...u16(exif.length + 2), ...exif,
    0xff, 0xfe, ...u16(comment.length + 2), ...comment,
    scan
  ]);
  const res = Metadata.scrubJpeg(jpg);
  assert.equal(res.found.length, 2);
  assert.ok(res.found[0].includes('EXIF'));
  assert.ok(res.found[1].includes('comment'));
  assert.equal(Bytes.equals(jpg, res.bytes), false);
  assert.ok(res.bytes.length < jpg.length);
  assert.equal(res.bytes[0], 0xff);
  assert.equal(res.bytes[1], 0xd8);
  assert.equal(res.bytes[res.bytes.length - 1], 0xd9);
});

test('PNG metadata chunks are removed, image chunks kept', () => {
  function chunk(type, data) {
    const t = Bytes.utf8(type);
    return Bytes.concat([...u32(data.length), ...t, ...data, ...u32(0)]);
  }
  const png = Bytes.concat([
    [137, 80, 78, 71, 13, 10, 26, 10],
    chunk('IHDR', new Uint8Array(13)),
    chunk('tEXt', Bytes.utf8('Author\0Secret Name')),
    chunk('eXIf', Bytes.utf8('GPS data')),
    chunk('IDAT', new Uint8Array([1, 2, 3])),
    chunk('IEND', new Uint8Array(0))
  ]);
  const res = Metadata.scrubPng(png);
  assert.equal(res.found.length, 2);
  assert.equal(res.bytes.length, png.length - (12 + 'Author\0Secret Name'.length) - (12 + 'GPS data'.length));
  assert.ok(B.text(res.bytes).includes('IDAT'));
  assert.ok(!B.text(res.bytes).includes('Secret Name'));
});

test('PDF metadata is cleared and pages survive', async () => {
  const doc = await PDFLib.PDFDocument.create();
  doc.setTitle('Secret Contract');
  doc.setAuthor('Jane Doe');
  const font = await doc.embedFont(PDFLib.StandardFonts.Helvetica);
  const page = doc.addPage([200, 200]);
  page.drawText('Hello', { x: 20, y: 100, size: 12, font });
  const input = Bytes.toBytes(await doc.save());

  const res = await Metadata.scrubPdf(input);
  const check = await PDFLib.PDFDocument.load(res.bytes, { updateMetadata: false });
  assert.equal(check.getPageCount(), 1);
  assert.equal(check.getTitle(), '');
  assert.equal(check.getAuthor(), '');
  assert.ok(res.found.length >= 1);
});

test('Office core.xml personal fields are stripped', async () => {
  const core = '<?xml version="1.0"?><cp:coreProperties xmlns:dc="x" xmlns:cp="y">' +
    '<dc:creator>Alice Secret</dc:creator><cp:lastModifiedBy>Bob</cp:lastModifiedBy>' +
    '<cp:company>Acme</cp:company></cp:coreProperties>';
  const docx = Zip.createZip([
    { name: '[Content_Types].xml', data: '<Types/>' },
    { name: 'docProps/core.xml', data: core },
    { name: 'word/document.xml', data: '<w:document><w:p>Hello world</w:p></w:document>' }
  ]);
  const res = await Metadata.scrubOffice(docx);
  assert.equal(res.note, 'Office document');
  assert.ok(res.found.length >= 2);
  const entries = await ZipRead.readZip(res.bytes);
  const newCore = B.text(entries.find(e => e.name === 'docProps/core.xml').data);
  assert.ok(!newCore.includes('Alice Secret'));
  assert.ok(!newCore.includes('Bob'));
});

test('Proof Report records zero uploads and fingerprints', () => {
  const input = Bytes.utf8('test');
  const records = [{
    inputName: 'a.txt', outputName: 'a.txt',
    inputBytes: input, outputBytes: input,
    shaBefore: Hash.sha256(input), shaAfter: Hash.sha256(input),
    found: ['Email address'], note: 'Text file', status: 'done', changed: true
  }];
  const p = Proof.build(records, 'Clean before sharing');
  assert.equal(p.summary.bytesUploaded, 0);
  assert.equal(p.summary.itemsFoundOrChanged, 1);
  assert.ok(p.html.includes('0 bytes uploaded'));
  assert.ok(p.json.includes('sha256Before'));
});

test('Readable extracts plain text and Office text', async () => {
  const txt = await Readable.extractText(Bytes.utf8('Hello\nworld'), 'note.txt');
  assert.equal(txt, 'Hello\nworld');
  const docx = Zip.createZip([
    { name: '[Content_Types].xml', data: '<Types/>' },
    { name: 'word/document.xml', data: '<w:document><w:p>First line</w:p><w:p>Second line</w:p></w:document>' }
  ]);
  const out = await Readable.extractText(docx, 'letter.docx');
  assert.ok(out.includes('First line'));
  assert.ok(out.includes('Second line'));
});

test('Clean job returns a valid record', async () => {
  const file = { name: 'note.txt' };
  const bytes = Bytes.utf8('Contact me at alice@example.com');
  const rec = await Clean.run(file, bytes, { redactPii: true });
  assert.equal(rec.status, 'done');
  assert.equal(rec.shaBefore, Hash.sha256(bytes));
  assert.equal(rec.shaAfter, Hash.sha256(rec.outputBytes));
  assert.ok(B.text(rec.outputBytes).includes('[email hidden]'));
});
