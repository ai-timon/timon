
<!-- Generated file. Do not edit by hand. Run npm run gen:sdk. -->

# Type Alias: PluginQuestionAnswer

> **PluginQuestionAnswer** = `Readonly`\<\{ `answers`: `Readonly`\<`Record`\<`string`, [`PluginQuestionAnswerValue`](PluginQuestionAnswerValue.md)\>\>; `note?`: `string`; `relayedVia?`: `string`; \}\> \| `Readonly`\<\{ `plan`: `SeriesPlanAnswer`; `relayedVia?`: `string`; \}\> \| `Readonly`\<\{ `cancel`: `true`; `relayedVia?`: `string`; \}\>

What a plugin answers. `answers` is keyed by the text of each question.
`relayedVia`, when set, is the short label of the channel that carried the
person's decision. It is journaled next to who answered; it never reaches the agent.
