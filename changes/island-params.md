---
type: fixed
---
When an agent proposes an island, a parameter named like a built-in JavaScript property (`constructor`, `toString`) is now checked like any other: refused when the content type does not declare it, and no longer reported as invalid when it is optional and left out.
