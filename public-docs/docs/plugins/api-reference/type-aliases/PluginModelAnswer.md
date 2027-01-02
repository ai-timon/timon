
<!-- Generated file. Do not edit by hand. Run npm run gen:sdk. -->

# Type Alias: PluginModelAnswer\<T\>

> **PluginModelAnswer**\<`T`\> = `object`

One question to a model, without tools (`ctx.models`), available from apiVersion 45.

## Type Parameters

### T

`T` = `undefined`

## Properties

### backend

> **backend**: `string`

Where the answer came from.

***

### data

> **data**: `T`

What `schema` returned; `undefined` without a schema.

***

### model

> **model**: `string` \| `null`

***

### skipped

> **skipped**: [`PluginSkippedBackend`](PluginSkippedBackend.md)[]

Backends passed over on the way, in order. Empty when the first one answered.

***

### text

> **text**: `string`
