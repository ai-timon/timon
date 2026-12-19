
<!-- Generated file. Do not edit by hand. Run npm run gen:sdk. -->

# Type Alias: AcpPermissionHook

> **AcpPermissionHook** = (`request`, `cards`) => `Promise`\<[`AcpPermissionAnswer`](AcpPermissionAnswer.md) \| `null`\>

Answers a permission request the provider recognises as its agent's own, before the daemon's
Allow/Deny card (a plan review, say). `null`: not one of its own, and the daemon answers it as usual.
An `optionId` the agent did not offer is answered `cancelled`; a throw, as if `null` came back. Same
cards, same wait and ceiling as an extension request.

## Parameters

### request

[`AcpPermissionAsk`](AcpPermissionAsk.md)

### cards

[`AcpExtensionCards`](AcpExtensionCards.md)

## Returns

`Promise`\<[`AcpPermissionAnswer`](AcpPermissionAnswer.md) \| `null`\>
