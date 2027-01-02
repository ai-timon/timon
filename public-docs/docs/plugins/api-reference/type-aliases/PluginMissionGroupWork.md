
<!-- Generated file. Do not edit by hand. Run npm run gen:sdk. -->

# Type Alias: PluginMissionGroupWork

> **PluginMissionGroupWork** = `object`

A piece of work a group names. Timon finds the missions behind it: a task
brings every task that followed it (review, merge…) and their missions, a
series all its tasks, a to-do idea the tasks that carry it out, a mission the
ones it started.

## Properties

### kind

> **kind**: `"mission"` \| `"task"` \| `"series"` \| `"todo"`

`series` is named by the id of the mission that opened it.

***

### ref

> **ref**: `string`

The id. Work that is gone, or that the account may not see, brings nothing.
