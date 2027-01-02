
<!-- Generated file. Do not edit by hand. Run npm run gen:sdk. -->

# Type Alias: PluginChatCommandCall

> **PluginChatCommandCall** = `object`

`ctx.chatCommands` (API 45): slash commands a plugin answers in the chat.

## Properties

### agent

> `readonly` **agent**: `string`

The agent of that conversation.

***

### args

> `readonly` **args**: `string`

What follows the command, trimmed. Empty when nothing does.

***

### locale

> `readonly` **locale**: `string`

The language the person reads Timon in, to answer in it: `fr`, `pt-BR`. `en` when it is not known.

***

### missionId

> `readonly` **missionId**: `string`

The conversation the command was typed in. For the first message of a new
one, the id the mission will have: it does not exist yet, and never will
when the command answers `done` or the launch fails. `mission_started` says
it began.

***

### newConversation

> `readonly` **newConversation**: `boolean`

The command opens a conversation: nothing was said in it before.

***

### signal

> `readonly` **signal**: `AbortSignal`

Aborted after 30 seconds, and when the plugin unloads.
