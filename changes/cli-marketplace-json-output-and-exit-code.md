---
type: fixed
---
`timon plugin install --json` and `timon plugin update --json` now print only the JSON document on standard output, with the consent details on standard error, and `install --json` exits with code 1 when the plugin was installed but could not be loaded.
