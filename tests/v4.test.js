/* Tests for v4: measured network watchdog and governance documents. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
global.CleanRoom = global.CleanRoom || {};
require('../js/core/bytes.js');
const Watchdog = require('../js/core/watchdog.js');
const Proof = require('../js/proof.js');

test('watchdog distinguishes local static loads from uploads and external calls', () => {
  const page = 'https://anji-91.github.io';
  const local = Watchdog.classify({ name: page + '/CleanRoom/js/app.js', initiatorType: 'script' }, page);
  assert.equal(local.isUpload, false);
  assert.equal(local.isExternal, false);

  const ext = Watchdog.classify({ name: 'https://ads.example.com/track.js', initiatorType: 'script' }, page);
  assert.equal(ext.isExternal, true);

  const up = Watchdog.classify({ name: 'https://example.com/upload', initiatorType: 'fetch' }, page);
  assert.equal(up.isUpload, true);
  assert.equal(up.isExternal, true);
});

test('Proof Report records measured watchdog values', () => {
  const input = Buffer.from('hi');
  const records = [{
    inputName: 'a.txt', outputName: 'a.txt', inputBytes: input, outputBytes: input,
    shaBefore: 'a'.repeat(64), shaAfter: 'b'.repeat(64),
    found: [], note: 'Text', status: 'done'
  }];
  const w = { uploadRequests: 0, externalRequests: 0, localFilesLoaded: 24,
    method: 'Browser Performance Resource Timing' };
  const p = Proof.build(records, 'Clean before sharing', w);
  assert.equal(p.summary.measured.uploadRequests, 0);
  assert.equal(p.summary.measured.localFilesLoaded, 24);
  assert.ok(p.html.includes('Measured by this tab: 0 upload request(s)'));
});

test('governance, security, funding, roadmap, changelog and conduct exist', () => {
  const files = ['SECURITY.html', 'FUNDING.html', 'GOVERNANCE.html',
    'ROADMAP.html', 'CHANGELOG.html', 'CODE_OF_CONDUCT.html',
    'CONTRIBUTING.md', '.github/ISSUE_TEMPLATE/bug_report.yml',
    '.github/ISSUE_TEMPLATE/feature_request.yml', '.github/PULL_REQUEST_TEMPLATE.md'];
  files.forEach(f => assert.ok(fs.existsSync(path.join(ROOT, f)), 'missing ' + f));
  const gov = fs.readFileSync(path.join(ROOT, 'GOVERNANCE.html'), 'utf8');
  assert.ok(gov.includes('never uploaded'));
  const sec = fs.readFileSync(path.join(ROOT, 'SECURITY.html'), 'utf8');
  assert.ok(sec.includes('security/advisories/new'));
});

test('funding ledger is honest and machine-readable', () => {
  const ledger = JSON.parse(fs.readFileSync(path.join(ROOT, 'funding/ledger.json'), 'utf8'));
  assert.equal(ledger.totalReceived, 0);
  assert.equal(ledger.totalSpent, 0);
  assert.deepEqual(ledger.entries, []);
  assert.ok(ledger.policy.includes('No ads'));
});

test('single-file build includes watchdog and has no broken local doc links', () => {
  const html = fs.readFileSync(path.join(ROOT, 'dist/CleanRoom.html'), 'utf8');
  assert.ok(html.includes('/* js/core/watchdog.js */'));
  assert.ok(html.includes('Measured: 0 upload requests'));
  assert.equal(/href="(SECURITY|FUNDING|GOVERNANCE|ROADMAP|CHANGELOG|CODE_OF_CONDUCT)\.html"/.test(html), false);
  assert.ok(html.includes('github.com/Anji-91/CleanRoom/blob/main/SECURITY.html'));
});
