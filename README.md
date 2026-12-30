# CleanRoom

**Your files. Your device. Zero uploads.**

CleanRoom is a small, free website that fixes everyday file problems right inside your browser. Photos, PDFs and documents are processed on your own laptop or phone — they are **never uploaded** anywhere. No account, no ads, no tracking, no subscription.

## What it does

1. **Clean before sharing** — removes hidden EXIF / GPS from JPG, PNG and WebP; clears author, dates, comments and thumbnails from PDF and Office files (.docx / .xlsx / .pptx); optional email/phone hiding in text files; and **verified PDF text redaction** (enter names or ID numbers — it removes them from the PDF's text and re-checks the finished file). **Fail-closed rule:** if removal cannot be verified, no file is produced. The Proof Report lists field names only, never your private values.
2. **Make it easy to read** — turns TXT, MD, CSV, HTML, JSON, DOCX, XLSX or PPTX into a large-print, high-contrast PDF plus an accessible HTML page (helpful for low vision, elderly family members and screen readers).
3. **Ready to upload** — shrinks a photo to an exact KB limit (for visa, job or government portals), converts JPG / WebP / PNG, strips EXIF automatically, or prints a 4×6 passport photo sheet (USCIS 2×2 or EU 35×45 mm).

4. **Privacy checkup (read-only)** — see everything a photo, PDF or Office file reveals (GPS, author, comments, private patterns in PDF text) **without changing a single file**, then click "Clean these files now" if you want them removed.
5. **Build one PDF packet** — put PDFs and photos in your chosen order with up/down buttons, add a cover sheet and contents checklist, and export one clean PDF. Optional exact KB limit is **fail-closed** (if it can't be met, no file is produced instead of something a portal rejects).
6. **Readability check (read-only)** — find tiny text, low contrast, missing titles or headings and image descriptions, with a plain-language score and a one-click jump to "Make it easy to read".

Every run ends with a **Proof Report** (printable stamped PDF, HTML or JSON) showing what changed and the SHA-256 fingerprint of each input and output file. You can download all results plus the report in one ZIP.

Extra help: **Simple view** (bigger text, fewer choices), **English / हिन्दी / Español** interface, folder drag-and-drop, a **Cancel** button, and a friendly warning for very large batches.

**Recipes** save your procedure settings as a small JSON file or `#recipe=` link you can share — no files inside, strictly validated on load. The **community recipe** picker offers ready-made setups contributed via `recipes/*.json`; they are compiled into `js/community-recipes.js`, so the site never fetches them at runtime. See [CONTRIBUTING.md](CONTRIBUTING.md) to add one.

**Local history is off by default**: only if you tick "Remember results", finished files stay in this browser's IndexedDB for 24 hours so a refresh won't lose them, with a one-click **Erase all saved files** button. Nothing is uploaded in any of this.

**Real-life guides** ([guides.html](guides.html)): plain step-by-step walkthroughs for sending documents safely, preparing phone uploads for a visa portal, and making documents readable for a family member.

### Build scripts (optional, no npm install)

```bash
node scripts/build-recipes.js       # compile recipes/*.json -> js/community-recipes.js
node scripts/build-single-file.js   # build dist/CleanRoom.html (one-file USB edition)
```

The site itself needs no build step; these scripts only regenerate the two generated files when contributors change them.

## How to use it

- **New here? Watch the [1-minute narrated beginner walkthrough](media/CleanRoom-beginner-intro.mp4)** — a real screen demo of all 6 procedures, with captions and [harmless trial files](trial-files/) you can download and follow along with.
- **Online:** open the published site (GitHub Pages link in the repository About section).
- **One file for a USB stick:** download [`dist/CleanRoom.html`](dist/CleanRoom.html) (~680 KB) — a single self-contained file with all styles, code, and an in-file guide and privacy page. Copy it to a USB drive and double-click on any laptop, with no internet.
- **Offline on your computer:** click **Download offline copy (ZIP)** on the site, or download this repository as ZIP, unzip it, and **double-click `index.html`**. It works directly from your hard drive or a USB stick.
- **Install on phone / laptop:** open the site in Chrome, Edge or Safari and choose **Add to Home Screen / Install**. After that it works without internet.

## Are you sure nothing is uploaded?

Yes — and you can check in 30 seconds:

1. Press `F12` → **Network** → select **All**.
2. Run any job with a harmless test file.
3. You will see no upload request and no analytics request at all.
4. Turn on **Offline** mode and run the job again. It still works.

There is no backend, no database, no analytics script and no third-party CDN in this repository. You can read every line of code yourself. See [PRIVACY.md](PRIVACY.md).

## Honest limits

- Works in your browser's memory, so very large files can hit your device's RAM limit. Everyday documents and photos are fine.
- "Ready to upload" supports JPG, PNG and WebP (not HEIC — use Safari or convert first).
- PDF text redaction works on PDFs with a readable text layer and standard encodings. Scanned image-only PDFs, protected PDFs and custom CID/glyph-encoded fonts are refused rather than guessed. Always open the result once to double-check visually.
- Large-print PDFs use standard Western Latin fonts; the accessible HTML version keeps every language and script.
- Metadata removal is careful but no tool can guarantee legal-grade redaction of every hidden copy of a document. Always double-check sensitive files before sharing.
- Password-protected PDFs are not supported.

## Simple project structure

```
CleanRoom/
├── index.html          The whole app (plain HTML, no build step)
├── css/style.css       High-contrast, accessible styles
├── js/app.js           Buttons, file list, downloads
├── js/proof.js         Builds the Proof Report
├── js/core/            Small, focused engines:
│   ├── bytes.js        Reading files, formatting sizes, downloads
│   ├── hash.js         Pure-JS SHA-256 (works offline from file://)
│   ├── zip.js          Tiny ZIP writer for downloading results
│   ├── zipread.js      Tiny ZIP reader for Office files
│   ├── metadata.js     Finds and removes hidden metadata
│   ├── pdf-redact.js   Verified, fail-closed PDF text redaction
│   ├── packet.js       Ordered PDF packet builder
│   ├── accessibility.js Readability / accessibility audit
│   ├── recipes.js      Strict recipe validation & sharing
│   └── history.js      Optional 24-hour local result history
├── js/i18n.js          English / Hindi / Spanish interface labels
├── js/jobs/            Six jobs: clean, readable, upload, checkup, packet, audit
├── lib/pdf-lib.min.js  Vendored PDF library (MIT, offline)
├── recipes/            Community recipe JSON files (PRs welcome)
├── trial-files/        Harmless synthetic samples used in the video (try them yourself)
├── media/              Narrated beginner walkthrough MP4
├── scripts/            build-recipes.js + build-single-file.js + make-trial-files.js
├── dist/CleanRoom.html One-file offline USB edition (~680 KB)
├── guides.html         Plain-language real-life walkthroughs
├── CONTRIBUTING.md     How to add a recipe or report a problem
├── tests/              Automated tests (node --test tests/*.test.js)
├── icon.svg + PNGs     App icons
├── manifest.webmanifest + sw.js   Offline installable app
├── PRIVACY.md          Privacy details and verification steps
└── LICENSE             MIT
```

## For developers

No `npm install`, no bundler, no framework, no server needed.

```bash
# Run tests (Node.js 18+)
node --test tests/*.test.js

# Or open directly
start index.html          # Windows
python -m http.server     # optional local web server
```

Contributions are welcome: keep every file simple, readable and dependency-free. Please add a test when you change a core engine.

## License

MIT — free to use, copy, study, change and share. See [LICENSE](LICENSE).

Made with care for ordinary people who just want their files handled safely.
