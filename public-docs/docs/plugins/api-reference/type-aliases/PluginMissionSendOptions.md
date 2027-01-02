
<!-- Generated file. Do not edit by hand. Run npm run gen:sdk. -->

# Type Alias: PluginMissionSendOptions

> **PluginMissionSendOptions** = `object`

Quota of a turn and the backend a message moves to (`ctx.missions.send`), available from apiVersion 45.

## Properties

### fallback?

> `optional` **fallback?**: `"exhausted"` \| `"now"`

API 45 — what to do about the mission's quota. The next backend is the one
Timon would pick for this conversation: its declared fallback, then the
automatic ones. The mission keeps its id, its thread and its context.

- left out: a backend out of quota refuses the message (`backend_exhausted`);
- `exhausted`: the conversation moves when its backend is out of quota;
- `now`: it moves even with quota left, for a plugin that leaves a backend
  before its window is full. With nowhere to go, the message goes out where
  the conversation is.

`backend_exhausted` then means that the whole chain is dry; the error carries
`resetsAt`, the reopening its provider announced, or null. Nothing moves for
a mission of a task or a workflow, whose runner does it, nor for one kept on
the AI a person chose.

***

### instructions?

> `optional` **instructions?**: `string`

API 45 — what the agent reads before `text`: how to work, what to check. The
thread keeps it folded above the message, as a command's own instructions, so
that the person reads `text` only. 50 000 characters at most.
