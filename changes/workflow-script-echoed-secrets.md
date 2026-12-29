---
type: fixed
---
When the program of a workflow's **Script** node prints a secret it was given, the run now shows `[secret NAME]` instead of its value, however short the secret is. A secret with quotes, backslashes or line breaks is also hidden when the program, or the service called by an **HTTP request** node, writes it inside JSON text.
