/* Tests for v3 generated artifacts: single-file USB build + community recipes. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
global.CleanRoom = global.CleanRoom || {};
require('../js/core/bytes.js');
const Recipes = require('../js/core/recipes.js');

test('single-file USB build exists and is fully self-contained', () => {
  const file = path.join(ROOT, 'dist/CleanRoom.html');
  assert.ok(fs.existsSync(file), 'dist/CleanRoom.html missing');
  const html = fs.readFileSync(file, 'utf8');
  assert.ok(Buffer.byteLength(html) < 1500 * 1024, 'single file unexpectedly large');
  assert.equal(/<script\s+src=/i.test(html), false, 'external script found');
  assert.equal(/<link\s+rel="stylesheet"/i.test(html), false, 'external stylesheet found');
  assert.equal(/<link\s+rel="manifest"/i.test(html), false, 'manifest reference found');
  assert.ok(html.includes('Nothing leaves'));
  assert.ok(html.includes('0 B SENT'));
  assert.ok(html.includes('/* js/core/packet.js */'));
  assert.ok(html.includes('/* js/core/pdf-redact.js */'));
  assert.ok(html.includes('/* js/community-recipes.js */'));
  assert.ok(html.includes('id="guide"') && html.includes('id="privacy"'));
  assert.ok(html.includes('data:image/svg+xml;base64,'));
});

test('all compiled community recipes pass strict validation', () => {
  const code = fs.readFileSync(path.join(ROOT, 'js/community-recipes.js'), 'utf8');
  const fn = new Function('window', code);
  const win = { CleanRoom: {} };
  fn(win);
  const list = win.CleanRoom.CommunityRecipes;
  assert.ok(Array.isArray(list) && list.length >= 5);
  list.forEach(r => {
    const v = Recipes.validate(r);
    assert.equal(v.ok, true, r.name + ': ' + (v.errors ? v.errors.join(', ') : ''));
    assert.ok(v.recipe.name.length > 0);
  });
});

test('real-life guides and contribution guide exist', () => {
  const guides = fs.readFileSync(path.join(ROOT, 'guides.html'), 'utf8');
  assert.ok(guides.includes('GUIDE 01') && guides.includes('GUIDE 03'));
  const contrib = fs.readFileSync(path.join(ROOT, 'CONTRIBUTING.md'), 'utf8');
  assert.ok(contrib.includes('Fail closed'));
});
