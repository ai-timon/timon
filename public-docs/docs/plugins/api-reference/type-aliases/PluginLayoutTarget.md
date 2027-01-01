
<!-- Generated file. Do not edit by hand. Run npm run gen:sdk. -->

# Type Alias: PluginLayoutTarget

> **PluginLayoutTarget** = `object`

Where an arrangement applies: a view (`/` cockpit, `/chat`, `/agents`…) and a project slug (`null` = none).

A plugin names its view. Left out, `get` reads `/` and `propose` targets `/chat`: unlike an agent's
`widgets_*` and `islands_*` tools, these never follow the page the person is looking at.

## Properties

### project?

> `optional` **project?**: `string` \| `null`

***

### view?

> `optional` **view?**: `string`
