
<!-- Generated file. Do not edit by hand. Run npm run gen:sdk. -->

# Type Alias: PluginMissionGroupSource

> **PluginMissionGroupSource** = `object`

What missions are for, as a plugin keeps it (`ctx.missionGroups`), available from apiVersion 45.

## Methods

### assign()?

> `optional` **assign**(`request`): `void` \| `Promise`\<`void`\>

A person puts a mission in one of the groups from the list of missions, or
takes it out. Without it, the list offers neither. Called outside any
request, like `read`; a throw tells the person it failed.

#### Parameters

##### request

[`PluginMissionGroupAssignment`](PluginMissionGroupAssignment.md)

#### Returns

`void` \| `Promise`\<`void`\>

***

### read()

> **read**(`request`): readonly [`PluginMissionGroup`](PluginMissionGroup.md)[] \| `Promise`\<readonly [`PluginMissionGroup`](PluginMissionGroup.md)[]\>

Every group of the account, ended ones included: a mission keeps its group
once the work is over. At most 1000 groups and 10000 pieces of work.

Called each time the groups are shown, outside any request (`ctx.user()` is
undefined): answer from what the plugin already holds. A throw, or an invalid
answer, leaves the missions without the plugin's groups, which Timon reports
as not answering; the message goes to the daemon's log only.

#### Parameters

##### request

[`PluginMissionGroupRequest`](PluginMissionGroupRequest.md)

#### Returns

readonly [`PluginMissionGroup`](PluginMissionGroup.md)[] \| `Promise`\<readonly [`PluginMissionGroup`](PluginMissionGroup.md)[]\>
