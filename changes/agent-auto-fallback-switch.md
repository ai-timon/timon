---
type: fixed
---
An expired or missing sign-in reported as "HTTP 429" is no longer taken for an exhausted quota, so it no longer sets the backend aside and moves the conversation elsewhere. `timon agent update <name> --auto-fallback false` also keeps an agent on its own backend: only a fallback you declared on a task, a series or a pipeline step can still move it.
