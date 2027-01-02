
<!-- Generated file. Do not edit by hand. Run npm run gen:sdk. -->

# Type Alias: PluginMissionGroups

> **PluginMissionGroups** = `object`

What missions are for, as a plugin keeps it (`ctx.missionGroups`), available from apiVersion 45.

## Methods

### register()

> **register**(`source`): [`PluginMissionGroupHandle`](PluginMissionGroupHandle.md)

One source per plugin. Throws when it already has one.

#### Parameters

##### source

[`PluginMissionGroupSource`](PluginMissionGroupSource.md)

#### Returns

[`PluginMissionGroupHandle`](PluginMissionGroupHandle.md)
