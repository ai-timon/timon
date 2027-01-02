
<!-- Generated file. Do not edit by hand. Run npm run gen:sdk. -->

# Type Alias: PluginMissionGroupHandle

> **PluginMissionGroupHandle** = `object`

What missions are for, as a plugin keeps it (`ctx.missionGroups`), available from apiVersion 45.

## Methods

### changed()

> **changed**(`ownerUserId?`): `void`

The groups of one account, or of all, moved: the screens that show them read them again.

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
