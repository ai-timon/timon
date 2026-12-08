---
type: added
---
Kanban pipelines can now reuse steps from a step library: write a step once as a versioned template (or duplicate the built-in code, review, merge and doc steps) in the new Steps tab of the Pipelines page, with `timon task step` or the `kanban_step_*` tools, then insert it with the "+" of any pipeline's canvas, where the step may still set its own instructions, models and runner.
