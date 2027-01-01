
<!-- Generated file. Do not edit by hand. Run npm run gen:sdk. -->

# Type Alias: PluginModels

> **PluginModels** = `object`

One question to a model, without tools (`ctx.models`), available from apiVersion 45.

## Methods

### ask()

> **ask**\<`T`\>(`question`): `Promise`\<[`PluginModelAnswer`](PluginModelAnswer.md)\<`T`\>\>

Asks once and answers once. The model gets no tool (the CLI's own are removed,
or refused where it cannot be started without them), no memory and nothing of
the conversation but what `prompt` holds; nothing is added to the mission.

#### Type Parameters

##### T

`T` = `undefined`

#### Parameters

##### question

[`PluginModelQuestion`](PluginModelQuestion.md)\<`T`\>

#### Returns

`Promise`\<[`PluginModelAnswer`](PluginModelAnswer.md)\<`T`\>\>
