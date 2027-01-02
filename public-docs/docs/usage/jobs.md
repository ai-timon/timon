---
title: Following workstreams and jobs
---

The **Chantiers** plugin follows your work across projects, at two levels:

- a **workstream** (*chantier* in French) is a goal you set, with milestones
  and the work that serves it;
- a **job** is one request and everything it started. For example, if an agent
  changes a website and asks another agent to update its documentation, you can
  check both pieces of work together. A request handled entirely by small
  delegated missions also counts as a job.

The plugin is on by default. You can turn it off in **Marketplace →
Installed**; it then stays off when Timon is updated. No agent gets its tools
until you attach them, as described below.

## The workstreams card

On a cockpit you have not arranged yet, the **Workstreams** card is in the
middle, above the recent missions. Otherwise, open the widget window of the
cockpit and add it. The card reads from top to bottom:

| Section | What it lists |
| --- | --- |
| **Your turn** | Deliveries to confirm, questions, decisions and approvals waiting for you. With none, the card says **No decision to make**. Four show first; the button below them shows the others. |
| **In progress** | One row for each active workstream: a ring with its progress, its title, its project and its validated milestones (1/6 milestones). Three dots move while one of its missions runs, as in the **Tasks** card. |
| **Up next** | Workstreams not started yet. |
| **Blocked outside workstreams** | Recent work that is blocked and that no workstream has. |
| **In progress outside workstreams** | Recent work under way or queued that no workstream has. |
| **Finished this week** | Workstreams delivered in the last 7 days. The latest four show first; the button below them shows the others. |

The last four are folded in one row, each with its count: select one to open
its list.

Select a workstream anywhere on its row to unfold it. From top to bottom, you
find:

1. what blocks it, what it waits for or the next step;
2. its active missions: select one to open its chat. A still grey dot instead
   of the moving ones means that the mission rests between two turns or waits
   for an answer;
3. what finished means;
4. its milestones: point at the mark of a validated one to read its proof;
5. the linked work;
6. the delivery to confirm, if there is one, and the conversation of its agent.

Select an item of **Your turn** to open the conversation where the answer is
expected. The menu at the top keeps one project. Nothing moves if your system
asks for reduced motion.

Progress counts the milestones that were validated, by weight. A milestone
whose linked work is over has a dot in its mark, but it only counts once it is
validated with a proof. Work linked to a workstream without a milestone does
not change its progress.

