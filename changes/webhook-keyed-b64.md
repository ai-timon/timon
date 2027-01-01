---
type: fixed
---
Webhooks from services that send a base64 signature in a `t=...,v1=...` header are now accepted; they were refused as unsigned when the signature ended in `=`.
