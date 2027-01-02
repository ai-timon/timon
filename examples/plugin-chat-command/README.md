# Until (template)

A starting point for a plugin that answers a command in the chat and has a model
judge the work: `/until all the tests pass` sends the agent to work, then back to
work after each turn until another model finds the condition met. It shows the
contract added in API 45. Read `lib/index.js` (about 100 lines), copy the folder,
change the manifest `id` and the name of the command. There is no build.

1. Install it: `timon plugin add ./examples/plugin-chat-command` from the
   repository root, in developer mode.
2. Allow the plugin to start missions, on its page or with the notification its
   first question raises: asking a model spends the same subscriptions.
3. In a conversation, type `/until` followed by a condition the agent can prove.
   `/until` alone says where it stands, `/until stop` ends it.

- **Only a person runs the command.** The same text written by an agent, a page
  or a channel reaches the agent as text.
- **The judge has no tool.** `ctx.models.ask` sends it the condition and the
  agent's last answer, and nothing else. That answer may try to steer it, so the
  instructions say it is data.
- **An empty quota does not stop the work.** The question goes to the next
  backend by itself. `turn_complete` carries `quota` when a turn ended for lack
  of it: with `continues`, Timon is already moving the conversation. And
  `missions.send` with `fallback: 'exhausted'` goes on with the next backend.
  The plugin stops only when none is left, and says when the first one reopens.
- **It is bounded.** Five rounds here. A plugin that sends an agent back to work
  spends a subscription while nobody looks: always give it an end.
- **Its memory is a `Map`.** A restart of Timon forgets the conditions. A real
  plugin keeps them in `ctx.storage`.

`chat-command.test.mjs` runs the whole plugin against a made-up Timon, without a
model.
