# Chantiers

Official, removable package, on by default. It follows work across projects at
two levels: a **job** is one request and everything it started, a
**workstream** (*chantier*) is a goal with milestones. Its id is `jobs`: its
routes, its data and the place of its card depend on it, so it never changes.

The public SDK (API 45) supplies the work and the caller's scope. Nothing here
needs a change in the daemon or the app. The package starts no missions.
Removing it unloads its router and withdraws its MCP servers.

## Jobs

Attach **timon_jobs** to an orchestrator to give it the read-only `job_status`
tool. Reading jobs needs no background worker, cache, database or extra
grouping key.

- `src/work.ts` follows visible parents, children, series, task chains and
  runners. Each lineage list has its own cursor. References are
  `mission:<id>` or `task:<id>`, including for the root of a job.
- `src/jobs.ts` combines this work with pending questions and approvals.
  A decision takes precedence over a blocker, then active work, a stop
  without a conclusion and completion. Only tasks count toward progress.
  An explicit outcome takes precedence over process status. An idle
  delegation with no outstanding work or explicit outcome counts as a
  plain report unless it failed. A pilot exiting after its work finished
  leaves the result intact, even across a daemon restart.
- `src/index.ts` serves authenticated `GET /jobs`, `GET /jobs/:id` and
  `POST /mcp` under `/api/plugins/jobs`. The plugin declares its own
  server through `mcp-servers:write`. It never attaches it to an agent.
  Neither route nor tool accepts an account id.

The overview takes up to 20 distinct jobs from open questions and approvals,
in-progress tasks, blocked tasks, pending tasks, 50 recent missions and
completed tasks, in that order. Each task status contributes up to 25
candidates. For blocked and completed tasks, it sorts each SDK list by
last status change (creation time if unavailable) before taking 25. The SDK
caps each list at 1,000 in priority order, oldest first within a priority.
Looking up an ID follows every visible lineage page.

## Workstreams

A workstream is a goal with milestones, to which work is linked. Attach
**timon_workstreams** to the agent that keeps them up to date. The routes, for
the screen, are listed in `src/workstreams/routes.ts`.

| Part | Files |
| --- | --- |
| Contract | `src/workstreams/types.ts`, `src/workstreams/schemas.ts`, `lib/migrations/`, `package.json`, `src/index.ts` |
| Data and routes | `src/workstreams/service.ts`, `src/workstreams/linked.ts`, `src/workstreams/progress.ts`, `src/workstreams/routes.ts` |
| Tools | `src/workstreams/tools.ts` |
| Card | `src/client.tsx`, `src/workstreams/widget.tsx`, `src/workstreams/widget-parts.tsx`, `src/workstreams/widget-detail.tsx`, `src/workstreams/widget-model.ts`, `src/strings.ts`, `locales/` |

- Only a person's decision is stored. Blocked, running, last movement and
  progress are computed from the linked work.
- `job_status` climbs to whoever asked and shows a whole conversation. A link
  only goes down: a task with its chain, a mission with what it started, a
  series with its tasks. States follow the same rules in both.
- `src/workstreams/groups.ts` gives the workstreams to `ctx.missionGroups`:
  Timon finds the missions behind the links, also through their tasks, and its
  Missions list shows them under their workstream. The plugin never computes
  which mission belongs where.
- `activity.runningWork` names what `activity.running` counts. `live` is true
  only while a turn is open and no question holds it: a task stays in progress
  while its mission rests. The card animates `live` work and nothing else.
- Unlinked work is counted by job: a conversation with one linked part is not
  listed, even if it also started work that no workstream has.
- An agent proposes a delivery, a person confirms it on screen.
- An agent closes a workstream itself with `workstream_close`, when the person
  asked for it (their words go in `request`) or every milestone is validated
  with its proof. The row keeps the agent, the mission and the quote
  (`closedBy`), and `state: active` in `workstream_save` reopens it. A delivery
  a person confirmed stays theirs.
- The plugin cannot check that the person did ask: the trace and the reopening
  are the safeguard. The mission id comes from `req.auth`, set by the daemon,
  because `ctx.caller()` names no id; without it the tool refuses.
- Any number of workstreams can be active at once.
- The tools have their own server, **timon_workstreams**, so that an agent
  given the read-only `timon_jobs` gains no tool that writes.
- When an agent must link work and update a workstream is written twice, in the
  server's instructions (`WORKSTREAM_INSTRUCTIONS`) and in the descriptions of
  `workstream_link` and `workstream_save`, because a CLI may show only one of
  them. Change both together. Nothing of it is in the daemon's preamble: it
  reaches the agents the server is attached to, and goes with the plugin.
- Migrations are written by hand in `lib/migrations/`, because a release
  copies `lib/` and no other folder of the package.

See [Following workstreams and jobs](../../public-docs/docs/usage/jobs.md) for
examples, and [A pilot agent that stays free](../../public-docs/docs/usage/pilot-agent.md)
for the agent that leads them. The package generator bundles Zod Mini from the
daemon's installed dependencies.

From the repository root, regenerate or check the committed `lib/index.js` and
`lib/client.js` with `node scripts/build-package.mjs plugins/jobs` or the same
command with `--check`. Run `npm run typecheck` here, after
`node scripts/build-locales.mjs` in `app/` on a fresh checkout. The integration
tests in `orchestrator/src/plugins/jobs.test.ts` and `workstreams.test.ts` load
the distributed file.
