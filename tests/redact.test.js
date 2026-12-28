/* Tests for v1.1 safety features: verified PDF redaction, proof slip, i18n. */
const test = require('node:test');
const assert = require('node:assert/strict');

global.PDFLib = require('../lib/pdf-lib.min.js');
global.CleanRoom = global.CleanRoom || {};
const Bytes = require('../js/core/bytes.js');
const Hash = require('../js/core/hash.js');
const Metadata = require('../js/core/metadata.js');
const PdfRedact = require('../js/core/pdf-redact.js');
const Proof = require('../js/proof.js');
const I18n = require('../js/i18n.js');
const Clean = require('../js/jobs/clean.js');
const Checkup = require('../js/jobs/checkup.js');

const B = global.CleanRoom.Bytes;

function hex(s) { return '<' + Array.from(Buffer.from(s, 'latin1')).map(b => b.toString(16).padStart(2, '0')).join('') + '>'; }

async function makePdfWithText(text) {
  const doc = await PDFLib.PDFDocument.create();
  doc.setTitle('Alice Private Report');
  doc.setAuthor('Alice Doe');
  const font = await doc.embedFont(PDFLib.StandardFonts.Helvetica);
  const page = doc.addPage([400, 300]);
  page.drawText(text, { x: 20, y: 200, size: 11, font });
  return Bytes.toBytes(await doc.save({ updateMetadata: false }));
}

test('matcher finds custom words and built-in private patterns', () => {
  const m = PdfRedact.buildMatcher(['Jane Doe'], true);
  const s = 'Contact Jane Doe at jane@example.com or 9876543210';
  const hits = s.match(m.regex);
  assert.equal(hits.length, 3);
  assert.ok(hits.includes('Jane Doe'));
  assert.ok(hits.includes('jane@example.com'));
});

test('content-stream hex strings are redacted', () => {
  const m = PdfRedact.buildMatcher(['Secret'], false);
  const stream = 'BT ' + hex('The Secret word') + ' Tj ET';
  const r = PdfRedact.transformStream(stream, m, 'redact');
  assert.equal(r.count, 1);
  assert.ok(!r.content.includes(hex('The Secret word')));
  assert.ok(PdfRedact.extractStrings(r.content).join('').includes('[REDACTED]'));
});

test('content-stream literal strings with escapes are redacted', () => {
  const m = PdfRedact.buildMatcher(['Alice'], false);
  const stream = 'BT (Hello \\(Alice\\)) Tj ET';
  const r = PdfRedact.transformStream(stream, m, 'redact');
  assert.equal(r.count, 1);
  assert.ok(r.content.includes('<'));
});

test('undecodable glyph IDs fail closed', () => {
  const m = PdfRedact.buildMatcher(['Alice'], false);
  const stream = '<00010002000300040005> Tj';
  const r = PdfRedact.transformStream(stream, m, 'redact');
  assert.equal(r.undecodable, true);
});

test('PDF redaction removes target text, keeps other text, and verifies', async () => {
  const input = await makePdfWithText('Hello Alice Doe, email alice@example.com');
  const clean = await Metadata.scrubPdf(input);
  const res = await PdfRedact.process(clean.bytes, ['Alice Doe'], true, 'redact');
  assert.equal(res.count, 2); // 'Alice Doe' + 'alice@example.com'
  const check = await PdfRedact.verifyClean(PDFLib, res.bytes, ['Alice Doe']);
  assert.equal(check.ok, true);
  const doc = await PDFLib.PDFDocument.load(res.bytes, { updateMetadata: false });
  assert.equal(doc.getPageCount(), 1);
  assert.equal(doc.getTitle(), '');
});

test('fail-closed if target remains in PDF metadata', async () => {
  const input = await makePdfWithText('Hello Alice Doe');
  await assert.rejects(
    PdfRedact.process(input, ['Alice Doe'], false, 'redact'),
    /Could not verify removal/
  );
});

test('verifyClean catches remaining text (fail-closed check works)', async () => {
  const input = await makePdfWithText('Still Private Here');
  const check = await PdfRedact.verifyClean(PDFLib, input, ['Still Private']);
  assert.equal(check.ok, false);
  assert.deepEqual(check.remaining, ['Still Private']);
});

test('Clean job chains metadata scrub + verified PDF redaction', async () => {
  const input = await makePdfWithText('Patient Ram Kumar, 123456789012');
  const rec = await Clean.run({ name: 'report.pdf' }, input, {
    redactPdf: true, redactTargets: ['Ram Kumar']
  });
  assert.equal(rec.status, 'done');
  assert.equal(rec.outputName, 'report-redacted.pdf');
  const check = await PdfRedact.verifyClean(PDFLib, rec.outputBytes, ['Ram Kumar', '123456789012']);
  assert.equal(check.ok, true);
  const doc = await PDFLib.PDFDocument.load(rec.outputBytes, { updateMetadata: false });
  assert.equal(doc.getTitle(), '');
  assert.equal(doc.getAuthor(), '');
  assert.ok(rec.found.some(f => f.includes('verified')));
});

test('Checkup job is strictly read-only', async () => {
  const input = await makePdfWithText('Contact raj@example.com');
  const rec = await Checkup.run({ name: 'sample.pdf' }, input);
  assert.equal(rec.status, 'done');
  assert.equal(rec.diagnostic, true);
  assert.equal(rec.outputBytes, null);
  assert.ok(rec.found.some(f => f.includes('raj@example.com')));
});

test('Proof slip PDF is generated locally and valid', async () => {
  const input = Bytes.utf8('test');
  const records = [{
    inputName: 'a.txt', outputName: 'a.txt', inputBytes: input, outputBytes: input,
    shaBefore: 'a'.repeat(64), shaAfter: 'b'.repeat(64),
    found: ['Email address'], note: 'Text file', status: 'done'
  }];
  const p = Proof.build(records, 'Clean before sharing');
  const pdfBytes = await Proof.makePdf(p.summary);
  assert.equal(Bytes.text(pdfBytes.slice(0, 5)), '%PDF-');
  const doc = await PDFLib.PDFDocument.load(pdfBytes, { updateMetadata: false });
  assert.equal(doc.getPageCount(), 1);
  assert.equal(doc.getTitle(), 'CleanRoom Proof Slip');
});

test('all i18n languages share the same keys', () => {
  const en = Object.keys(I18n.DICT.en).sort();
  ['hi', 'es'].forEach(lang => {
    assert.deepEqual(Object.keys(I18n.DICT[lang]).sort(), en, lang + ' key mismatch');
    Object.keys(I18n.DICT.en).forEach(k => assert.ok(I18n.DICT[lang][k].trim().length > 0));
  });
});
