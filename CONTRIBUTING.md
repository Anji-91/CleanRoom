# Contributing to CleanRoom

Thank you for helping make private file handling easier for ordinary people.

## Ground rules

- **No uploads, no analytics, no accounts, no ads, no external CDN, no build step.** A pull request that adds any of these will be rejected.
- **Fail closed.** If a transformation cannot be verified, produce no file rather than a risky guess.
- **Keep it readable.** Plain JavaScript, small files, clear comments. A beginner should be able to open any file and understand it.
- **Test your change:** `node --test tests/*.test.js`

## Adding a community recipe

1. Copy one file from `recipes/` and give it a descriptive name (for example `school-exam-packets.json`).
2. Keep only allowed fields: `app`, `version`, `name`, `job`, `options`.
   - `job` must be one of: `clean`, `readable`, `upload`, `checkup`, `packet`, `audit`.
   - `options` accepts only known keys; see `js/core/recipes.js` for the exact allowlist.
   - **Never put personal data, URLs to fetch, or code in a recipe.**
3. Run `node scripts/build-recipes.js` to regenerate `js/community-recipes.js`.
4. Run `node --test tests/*.test.js` and open a pull request with both files.

Recipe names should describe the human task ("Small JPG under 240 KB"), not a technical flag.

## Changing the interface or engines

- Keep all user-facing copy in plain language; add new labels to all three languages in `js/i18n.js` (English, हिन्दी, Español) and keep key parity.
- After changing any file listed in `sw.js`, bump `CACHE` (for example `cleanroom-v5` → `cleanroom-v6`) so returning offline users receive the update.
- If you change `index.html`, `css/style.css`, or any `js/` file, regenerate the one-file USB edition with `node scripts/build-single-file.js` and commit `dist/CleanRoom.html`.

## Reporting a problem

Open a GitHub issue with: the CleanRoom version, browser and device, the file type involved, and **a harmless synthetic test file** — never a real personal document.

## License

By contributing, you agree your work is licensed under the MIT License (see `LICENSE`).
