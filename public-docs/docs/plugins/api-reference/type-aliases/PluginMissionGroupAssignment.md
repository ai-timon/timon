
<!-- Generated file. Do not edit by hand. Run npm run gen:sdk. -->

# Type Alias: PluginMissionGroupAssignment

> **PluginMissionGroupAssignment** = `object`

What missions are for, as a plugin keeps it (`ctx.missionGroups`), available from apiVersion 45.

## Properties

### groupId

> `readonly` **groupId**: `string`

The id of the group, as `read` gave it.

***

### missionId

> `readonly` **missionId**: `string`

A mission this account may see: Timon checked it.

***

### ownerUserId

> `readonly` **ownerUserId**: `string`

The account that asks, and whose group it is.

***

### remove

> `readonly` **remove**: `boolean`

Takes the mission out of the group, when the group names it itself.

***

### signal

> `readonly` **signal**: `AbortSignal`
