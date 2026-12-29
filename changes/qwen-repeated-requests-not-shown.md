---
type: known-issue
---
A Qwen Code mission does not say when Qwen Code stops waiting for a slow model and sends the same request again: it only shows as running. With a slow local model, raise the request time limit in Qwen Code's own settings (`generationConfig.timeout`).
