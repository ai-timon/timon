---
type: fixed
---
A workflow agent node that waits for an explicit signal now fails as soon as its turn errors or its mission ends without closing it, and its turns count toward the run's cost and cost limit, retried attempts included.
