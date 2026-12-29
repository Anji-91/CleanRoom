## What does this change do, in plain words?

## Checklist
- [ ] No uploads, no analytics, no accounts, no ads, no external CDN
- [ ] Fails closed when a safety check cannot verify the result
- [ ] `node --test tests/*.test.js` passes
- [ ] New labels added to all three languages in `js/i18n.js` (if UI changed)
- [ ] `sw.js` cache version bumped (if any cached file changed)
- [ ] `dist/CleanRoom.html` regenerated with `node scripts/build-single-file.js` (if the app changed)
- [ ] Tested in a real browser, including Network → All showing zero uploads

If you changed a community recipe, see `CONTRIBUTING.md`.
