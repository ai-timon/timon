
<!-- Generated file. Do not edit by hand. Run npm run gen:sdk. -->

# Type Alias: PluginMissionGroup

> **PluginMissionGroup** = `object`

What missions are for, as a plugin keeps it (`ctx.missionGroups`), available from apiVersion 45.

## Properties

### closedAt?

> `optional` **closedAt?**: `number` \| `null`

When it ended, in milliseconds. An ended group leaves the default list after a week.

***

### id

> **id**: `string`

Stable, 1 to 100 letters, digits, `.`, `_`, `-` or `:`. Timon shows it as `<plugin id>:<id>`.

***

### note?

> `optional` **note?**: `string` \| `null`

One line under the title, up to 500 characters: the next step, what it waits for.

***

### progress?

> `optional` **progress?**: \{ `done`: `number`; `percent?`: `number`; `total`: `number`; \} \| `null`

Steps done over steps in all, and the share of the work they stand for when the steps do not weigh the same.

***

### project?

> `optional` **project?**: `string` \| `null`

Slug of the project it belongs to, when it has one.

***

### rank?

> `optional` **rank?**: `number`

Lowest first among the groups of the plugin; the order of the answer otherwise.

***

### title

> **title**: `string`

One line, up to 200 characters.

***

### work

> **work**: readonly [`PluginMissionGroupWork`](PluginMissionGroupWork.md)[]
