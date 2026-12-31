
<!-- Generated file. Do not edit by hand. Run npm run gen:sdk. -->

# Type Alias: PluginWidgetPlacement

> **PluginWidgetPlacement** = `object`

The screen and the conversation, API 10 — host half. `ctx.layout`
(`layout:read`, `layout:propose`, `layout:presets`) reads the arrangement of
the account of the request and asks its owner to change it; `ctx.ui.navigate`
(`layout:propose`) asks them to go to a page; `ctx.onboarding.profile()`
(`onboarding:read`) reads the profile they picked. Every change is a card in
one of that account's own missions that only they can apply, shown as coming
from `plugin:<id>`; the answer is read back with `layout.proposals`. `ctx.chat`
(`chat:media`, `chat:command`) shows a media and proposes a command the owner
may paste into their terminal. A job has no account: every call throws
`no_owner`. Errors are `PluginLayoutError`, with a `PluginLayoutErrorCode`.

## Properties

### column\_widgets?

> `optional` **column\_widgets?**: `Record`\<`string`, \{ `active?`: `string`; `tabs`: `object`[]; \}\>

Column widget id to ordered tabs. A tab's zone is `columns.<widget-key>.<tab-id>`.

***

### columns?

> `optional` **columns?**: `Record`\<`string`, `unknown`\>

Legacy chat rails, for existing clients. Refused once the page is tiled.

***

### remove?

> `optional` **remove?**: `string`[]

***

### stacks?

> `optional` **stacks?**: `object`[]

Each stack's ordered widgets must be listed in one vertical zone.

#### active?

> `optional` **active?**: `string`

#### widgets

> **widgets**: `string`[]

***

### zones?

> `optional` **zones?**: `Record`\<`string`, `string`[]\>

Complete order per listed zone. A named island zone uses `island.named-<key>`.
