
<!-- Generated file. Do not edit by hand. Run npm run gen:sdk. -->

# Type Alias: AcpPermissionAsk

> **AcpPermissionAsk** = `object`

A `session/request_permission` of the agent, as a provider's own hook sees it (`AcpAgentSpec.permissionRequest`).

## Properties

### options

> `readonly` **options**: readonly `object`[]

The agent's options, as sent: `kind` is `allow_once`, `reject_once`… (left open).

#### kind

> `readonly` **kind**: `string`

#### name

> `readonly` **name**: `string`

#### optionId

> `readonly` **optionId**: `string`

***

### permissionMode

> `readonly` **permissionMode**: `PermissionMode` \| `null`

The mission's permission mode, fixed for the session's life; `null` when it has none.

***

### toolCall

> `readonly` **toolCall**: `Readonly`\<`Record`\<`string`, `unknown`\>\>

The `toolCall` object as the agent sent it (`toolCallId`, `title`, `content`…), unchecked: validate it.
