
<!-- Generated file. Do not edit by hand. Run npm run gen:sdk. -->

# Type Alias: AcpPlanApproval

> **AcpPlanApproval** = `object`

A plan put to the person: a title, the plan itself (plain text or Markdown, line breaks kept) and its steps.
`choices`: the approaches the agent offers, each a way to approve the plan (1 to 3, distinct labels, none
equal to the reject choice). They replace the card's single approve choice; absent = that one.

## Properties

### choices?

> `readonly` `optional` **choices?**: readonly [`AcpCardOption`](AcpCardOption.md)[]

***

### plan

> `readonly` **plan**: `string`

***

### steps?

> `readonly` `optional` **steps?**: readonly `string`[]

***

### title

> `readonly` **title**: `string`
