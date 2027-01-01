
<!-- Generated file. Do not edit by hand. Run npm run gen:sdk. -->

# Type Alias: PluginDataSourceDefinition

> **PluginDataSourceDefinition** = `object`

Live figures a plugin offers to the blank widgets (`ctx.dataSources`), available from apiVersion 44.

## Properties

### description

> **description**: `string`

For the agent that writes the page: what each field holds, its unit. Up to 1000 characters.

***

### id

> **id**: `string`

Lowercase letters, digits and `-`, 1 to 40, starting with a letter. The
catalogue shows it as `<plugin id>/<id>`, which is what a widget names.

***

### refreshSeconds?

> `optional` **refreshSeconds?**: `number`

Seconds before a value on screen is read again: 10 to 3600, 60 by default.

***

### sample

> **sample**: [`PluginJsonValue`](PluginJsonValue.md)

A made-up value of the shape `read` returns. Agents see it before any
person's figures; it must pass `schema`.

***

### schema

> **schema**: [`PluginIntegrationSchema`](PluginIntegrationSchema.md)

Checks every value (a Zod schema fits). A value it refuses is not shown.

***

### title

> **title**: `string`

One line, up to 80 characters. A person reads it when the source stops answering.

## Methods

### read()

> **read**(`request`): [`PluginJsonValue`](PluginJsonValue.md) \| `Promise`\<[`PluginJsonValue`](PluginJsonValue.md)\>

The current value, JSON of at most 64 KiB. Called only while a widget that
uses it is on screen, one call at a time per account, outside any request
(`ctx.user()` is undefined). A throw keeps the last value on screen, with its
age; its message goes to the daemon's log and to nobody else.

#### Parameters

##### request

[`PluginDataSourceRequest`](PluginDataSourceRequest.md)

#### Returns

[`PluginJsonValue`](PluginJsonValue.md) \| `Promise`\<[`PluginJsonValue`](PluginJsonValue.md)\>
