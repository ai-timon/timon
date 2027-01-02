
<!-- Generated file. Do not edit by hand. Run npm run gen:sdk. -->

# Type Alias: PluginChatCommandDefinition

> **PluginChatCommandDefinition** = `object`

Slash commands a plugin answers in the chat (`ctx.chatCommands`), available from apiVersion 45.

## Properties

### argumentHint?

> `optional` **argumentHint?**: `string`

What to type after the command, up to 100 characters: `<condition> | clear`.

***

### description

> **description**: `string`

One line, up to 200 characters, shown in the `/` menu.

***

### name

> **name**: `string`

Lowercase letters, digits and `-`, 1 to 40, starting with a letter: `goal`
answers `/goal`. A skill of the person with the same name comes first;
`/<plugin id>:<name>` always reaches the command.

## Methods

### run()

> **run**(`call`): [`PluginChatCommandResult`](PluginChatCommandResult.md) \| `Promise`\<[`PluginChatCommandResult`](PluginChatCommandResult.md)\>

Called when a person sends the command, in their request: `ctx.user()` is
that person, and the other facades act with their rights. Typed by an agent, a
page, a channel or a script, the message stays ordinary text and this is not
called.

An agent that could not take the turn yet gets the message again later, and
the command runs again with it: doing the same thing twice must be harmless.
A throw stops the message; its text goes to the daemon's log and to nobody
else.

#### Parameters

##### call

[`PluginChatCommandCall`](PluginChatCommandCall.md)

#### Returns

[`PluginChatCommandResult`](PluginChatCommandResult.md) \| `Promise`\<[`PluginChatCommandResult`](PluginChatCommandResult.md)\>
