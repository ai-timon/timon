
<!-- Generated file. Do not edit by hand. Run npm run gen:sdk. -->

# Type Alias: PluginTurnQuota

> **PluginTurnQuota** = `Readonly`\<\{ `backend`: `string`; `continues`: `boolean`; `kind`: `"rate_limit"` \| `"exhausted"`; `model`: `string` \| `null`; `resetsAt`: `number` \| `null`; \}\>

Quota of a turn and the backend a message moves to (`ctx.missions.send`), available from apiVersion 45.
