---
type: fixed
---
On a freshly installed Debian 13 server, `timon upgrade` and `timon update apply` move the service onto the new version instead of failing with *Failed to connect to user scope bus*, and when a move fails, `desktop-runtime/update-apply.log` now says why.
