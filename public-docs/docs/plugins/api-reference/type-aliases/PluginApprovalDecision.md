
<!-- Generated file. Do not edit by hand. Run npm run gen:sdk. -->

# Type Alias: PluginApprovalDecision

> **PluginApprovalDecision** = `Readonly`\<\{ `behavior`: `"allow"` \| `"deny"`; `message?`: `string`; `relayedVia?`: `string`; \}\>

Allow or deny, as a click would. `message` is the reason the agent reads on
a deny; absent, Timon uses the same text as the Deny button. `relayedVia`
names the channel that carried the person's decision.
