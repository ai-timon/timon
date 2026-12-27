# Jobs

Official, removable package. Enable **Jobs** and attach **timon_jobs**
to an orchestrator to give it the read-only `job_status` tool. The package
starts no missions. It is off by default.

The public SDK (API 40) supplies the work and the caller's scope. Reading
jobs needs no system API, background worker, cache, database or extra
grouping key. Removing the package unloads its router and withdraws its MCP
servers.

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
candidates. For blocked and completed tasks, Jobs sorts each SDK list by
last status change (creation time if unavailable) before taking 25. The SDK
caps each list at 1,000 in priority order, oldest first within a priority.
Looking up an ID follows every visible lineage page.

## Workstreams

A workstream is a goal with milestones, to which work is linked. In progress:
the contract is in place, the data, the tools and the card are stubs.

| Part | Files |
| --- | --- |
| Contract | `src/workstreams/types.ts`, `src/workstreams/schemas.ts`, `lib/migrations/`, `package.json`, `src/index.ts` |
| Data and routes | `src/workstreams/service.ts`, `src/workstreams/linked.ts`, `src/workstreams/progress.ts`, `src/workstreams/routes.ts` |
| Tools | `src/workstreams/tools.ts` |
| Card | `src/client.tsx`, `src/workstreams/widget.tsx`, `src/strings.ts`, `locales/` |

- Only a person's decision is stored. Blocked, running, last movement and
  progress are computed from the linked work.
- `job_status` climbs to whoever asked and shows a whole conversation. A link
  only goes down: a task with its chain, a mission with what it started, a
  series with its tasks. States follow the same rules in both.
- Unlinked work is counted by job: a conversation with one linked part is not
  listed, even if it also started work that no workstream has.
- An agent proposes a delivery, a person confirms it.
- Going over `activeLimit` active workstreams (5) warns, it never refuses.
- The tools have their own server, **timon_workstreams**, so that an agent
  given the read-only `timon_jobs` gains no tool that writes.
- Migrations are written by hand in `lib/migrations/`, because a release
  copies `lib/` and no other folder of the package.

See [Following jobs](../../public-docs/docs/usage/jobs.md) for examples.
The package generator bundles Zod Mini from the daemon's installed dependencies.

From the repository root, regenerate or check the committed host file with
`node scripts/build-package.mjs plugins/jobs` or the same command with
`--check`. Run `npm run typecheck` here. The integration tests in
`orchestrator/src/plugins/jobs.test.ts` load the distributed file.
