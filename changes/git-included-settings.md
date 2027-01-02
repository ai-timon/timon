---
type: changed
---
Timon now only reads a repository whose own `.git/config` includes another file (`include.path`) and leaves changes there to Git in a terminal; it runs no Git command that reads settings when that `config` is a symbolic link. A message says why, and the same include in your `~/.gitconfig` works as before.
