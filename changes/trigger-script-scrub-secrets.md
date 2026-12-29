---
type: fixed
---
When a trigger's script prints a secret inside JSON text, or a secret that contains another one, the journal and the failure alert now show `[secret NAME]` instead of all or part of its value. A script that cannot start no longer shows a secret's value in its error either.
