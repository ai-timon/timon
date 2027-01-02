# Goal

Official Timon package: `/goal <goal>` in a conversation sends the agent back to
work after each turn, until another model finds in the turn the proof that the
goal is met.

| Typed | Effect |
| --- | --- |
| `/goal <goal>` | starts; typed twice to replace a goal that is not over |
| `/goal` | where it stands |
| `/goal pause`, `resume`, `clear` | as named; `clear` forgets the goal |

Only the person the conversation belongs to can use it, and not in a conversation
that runs a board task or a workflow.

## How it works

- `src/engine.ts`: the loop. Its header says why it always ends.
- `src/judge.ts`: the question to the other model. `met` is accepted only with a
  quote that `src/turn.ts` finds, word for word, in what a tool printed in that
  turn.
- `src/turn.ts`: what the judge reads. The end of a long output is kept: the result
  of a test run is there.
- `src/store.ts`, `lib/migrations/`: what survives a restart. The migrations are
  written by hand, unlike the rest of `lib/`.
- `src/command.ts`, `src/routes.ts`: the person's gestures, in the chat and under
  `/api/plugins/goal`.

| What stops it | State, reason |
| --- | --- |
| The proof is there | `met`, `evidence` |
| The judge finds the goal out of reach | `impossible`, `impossible` |
| `maxHours` of work, pauses left out (4 by default, 24 at most). The turn under way is cut | `limit`, `duration` |
| `maxTurns`, when it is not 0 | `limit`, `turns` |
| `stallTurns` turns in a row without progress: the judge sees none, and the repository did not move or came back to a known state | `stalled`, `no_progress` |
| Every provider of the fallback chain is out of quota, or 10 turns in a row were cut short by one | `paused`, `quota` |
| A turn fails, the judge does not answer, the agent does not start | `paused`, `turn_failed`, `judge_failed`, `send_failed` |
| The person pauses it or stops the conversation | `paused`, `person`, `stopped` |
| Timon restarts | `paused`, `restarted` |

A quota does not stop it: the conversation goes on with the next provider of its
fallback chain. Past `switchPercent` of a quota, it moves before the turn rather
than in the middle of one, once per provider until that quota reopens. When that
early move fails, the goal goes on where it was.

While the goal waits for work the agent handed over, Timon may release the idle
process: `mission_complete` then carries `idle`, and the goal stays active. Any
other end of the process pauses it.

A resume never takes the count of turns back. It moves a limit that was reached by
one more of the same.

## The screen

- `src/client.tsx` fills two slots: `chat.composer.action` with the pill, and
  `settings.section` with the pane, loaded when it opens.
- `src/pill.tsx`: the pill and its detail. Nothing shows in a conversation without
  a goal; in a narrow conversation, only the icon is left.
- `src/goals.ts`: `GET /api/plugins/goal/goals/:missionId` answers `{ goal }`
  (`GoalView` in `src/engine.ts`), and the realtime topic `changed` carries
  `{ missionId }`. `src/routes.ts` lists the gestures.
- `src/settings.tsx`: the settings of `package.json`, under Settings → Plugins → Goal.

`locales/` serves both halves. The answer of a command follows the language of the
person's screen (`src/words.ts`). The line of the `/` menu is the app's, in
`pluginsPage.packages.goal.commands` of `app/src/locales/<tag>/plugins.json`.

The message that sends the agent back to work has two parts: what is missing, which
the conversation shows, and the rules of the loop, folded above it
(`src/messages.ts`). The rules are in English; what the conversation shows is never
Timon's own words. When the judge says `met` without a proof, the check carries
`unproven` and no words: the conversation shows the goal again, and the detail and
`/goal` say it from `locales/`.

The package is listed with `"spawnLimit": null` in `orchestrator/builtin-plugins.json`:
the limit of five missions an hour that bounds a plugin nobody watches would stop a
goal at its sixth turn. `pluginPolicy.spawn.byPlugin.goal` in `timon.config.json`
still bounds it.

It is built on the system API (`ctx.timon`), which only packages signed by Timon
receive. `examples/plugin-chat-command` shows the same loop, reduced, on the public
contract.

`npm run build` writes `lib/`, which is committed. `npm run typecheck` checks the
sources of both halves. The tests are `orchestrator/src/plugins/goal.test.ts`,
`goal-engine.test.ts` and `app/src/lib/goal-client.test.ts`.
