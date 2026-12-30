
<!-- Generated file. Do not edit by hand. Run npm run gen:sdk. -->

# Type Alias: PluginDataSourceRequest

> **PluginDataSourceRequest** = `object`

Live figures a plugin offers to the blank widgets (`ctx.dataSources`), available from apiVersion 44.

## Properties

### ownerUserId

> `readonly` **ownerUserId**: `string`

The account whose widget shows the figure: read what this person may see, and nothing else.

***

### signal

> `readonly` **signal**: `AbortSignal`

Aborted after 15 seconds, and when the plugin unloads.
