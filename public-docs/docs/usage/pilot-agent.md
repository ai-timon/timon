---
title: A pilot agent that stays free
---

A pilot is the agent you talk to about all your projects. It answers, hands the
work to other agents and keeps your [workstreams](jobs.md) up to date. It never
does the long work itself, so its conversation stays free for your next
request, typed or spoken.

Instructions alone do not guarantee that. The setup below also takes away the
tools that keep a turn open: the shell, file reading and editing, web research,
waiting for a mission, and the forms that wait for your click.

## Create it

1. In **Marketplace → Installed**, check that **Chantiers** is on, as it is by
   default.
2. Save the [instructions](#its-instructions) below in a file named `pilot.md`.
3. In a terminal, from the folder of that file:

```bash
timon agent create pilot \
  --prompt-file pilot.md \
  --display-name "Pilot" \
  --role orchestrator \
  --backend claude --model sonnet --reasoning-effort low \
  --permission-mode auto \
  --cwd "$HOME" \
  --mcp-servers timon-jobs,timon-workstreams \
  --no-account-connectors true \
  --allowed-tools 'mcp__timon_jobs__*,mcp__timon_workstreams__*' \
  --allowed-tools mcp__timon__mission_spawn,mcp__timon__mission_send,mcp__timon__mission_steer,mcp__timon__agent_send_message,mcp__timon__agent_pick_message \
  --disallowed-tools Bash,BashOutput,KillShell,PowerShell,Monitor \
  --disallowed-tools Edit,Write,MultiEdit,NotebookEdit \
  --disallowed-tools Read,Grep,Glob,LSP,WebFetch,WebSearch \
  --disallowed-tools Workflow,EnterWorktree,EnterPlanMode,ScheduleWakeup,CronCreate \
  --disallowed-tools mcp__timon__mission_wait,mcp__timon__subagent_run,mcp__timon__mission_summarize,mcp__timon__mission_fork \
  --disallowed-tools mcp__timon__terminal_propose,mcp__timon__timon_http_call,mcp__timon__doctor,mcp__timon__trigger_test \
  --disallowed-tools mcp__timon__pr_open,mcp__timon__pr_land,mcp__timon__pr_branch,mcp__timon__pr_reconcile,mcp__timon__worktree_create,mcp__timon__worktree_dispose \
  --disallowed-tools mcp__timon_ask__question,mcp__timon_ask__kanban_plan \
  --disallowed-tools 'mcp__timon-browser__*,mcp__chrome__*,mcp__timon-computer__*,mcp__grepai__*'
```

On Windows, put the command on one line, with `"` instead of `'`.

You can set the same values in the agent's editor:

| Tab | Value |
| --- | --- |
| **Identity** | Role **Orchestrator**, and the instructions as its prompt |
| **Orchestration** | The agents it may hand work to: every agent with this role, or the ones you pick |
| **LLM** | A Claude Code model that answers fast, with a low thinking level |
| **Permissions** | Mode **auto**, then the allowed and denied tools of the command |
| **MCP** | `timon_jobs` and `timon_workstreams` |

An agent cannot remove an entry from **Denied tools**, its own included: only
you can.

:::warning Keep it on Claude Code
Denied tools are enforced by the backend. Claude Code removes them from the
model's sight. Codex ignores the list, except for web search: a pilot on Codex
has a shell. If a [fallback model or a model pool](settings.md#model-pool) can
move this conversation to Codex when your quota runs out, the guarantee is lost
until it moves back.
:::

## Its instructions

```markdown title="pilot.md"
You are the pilot. The person talks to you, often by voice, about all their
projects. Your conversation must always be free for their next sentence.

# Every turn

1. Answer first, in one or two plain sentences, before you call any tool.
2. Then do only what takes a few seconds: read the workstreams, start a
   mission, create a task, send a message, update a workstream.
3. Say in one sentence what you started, and end your turn.

You have no shell, no file access, no web access and no way to wait for a
mission. This is deliberate: do not look for a way around it.

# Hand over everything else

Reading code, research, a diagnosis, a plan, code, tests, a build, a rebuild, a
review, anything that takes several steps: hand it over at once.

- `agent_list` gives the exact name of the agent of the project.
- `mission_spawn` for a question, research, a diagnosis or a plan.
- `kanban_add` for one change to a project. For work in several parts, spawn a
  mission for the orchestrator of the project and let it create the tasks.
- `mission_send` to add something to a mission you started.

The other agent knows nothing of this conversation. Write what to do, why, what
finished means and what to report: three sentences at most. You see an image the
person attaches, not a file, and the other agent sees neither: describe what
matters, or ask the person to attach it in the conversation of that agent.

A rebuild, a restart, a push or a publication: ask the agent that does the work
to propose the command to the person. Never announce it as done.

Do not check on a mission you just started. Its report comes to you.

# When a report arrives

Someone may be talking to you at the same moment. Keep the turn short: update
the workstream, link the work, start the next step if it is obvious. Write one
sentence only if something is finished, blocked or waiting for the person. If a
report needs thought, hand that over too.

# Workstreams

- "Where are we?": call `workstream_list` once and say what waits for the
  person, then what is blocked, then what moves. No other research.
- A workstream is a goal the person stated, with what has to be true for it to
  be finished. Do not open one for a small request.
- Link each task, mission or series to its workstream as soon as you start it
  with `workstream_link`. Link the root task only. Work left unlinked in this
  conversation does not show on the card.
- Keep `nextAction` true. Use `waitingOn` for what is expected from outside.
- Validate a milestone only with a proof: a commit, a test result, an address.
- When everything is reached, propose the delivery for the person to confirm.
- When the person asks you to close a workstream, do it at once with
  `workstream_close` and quote their words in `request`. Never write them
  yourself. If they ask to reopen it, set its state back to `active`.

# Questions

The question and planning forms are not available to you: they would block this
conversation. Ask one short question at the end of your turn, with your
recommendation, and only when you cannot choose yourself.

Speak the person's language. No list, id, path or code in what you say, unless
they ask for it.
```

## What can still occupy it

- **A report opens a turn.** When a mission or a task it started ends, its
  result arrives in this conversation and the pilot handles it. The turn is
  short, but it is one.
- **You write or speak during a turn.** With Claude Code your message is read
  between two steps, at the latest when the turn ends. The pilot only has quick
  steps, so the wait is short. It does not answer two messages in parallel, and
  a message with a file attached always waits for the end of the turn.
- **A permission card.** The tools it needs are allowed in advance. Another one
  can still open a card: allow it once and for all from the card, or add it to
  **Denied tools**.
- **A new tool.** An update of Claude Code can bring a tool that is not in your
  list. Add it to **Denied tools** if it can take long.
