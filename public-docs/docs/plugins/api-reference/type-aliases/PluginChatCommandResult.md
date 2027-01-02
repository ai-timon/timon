
<!-- Generated file. Do not edit by hand. Run npm run gen:sdk. -->

# Type Alias: PluginChatCommandResult

> **PluginChatCommandResult** = \{ `kind`: `"done"`; `message?`: `string`; \} \| \{ `instructions?`: `string`; `kind`: `"send"`; `text`: `string`; \}

Slash commands a plugin answers in the chat (`ctx.chatCommands`), available from apiVersion 45.

## Union Members

### Type Literal

\{ `kind`: `"done"`; `message?`: `string`; \}

The command is over: the agent receives nothing, and files attached to the
message are dropped. `message` is shown to the person, up to 1000 characters.

***

### Type Literal

\{ `instructions?`: `string`; `kind`: `"send"`; `text`: `string`; \}

The agent receives a turn in place of what was typed. `text` is what the
conversation shows as the person's message, up to 20000 characters;
`instructions` is added before it, folded in the conversation, up to 50000.
Neither is read as a command again.
