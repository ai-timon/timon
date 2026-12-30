---
type: fixed
---
`timon plugin check` now reports a `browser` entry in `package.json` whose file is not in the package. Without npm, it also reads `**/` in `files` as whole folders, so `lib/**/index.js` no longer covers `lib/not-index.js`.
