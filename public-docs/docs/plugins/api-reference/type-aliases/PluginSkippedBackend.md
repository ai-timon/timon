
<!-- Generated file. Do not edit by hand. Run npm run gen:sdk. -->

# Type Alias: PluginSkippedBackend

> **PluginSkippedBackend** = `object`

A backend a question or a message could not use.

## Properties

### backend

> **backend**: `string`

***

### model

> **model**: `string` \| `null`

***

### reason

> **reason**: `"quota"` \| `"unavailable"`

`unavailable`: signed out, not usable by this account, or set aside after repeated failures.

***

### resetsAt

> **resetsAt**: `number` \| `null`

When its quota reopens, epoch milliseconds, when the provider said so.
