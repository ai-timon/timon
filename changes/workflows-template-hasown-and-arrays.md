---
type: fixed
---
In a workflow, templates and conditions can now read one item of a list by its position, such as `{{nodes.agent-1.output.tags.0}}`. A name that is not in the data, such as `toString`, now gives an empty text instead of "undefined", and `exists` no longer reports it as present.
