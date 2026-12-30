
<!-- Generated file. Do not edit by hand. Run npm run gen:sdk. -->

# Type Alias: PluginDataSourceHandle

> **PluginDataSourceHandle** = `object`

Live figures a plugin offers to the blank widgets (`ctx.dataSources`), available from apiVersion 44.

## Methods

### changed()

> **changed**(`ownerUserId?`): `void`

The value moved: read it again now rather than at the next interval, for one
account or for all. Calls are grouped, at most one read every 2 seconds.

#### Parameters

##### ownerUserId?

`string`

#### Returns

`void`

***

### dispose()

> **dispose**(): `void`

Withdraws the source. Done by itself when the plugin unloads.

#### Returns

`void`
