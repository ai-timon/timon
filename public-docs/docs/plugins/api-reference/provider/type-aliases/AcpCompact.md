
<!-- Generated file. Do not edit by hand. Run npm run gen:sdk. -->

# Type Alias: AcpCompact

> **AcpCompact** = `object`

Native compaction of an ACP agent. The protocol has no compaction event, so the agent's own words are
the only sign it compacted: `notice` reads them.

## Properties

### command

> `readonly` **command**: `string`

The text of the turn that makes the agent compact (`/compact`). It is sent alone, Timon's instructions never in front of it.

## Methods

### notice()

> **notice**(`text`): [`AcpCompactNotice`](AcpCompactNotice.md) \| `null`

What the agent's words say of the compaction: every text it sent since the command, joined, each time it
says more. `running` keeps the turn open past the agent's reply, for an agent that answers at once and
compacts in the background (Kimi Code); `done` ends it with a `system/compact_boundary`, the context gauge
dropping to `postTokens`; `failed` ends it without one; null = nothing said yet about it. A turn that ends
on null or `failed` is a compaction that did not happen.

#### Parameters

##### text

`string`

#### Returns

[`AcpCompactNotice`](AcpCompactNotice.md) \| `null`
