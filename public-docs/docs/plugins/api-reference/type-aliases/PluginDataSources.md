
<!-- Generated file. Do not edit by hand. Run npm run gen:sdk. -->

# Type Alias: PluginDataSources

> **PluginDataSources** = `object`

Live figures a plugin offers to the blank widgets (`ctx.dataSources`), available from apiVersion 44.

## Methods

### register()

> **register**(`definition`): [`PluginDataSourceHandle`](PluginDataSourceHandle.md)

At most 16 per plugin. Throws on an invalid definition or an id already taken.

#### Parameters

##### definition

[`PluginDataSourceDefinition`](PluginDataSourceDefinition.md)

#### Returns

[`PluginDataSourceHandle`](PluginDataSourceHandle.md)
