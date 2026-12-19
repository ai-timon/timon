
<!-- Generated file. Do not edit by hand. Run npm run gen:sdk. -->

# Type Alias: AcpPermissionAnswer

> **AcpPermissionAnswer** = \{ `optionId`: `string`; `outcome`: `"selected"`; `tellAfterTurn?`: `string`; \} \| \{ `outcome`: `"cancelled"`; \}

The hook's reply to the agent: one of the options it offered, or `cancelled`. `tellAfterTurn`: a message
the reply has no room for (a remark typed on the card), handed to the agent as its next prompt once its
turn has ended (`SessionHost.tellAfterTurn`); dropped on a host with no conversation to continue.
