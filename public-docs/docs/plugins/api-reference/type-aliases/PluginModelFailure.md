
<!-- Generated file. Do not edit by hand. Run npm run gen:sdk. -->

# Type Alias: PluginModelFailure

> **PluginModelFailure** = `Error` & `object`

What `ask` throws, besides a permission or an operator's refusal.

## Type Declaration

### code

> `readonly` **code**: [`PluginModelErrorCode`](PluginModelErrorCode.md)

### resetsAt

> `readonly` **resetsAt**: `number` \| `null`

With `backend_exhausted`: the first reopening a provider announced, epoch milliseconds.

### skipped

> `readonly` **skipped**: readonly [`PluginSkippedBackend`](PluginSkippedBackend.md)[]

The backends passed over before the call ended.
