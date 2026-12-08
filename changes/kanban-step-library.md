---
type: added
---
Kanban pipelines can now reuse steps from a step library: write a step once as a versioned template (or duplicate the built-in code, review, merge and doc steps), with `timon task step` or the `kanban_step_*` tools, and name it from any pipeline step, which may still set its own instructions, models and runner.
