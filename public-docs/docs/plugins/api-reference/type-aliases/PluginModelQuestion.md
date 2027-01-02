
<!-- Generated file. Do not edit by hand. Run npm run gen:sdk. -->

# Type Alias: PluginModelQuestion\<T\>

> **PluginModelQuestion**\<`T`\> = `object`

One question to a model, without tools (`ctx.models`), available from apiVersion 45.

## Type Parameters

### T

`T` = `undefined`

## Properties

### backend?

> `optional` **backend?**: `string`

A backend of the catalogue (`ctx.backends`), in place of the mission's.

***

### fallback?

> `optional` **fallback?**: `"auto"` \| `"none"`

`auto`, the default: a backend out of quota or unavailable is passed over
for the next one of the fallback chain. `none`: it ends the call.

***

### missionId?

> `optional` **missionId?**: `string`

The mission the question is about, one the caller can see. The question then
runs on that mission's backend, for its owner, and follows its fallbacks.
Without it: the default backend, for the caller.

***

### model?

> `optional` **model?**: `string`

A model of that backend. By default its lightest one.

***

### prompt

> **prompt**: `string`

What it is asked about, up to 200000 characters. Text an agent or a web page
wrote may try to steer the answer: say in `system` that it is data.

***

### schema?

> `optional` **schema?**: [`PluginModelSchema`](PluginModelSchema.md)\<`T`\>

Checks the answer, which must then be JSON: Timon asks the model for JSON
only, reads it and hands it to `parse`. Describe the shape in `system`.

***

### system

> **system**: `string`

What the model is asked to do, up to 20000 characters.

***

### timeoutMs?

> `optional` **timeoutMs?**: `number`

For the whole call, every backend it tries included: 1000 to 300000 ms, 60000 by default.
