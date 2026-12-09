
<!-- Generated file. Do not edit by hand. Run npm run gen:sdk. -->

# Type Alias: PluginApproval

> **PluginApproval** = `Readonly`\<\{ `agent`: `string`; `createdAt`: `number`; `expiresAt`: `number` \| `null`; `id`: `string`; `input`: `unknown`; `missionId`: `string`; `tool`: `string`; \}\>

A pending Allow / Deny card as a plugin reads it. `input` is a bounded and
redacted view of what the agent wants to run, never the raw payload and
never the files the card previewed.
