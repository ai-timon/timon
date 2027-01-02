
<!-- Generated file. Do not edit by hand. Run npm run gen:sdk. -->

# Type Alias: PluginMissionGroupRequest

> **PluginMissionGroupRequest** = `object`

What missions are for, as a plugin keeps it (`ctx.missionGroups`), available from apiVersion 45.

## Properties

### ownerUserId

> `readonly` **ownerUserId**: `string`

The account whose missions are shown: answer with this person's groups, and nothing else.

***

### signal

> `readonly` **signal**: `AbortSignal`

Aborted after 3 seconds, and when the plugin unloads.
