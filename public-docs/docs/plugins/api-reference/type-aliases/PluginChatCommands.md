
<!-- Generated file. Do not edit by hand. Run npm run gen:sdk. -->

# Type Alias: PluginChatCommands

> **PluginChatCommands** = `object`

Slash commands a plugin answers in the chat (`ctx.chatCommands`), available from apiVersion 45.

## Methods

### register()

> **register**(`definition`): [`PluginChatCommandHandle`](PluginChatCommandHandle.md)

At most 16 per plugin. Throws on an invalid definition or a name another plugin answers.

#### Parameters

##### definition

[`PluginChatCommandDefinition`](PluginChatCommandDefinition.md)

#### Returns

[`PluginChatCommandHandle`](PluginChatCommandHandle.md)
