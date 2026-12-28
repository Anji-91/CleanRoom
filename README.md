# CleanRoom

**Your files. Your device. Zero uploads.**

CleanRoom is a small, free website that fixes everyday file problems right inside your browser. Photos, PDFs and documents are processed on your own laptop or phone — they are **never uploaded** anywhere. No account, no ads, no tracking, no subscription.

## What it does

1. **Clean before sharing** — removes hidden EXIF / GPS from JPG, PNG and WebP; clears author, dates, comments and thumbnails from PDF and Office files (.docx / .xlsx / .pptx); optional email/phone hiding in text files; and **verified PDF text redaction** (enter names or ID numbers — it removes them from the PDF's text and re-checks the finished file). **Fail-closed rule:** if removal cannot be verified, no file is produced. The Proof Report lists field names only, never your private values.
2. **Make it easy to read** — turns TXT, MD, CSV, HTML, JSON, DOCX, XLSX or PPTX into a large-print, high-contrast PDF plus an accessible HTML page (helpful for low vision, elderly family members and screen readers).
3. **Ready to upload** — shrinks a photo to an exact KB limit (for visa, job or government portals), converts JPG / WebP / PNG, strips EXIF automatically, or prints a 4×6 passport photo sheet (USCIS 2×2 or EU 35×45 mm).

4. **Privacy checkup (read-only)** — see everything a photo, PDF or Office file reveals (GPS, author, comments, private patterns in PDF text) **without changing a single file**, then click "Clean these files now" if you want them removed.

Every run ends with a **Proof Report** (printable stamped PDF, HTML or JSON) showing what changed and the SHA-256 fingerprint of each input and output file. You can download all results plus the report in one ZIP.

Extra help: **Simple view** (bigger text, fewer choices), **English / हिन्दी / Español** interface, folder drag-and-drop, a **Cancel** button, and a friendly warning for very large batches.

## How to use it

- **Online:** open the published site (GitHub Pages link in the repository About section).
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
│   └── pdf-redact.js   Verified, fail-closed PDF text redaction
├── js/i18n.js          English / Hindi / Spanish interface labels
├── js/jobs/            Four jobs: clean, readable, upload, checkup
├── lib/pdf-lib.min.js  Vendored PDF library (MIT, offline)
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
