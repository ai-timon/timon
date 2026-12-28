---
type: added
---
On macOS, `host.isolation.unixSockets` and its agent and project exceptions also take a list of socket paths, so a fenced mission can sign commits through `gpg-agent` without reaching Docker, `ssh-agent` or any other socket. On Linux a list opens nothing, and `timon doctor` says so.
