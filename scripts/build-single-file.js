/* build-single-file.js - produces dist/CleanRoom.html
   One self-contained HTML file (~700 KB) you can copy to a USB stick and
   double-click on any laptop. No server, no internet, no dependencies.
   Run with: node scripts/build-single-file.js */
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
fs.mkdirSync(DIST, { recursive: true });

let html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

// Inline the stylesheet
const css = fs.readFileSync(path.join(ROOT, 'css/style.css'), 'utf8');
html = html.replace('<link rel="stylesheet" href="css/style.css">', '<style>\n' + css + '\n</style>');

// Inline the icon as a data URI (no extra file request from file://)
const svg = fs.readFileSync(path.join(ROOT, 'icon.svg'), 'utf8');
const iconData = 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64');
html = html.replace(/<link rel="icon" href="icon\.svg"[^>]*>/, '<link rel="icon" href="' + iconData + '">');
html = html.replace(/<img src="icon\.svg"[^>]*>/g, '<img src="' + iconData + '" alt="" width="34" height="34">');

// A single file does not need a web manifest or service worker
html = html.replace(/\s*<link rel="manifest" href="manifest\.webmanifest">/, '');

// Inline every local script in source order, escaping any </script sequence
html = html.replace(/<script src="([^"]+)"><\/script>/g, function (_, src) {
  const code = fs.readFileSync(path.join(ROOT, src), 'utf8')
    .replace(/<\/script/gi, '<\\/script');
  return '<script>/* ' + src + ' */\n' + code + '\n</script>';
});

// In-file navigation: turn the guide/privacy links into in-page sections
html = html.replace(/href="README\.html"/g, 'href="#guide"');
html = html.replace(/href="PRIVACY\.html"/g, 'href="#privacy"');
html = html.replace(/href="guides\.html"/g, 'href="#guide"');
html = html.replace(/href="dist\/CleanRoom\.html"[^>]*>/g, 'href="#top"');

// Project governance docs live on GitHub; point to them instead of broken local paths
const REPO = 'https://github.com/Anji-91/CleanRoom/blob/main/';
['SECURITY.html', 'FUNDING.html', 'GOVERNANCE.html', 'ROADMAP.html',
 'CHANGELOG.html', 'CODE_OF_CONDUCT.html', 'CONTRIBUTING.md'].forEach(function (name) {
  html = html.split('href="' + name + '"').join('href="' + REPO + name + '"');
});
html = html.split('href="media/CleanRoom-beginner-intro.mp4"')
  .join('href="https://anji-91.github.io/CleanRoom/media/CleanRoom-beginner-intro.mp4"');

const inlineGuide = `
<section id="guide" class="verify" style="margin-top:1.5rem">
  <div class="panel-head"><span class="micro">QUICK GUIDE</span><span class="micro">INCLUDED IN THIS FILE</span></div>
  <p><strong>1.</strong> Choose a procedure on the left. <strong>2.</strong> Drop your files. <strong>3.</strong> Press "Run procedure" and download your cleaned copies plus the proof slip. Everything happens inside this file — nothing is uploaded.</p>
  <p class="hint">CR—01 cleans hidden metadata and verifies PDF word removal · CR—02 makes large-print documents · CR—03 prepares upload-ready photos · CR—04 is a read-only privacy checkup · CR—05 builds one ordered PDF packet · CR—06 is a read-only readability check.</p>
</section>
<section id="privacy" class="verify">
  <div class="panel-head"><span class="micro">PRIVACY</span><span class="micro">0 BYTES SENT</span></div>
  <p>This file has no server, no analytics, no ads, no login and no external scripts. To prove it: press <kbd>F12</kbd> → Network → All, run a procedure on a harmless test file, and see no upload. Then switch to Offline and run again — it still works.</p>
  <p class="hint">Optional local history is off by default. PDF redaction is fail-closed: if removal cannot be verified, no file is produced. Always open a redacted PDF visually before sharing. MIT License.</p>
</section>`;

html = html.replace('</main>', inlineGuide + '\n  </main>');
html = html.replace('<body>', '<body id="top">');
html = html.replace('<title>CleanRoom — Nothing leaves this room</title>',
  '<title>CleanRoom — Offline Single-File Edition</title>');

const out = path.join(DIST, 'CleanRoom.html');
fs.writeFileSync(out, html, 'utf8');

// Guard: confirm no external/local script or stylesheet references remain
const leftovers = html.match(/<script\s+src=|<link\s+rel="stylesheet"/gi) || [];
if (leftovers.length) throw new Error('Single-file build still has external references: ' + leftovers.join(', '));
console.log('Built', path.relative(ROOT, out), '(' + Math.round(Buffer.byteLength(html) / 1024) + ' KB)');
