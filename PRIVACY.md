# Privacy — plain words, verifiable

**CleanRoom uploads 0 bytes of your files.**

- There is **no server** that receives your documents. This repository is only static HTML, CSS and JavaScript.
- There is **no analytics**, no cookies, no advertising, no login, no database and no external CDN.
- All work happens inside your browser tab using JavaScript, Canvas and a local copy of `pdf-lib`.
- Files stay in your device's memory and disappear when you refresh or close the tab.
- If you install the app, the browser caches only CleanRoom's own program files so it works offline — never your documents.

## Check it yourself (30 seconds)

1. Open the site or `index.html`.
2. Press `F12` (Windows/Linux) or `Cmd+Option+I` (Mac) → **Network** → select **All**.
3. Create a harmless test file with a unique word like `CLEANROOM_TEST_1234`.
4. Run any CleanRoom job and search the Network panel for that word — it will not appear.
5. Switch Network throttling to **Offline** and run the job again. It still succeeds.

## What we do NOT do

- We do not sell, share or store your files, filenames or results.
- We do not run cloud AI on your documents.
- We do not ask for an email address or account.
- We do not connect to crypto wallets or tokens.

## Honest note on the Proof Report

The report shows the SHA-256 fingerprint of every input and output, plus a plain-language list of the metadata fields or changes CleanRoom found. It is a helpful audit trail, **not** a legal certificate. For high-risk legal, medical or regulatory documents, verify with a second tool before sharing.

## Licenses of bundled code

- `lib/pdf-lib.min.js` — pdf-lib, MIT License (see `lib/PDF-LIB-LICENSE.md`).
- Everything else in this repository is original code under the MIT License.
