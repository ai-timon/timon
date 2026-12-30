---
type: fixed
---
A workflow webhook first published without authentication now gets its secret when you republish it with a signed scheme, instead of refusing every call. A schedule with an unknown time zone is refused when you publish the workflow, with a message naming the node.