An agent proposes a delivery and you confirm it, or answer **Not yet**. You can
also just ask your agent to close a workstream: see
[Close a workstream from a conversation](#close-a-workstream-from-a-conversation).
A delivery you confirmed yourself can only be changed by you.

The two **outside workstreams** lists count whole conversations. If one
conversation started several pieces of work and one of them is linked, the
others do not show there: have your agent link each piece as it starts it.

Linked work also tells Timon which missions serve each workstream, without
linking them one by one: see [Missions by goal](missions.md#missions-by-goal).
The missions list shows them under their workstream, and its **…** menu puts a
conversation in one by hand: see [The missions list](missions.md#the-missions-list).

## Let an agent keep them up to date

Attach the **timon_workstreams** MCP server to the agent that leads your
projects. It gives five tools:

- `workstream_list` reads every workstream in one call, and the recent work
  that has none;
- `workstream_get` reads one of them in detail;
- `workstream_save` creates or changes one, validates a milestone with its
  proof, or proposes a delivery;
- `workstream_close` marks one as delivered;
- `workstream_link` links a task, a mission, a series, a TO DO idea or a pull
  request, or unlinks it.

Then ask for what you want: “Open a workstream for the new checkout, finished
when a customer has paid with it”, “Where are we?”. You can keep
as many workstreams active as you want, in as many projects as you want.

The tools also tell the agent when to use them, so you do not have to write it
in its instructions. It is asked to:

- link a task or a mission to its workstream as soon as it starts it;
- update the next step, and what the workstream waits for, each time linked
  work reports back;
- validate the milestones actually reached, each with its proof. A finished
  task is not enough by itself.

This is guidance, not an automatic update: if a workstream looks out of date,
ask the agent to bring it up to date.

### Close a workstream from a conversation

Tell the agent to close it: “Close the checkout workstream, we are done”. It
closes it at once, with nothing for you to confirm. An agent may also close a
workstream on its own once every milestone is validated with its proof.

Timon keeps the name of the agent, the conversation it closed it from and, when
you asked, your words as the agent quoted them. The agent's tools and
`GET /api/plugins/jobs/workstreams/<id>` show them as `closedBy`; the card does
not show them yet. Timon cannot check that the quote is yours: open the
conversation if a closure surprises you.

To undo it, ask the agent to reopen the workstream.

To talk to one agent about everything without ever waiting for it, see
[A pilot agent that stays free](pilot-agent.md).

## Ask about a job

Attach the plugin's **timon_jobs** MCP server to your orchestrator. It provides
one read-only tool, `job_status`. Checking progress reads existing work without
waking the other agents.

- Ask “What needs my attention?” to check the overview. The tool takes no
  arguments for this view.
- Ask about a particular request by giving a mission or task ID. For example,
  the tool accepts `{"id":"task:abc123"}`. Any visible part of the request
  can lead back to the job.

The overview shows up to 20 jobs. It checks open questions and approvals
first, then tasks in progress, blocked tasks, queued tasks, the 50 most
recent missions and completed tasks. It considers up to 25 tasks per status.
For blocked and completed tasks, the most recent status changes come first.
On large boards, the plugin can only sort the first 1,000 tasks per status in
priority order, oldest first within each priority. Use an ID if a job is
missing from the overview.

## Read the result

Each job gives its title, projects, series, progress, last outcome, blockers
and actions waiting for you. The counts include each visible Kanban task
once, including reviews and merges. A job with no tasks has zero for both
counts. Use its state to see how it ended.

| State | Meaning |
| --- | --- |
| `waiting` | Someone needs to answer a question, choose a plan, make a decision, complete a step or approve work. |
| `blocked` | An agent or task reported a blocker. |
| `working` | Work is queued, active or waiting for another result. |
| `no_conclusion` | Timon recorded a stop without a conclusion, a delegated mission failed without a result, or nothing is active and no result is available. |
| `done` | The work finished. A plain report from a delegated mission counts, even when there are no tasks. |

The first matching state wins. Check `actions` and `blockers` for the items
involved. Completed work stays complete when the orchestrator stops or
Timon restarts. The plugin treats an idle delegation with no pending work, failure
or explicit outcome as a plain report. It cannot distinguish a manual stop
from automatic cleanup in that case.

The tool leaves out conversation text and private mission reports.
For an open mission, the start time is the only timestamp available to order
its outcome, so the latest outcome can be approximate.

## Read from an integration

Use a signed-in account with access to the plugin, missions and Kanban. Your
projects and account permissions determine which parts count. A job or a
workstream outside your access returns the same response as an unknown one.

- `GET /api/plugins/jobs/jobs` returns the overview in `jobs`.
- `GET /api/plugins/jobs/jobs/mission:abc123` returns one summary and its
  `parts`. You can also use a `task:` reference.
- `GET /api/plugins/jobs/workstreams` returns the workstreams, the number of
  active ones and the recent work without one. Add `?project=` or `?states=` to
  narrow it.
- `GET /api/plugins/jobs/workstreams/<id>` returns one workstream with its
  milestones and its linked work.
- The MCP servers use `POST /api/plugins/jobs/mcp` for jobs and
  `POST /api/plugins/jobs/mcp/workstreams` for workstreams, through Timon's
  relay.

Disabling the plugin removes the card, the tools and the routes. Your missions
and tasks stay where they are, and your workstreams are kept: you find them
again when you enable it.
