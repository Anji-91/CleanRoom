/* Tests for v2: Packet Builder, Accessibility audit, Recipes. */
const test = require('node:test');
const assert = require('node:assert/strict');

global.PDFLib = require('../lib/pdf-lib.min.js');
global.CleanRoom = global.CleanRoom || {};
const Bytes = require('../js/core/bytes.js');
const Hash = require('../js/core/hash.js');
const Metadata = require('../js/core/metadata.js');
const ZipRead = require('../js/core/zipread.js');
const PdfRedact = require('../js/core/pdf-redact.js');
const Packet = require('../js/core/packet.js');
const Accessibility = require('../js/core/accessibility.js');
const Recipes = require('../js/core/recipes.js');

async function makePdf(text, fontSize) {
  const doc = await PDFLib.PDFDocument.create();
  doc.setTitle('Source Doc');
  doc.setAuthor('Private Person');
  const font = await doc.embedFont(PDFLib.StandardFonts.Helvetica);
  const page = doc.addPage([400, 300]);
  page.drawText(text, { x: 20, y: 200, size: fontSize || 11, font });
  return Bytes.toBytes(await doc.save({ updateMetadata: false }));
}

test('Packet Builder combines PDFs in order with cover sheet and clears metadata', async () => {
  const a = await makePdf('FIRST SOURCE PAGE', 12);
  const b = await makePdf('SECOND SOURCE PAGE', 12);
  const res = await Packet.build([
    { file: { name: 'a.pdf' }, bytes: a },
    { file: { name: 'b.pdf' }, bytes: b }
  ], { title: 'Visa Packet', recipient: 'Consulate', paper: 'a4' });
  const doc = await PDFLib.PDFDocument.load(res.bytes, { updateMetadata: false });
  assert.equal(res.pages, 3); // cover + 2 pages
  assert.equal(doc.getTitle(), '');
  assert.equal(doc.getAuthor(), '');
  const c = doc.getPages()[0].node.get(PDFLib.PDFName.of('Contents'));
  const ref = c instanceof PDFLib.PDFArray ? c.get(0) : c;
  const st = doc.context.lookup(ref);
  const raw = st instanceof PDFLib.PDFRawStream
    ? PDFLib.decodePDFRawStream(st).decode() : st.getUnencodedContents();
  const cover = PdfRedact.extractStrings(Bytes.text(raw)).join(' ');
  assert.ok(cover.includes('CLEANROOM'));
  assert.ok(cover.includes('Visa Packet'));
  assert.ok(cover.includes('CONTENTS CHECKLIST'));
  assert.ok(cover.includes('0 BYTES SENT'));
});

test('Packet Builder is fail-closed when size limit cannot be met', async () => {
  const a = await makePdf('x'.repeat(2000), 12);
  await assert.rejects(
    Packet.build([{ file: { name: 'a.pdf' }, bytes: a }], { maxKB: 1 }),
    /above the 1 KB limit/
  );
});

test('Packet Builder rejects unsupported file types cleanly', async () => {
  await assert.rejects(
    Packet.build([{ file: { name: 'evil.exe' }, bytes: Bytes.utf8('MZ') }], {}),
    /Unsupported image/
  );
});

test('Accessibility audit flags tiny text, low contrast and missing title', async () => {
  const doc = await PDFLib.PDFDocument.create();
  const font = await doc.embedFont(PDFLib.StandardFonts.Helvetica);
  const page = doc.addPage([400, 300]);
  page.drawText('Tiny light text', { x: 20, y: 200, size: 8, font, color: PDFLib.rgb(0.85, 0.86, 0.88) });
  const bytes = Bytes.toBytes(await doc.save({ updateMetadata: false }));
  const res = await Accessibility.audit({ name: 'hard.pdf' }, bytes);
  assert.equal(res.status, 'done');
  assert.equal(res.diagnostic, true);
  assert.equal(res.outputBytes, null);
  assert.ok(res.found.some(f => f.includes('Very small text')));
  assert.ok(res.found.some(f => f.includes('Low text contrast')));
  assert.ok(res.found.some(f => f.includes('no document title')));
  assert.ok(res.score < 100);
});

test('Accessibility audit checks HTML language, headings and alt text', async () => {
  const html = '<html><body><img src="x.png"><p>Text</p></body></html>';
  const res = await Accessibility.audit({ name: 'page.html' }, Bytes.utf8(html));
  assert.ok(res.found.some(f => f.includes('No language')));
  assert.ok(res.found.some(f => f.includes('No main heading')));
  assert.ok(res.found.some(f => f.includes('without alt text')));
});

test('Accessibility audit reads plain text honestly', async () => {
  const res = await Accessibility.audit({ name: 'a.txt' }, Bytes.utf8('HELLO WORLD THIS IS ALL CAPS '.repeat(10)));
  assert.ok(res.found.some(f => f.includes('ALL-CAPS')));
});

test('Recipes validate strictly and round-trip through URL hash', () => {
  const good = {
    app: 'CleanRoom', version: 1, name: 'Passport photo',
    job: 'upload', options: { format: 'jpeg', targetKB: 240, sheet: 'uscis', evil: 'window.alert(1)' }
  };
  const v = Recipes.validate(good);
  assert.equal(v.ok, true);
  assert.equal(v.recipe.job, 'upload');
  assert.equal(v.recipe.options.targetKB, 240);
  assert.equal(v.recipe.options.evil, undefined);
  const back = Recipes.readHash(Recipes.encodeHash(v.recipe));
  assert.equal(back.ok, true);
  assert.equal(back.recipe.name, 'Passport photo');
});

test('Recipes reject unknown jobs and malformed links', () => {
  assert.equal(Recipes.validate({ job: 'deleteEverything' }).ok, false);
  assert.equal(Recipes.validate({ app: 'OtherApp', job: 'clean' }).ok, false);
  assert.equal(Recipes.readHash('#hello').ok, false);
  assert.equal(Recipes.readHash('#recipe=!!!').ok, false);
});
