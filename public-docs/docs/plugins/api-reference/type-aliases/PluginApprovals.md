
<!-- Generated file. Do not edit by hand. Run npm run gen:sdk. -->

# Type Alias: PluginApprovals

> **PluginApprovals** = `object`

`ctx.approvals` (see `PluginContext`).

## Methods

### get()

> **get**(`id`): `Promise`\<`Readonly`\<\{ `agent`: `string`; `createdAt`: `number`; `expiresAt`: `number` \| `null`; `id`: `string`; `input`: `unknown`; `missionId`: `string`; `tool`: `string`; \}\> \| `undefined`\>

#### Parameters

##### id

`string`

#### Returns

`Promise`\<`Readonly`\<\{ `agent`: `string`; `createdAt`: `number`; `expiresAt`: `number` \| `null`; `id`: `string`; `input`: `unknown`; `missionId`: `string`; `tool`: `string`; \}\> \| `undefined`\>

***

### list()

> **list**(`filter?`): `Promise`\<`Readonly`\<\{ `agent`: `string`; `createdAt`: `number`; `expiresAt`: `number` \| `null`; `id`: `string`; `input`: `unknown`; `missionId`: `string`; `tool`: `string`; \}\>[]\>

#### Parameters

##### filter?

[`PluginApprovalListFilter`](PluginApprovalListFilter.md)

#### Returns

`Promise`\<`Readonly`\<\{ `agent`: `string`; `createdAt`: `number`; `expiresAt`: `number` \| `null`; `id`: `string`; `input`: `unknown`; `missionId`: `string`; `tool`: `string`; \}\>[]\>

***

### resolve()

> **resolve**(`id`, `decision`): `Promise`\<`Readonly`\<\{ `id`: `string`; `status`: `"allowed"` \| `"denied"`; \}\>\>

Allows or denies a tool-use card as a click would. `status` reflects what
the agent actually received, which can be `denied` after an allow when
Timon refuses that allow on its own. Throws `not_found` once the card is
resolved or expired.

#### Parameters

##### id

`string`

##### decision

[`PluginApprovalDecision`](PluginApprovalDecision.md)

#### Returns

`Promise`\<`Readonly`\<\{ `id`: `string`; `status`: `"allowed"` \| `"denied"`; \}\>\>
