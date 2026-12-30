---
type: fixed
---
`timon agent create` and `timon agent update` no longer take piped text as the system prompt when the command also names a setting such as `--model`, so a script, a CI job or an `ssh` session keeps the prompt and the rest of its commands; add `--prompt-stdin` to send the prompt on stdin.
