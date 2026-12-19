---
title: Kimi Code
sidebar_position: 13.25
---

Timon can run agents on **Kimi Code**, Moonshot's coding agent. It drives the `kimi` command over the Agent Client Protocol with the Kimi account Kimi Code is signed in to; Kimi Code keeps its own sign-in, and Timon never sees or stores it.

Kimi Code is not the **Kimi** backend. Kimi runs Claude Code on Moonshot's API with a `KIMI_API_KEY` from the Secrets page ([Add a provider](add-a-provider.md#ollama-cloud-kimi-and-glm-are-built-in)); Kimi Code runs Moonshot's own agent with your Kimi account. Both can be used side by side.

## Set it up

1. Install Kimi Code with its installer (`curl -fsSL https://code.kimi.ai/kimi-code/install.sh | bash`, or on Windows `irm https://code.kimi.ai/kimi-code/install.ps1 | iex` in PowerShell). Timon drives version **0.27.0 or later**; take the latest one (2.x). The installer is the recommended way: it needs no Node.js. Kimi Code is also on npm, with the Node.js version its package asks for (24.15 or later for 2.10.0):

   ```bash
   npm install -g @moonshot-ai/kimi-code
   ```

   An older Kimi Code updates itself with `kimi upgrade`.

   The **Install** button of the Kimi Code card, in the onboarding and in **Settings › AI models › Providers**, runs the installer for you. The older Python `kimi-cli` also installs a `kimi` command: Timon does not drive it. If you still have it, `kimi migrate` moves its settings to Kimi Code.

2. Sign in. Either add a Kimi account from Timon, with no terminal ([Several Kimi accounts](#several-kimi-accounts)), or sign the machine's own Kimi Code in, in a terminal, under the OS account that runs Timon:

   ```bash
   kimi login
   ```

   It shows a code to enter on the Kimi website, then keeps the sign-in in Kimi Code's own `~/.kimi-code` folder. The **Sign in** button of the card copies the command with the path Timon found.

   If you moved that folder with `KIMI_CODE_HOME`, set the variable where Timon's service sees it too: missions, the model list and the plan usage then use the folder it names. With [mission isolation](mission-isolation.md) on, add that folder to the agent's [extra folders](mission-isolation.md#an-agents-extra-folders), read-write, so Kimi Code can keep its sessions there. Timon hides `~/.kimi-code` from missions on other AI providers; a folder moved elsewhere is not hidden from them.

3. Restart Timon. **Kimi Code** then appears in the model selectors.

Timon looks for `kimi` on the service's PATH, in the npm folders, and in `~/.kimi-code/bin`, where the installer writes it. It checks that the program it found is Kimi Code and not the older `kimi-cli`.

If Kimi Code does not appear, run `timon doctor`: it tells you whether the `kimi` command was found. A command installed somewhere the service's PATH does not cover can be pinned: set `host.binaries.kimi` to its absolute path. If a mission stops with a sign-in message, run `kimi login` in a terminal on the machine that runs Timon, then send the message again. If a mission says Kimi Code is older than 0.27.0, update it (`kimi upgrade`, or its installer again) and send the message again.

## Which account is billed

Missions use the Kimi account Kimi Code is signed in to, within that account's Kimi Code plan. Timon holds no Moonshot key for Kimi Code, and adds no charge of its own. The account is yours, under the terms of Moonshot's service.

Timon turns off Kimi Code's automatic update while it drives it, so a running mission never has its program replaced under it. Update Kimi Code yourself with `kimi upgrade`.

## Several Kimi accounts

Kimi Code takes [subscription accounts](subscription-accounts.md), like Claude and Codex: several Kimi plans side by side, each its own choice in the model selectors (`Kimi Code · Work`), with its own quotas.

1. Open **Settings → AI models → Providers**, choose **Kimi Code**, then **Add an account** in its **Connection** section, and give it a name.
2. **Create and sign in** runs `kimi login` for that account on the machine that runs Timon. Open the sign-in page Timon shows, sign in with the Kimi account this account is for, and confirm the code. Timon finishes on its own; the sign-in stops after 15 minutes without a confirmation.
3. The row then shows **Signed in as** the Kimi user identifier of the account. Kimi does not give Timon an e-mail address.

Good to know:

- **Each account has a Kimi Code folder of its own**, a private folder of the Timon home that Kimi Code uses as its `KIMI_CODE_HOME`: its sign-in, settings and sessions stay apart from the other accounts and from `~/.kimi-code`. A mission on an account runs Kimi Code on that folder, and [mission isolation](mission-isolation.md) opens that account's folder only.
- **The same Kimi account cannot be added twice.** A second sign-in with a Kimi account already held by another account is refused.
- **The machine's own sign-in is unchanged.** The plain **Kimi Code** entry keeps using `kimi login` in `~/.kimi-code`, or the folder `KIMI_CODE_HOME` names.
- `kimi login` may also open a browser on the machine that runs Timon. On a server with no screen it simply fails to; the sign-in page Timon shows is enough.
- **Deleting an account** removes its folder, sign-in included. Kimi Code has no sign-out command, so the sign-in is not revoked on Kimi's side.
- The model list is read with the machine's own sign-in: with accounts only and no `kimi login` on the machine, the picker cannot list your account's models.

**When an account runs out of quota**, it shows **Out of quota** and comes back by itself once Kimi reports its limit open again, as for the other providers. A mission never moves to another account by itself, except the orchestrator of a series, which moves to another of your own connections ([Quotas, fallback and Auto switch](subscription-accounts.md#quotas-fallback-and-auto-switch)).

## Models

Timon does not pick a model for Kimi Code: the default is Kimi Code's own. The model picker lists what your account offers, asked from Kimi Code and refreshed at most every 12 hours; opening it starts Kimi Code briefly. Each model shows under the name Kimi Code gives it.

Changing the model of a running conversation switches Kimi Code in the same session: your next message is answered by the new model, with the whole conversation kept. A change made while Kimi Code is answering applies as soon as it has finished. If Kimi Code refuses the model, the conversation goes on with the model it runs, a notice in the chat gives Kimi Code's reason, and the next session starts on the model you picked.

### Speed and context

- **Output speed is a model of its own.** Kimi Code has no speed setting: the faster variants your account offers are separate models in the picker, with "Highspeed" in their name. They spend your plan's quota faster than their standard model. When Kimi Code states the extra cost, it is part of the name (for example "2x Usage Cost"); otherwise your Kimi account tells it.
- **Context length follows your Kimi account and the model.** Kimi Code takes it from what your account offers for each model; Timon has no setting for it and cannot widen it. The context gauge of the conversation shows what Kimi Code reports.

Models Kimi Code names "Retiring" (K3 and K3-256k) stay in the picker as long as Kimi Code still lists them, and leave it when Kimi Code stops offering them. An agent still set to a model Kimi Code no longer has keeps working: its session runs on Kimi Code's default model, and a notice in the chat names the model that was asked, the one that runs and Kimi Code's reason. Pick another model in the agent's settings to remove the notice.

## Reasoning level

Kimi Code calls it "thinking", and each model has its own levels, read from Kimi Code with the models: `low`, `high` and `max` on most of them, the single level `on` on K2.7 Code Highspeed. The agent's settings offer only the levels of its model. With no level chosen, Timon sends none and Kimi Code uses its own default (`max` on K2.8 Preview). After a model change in a running conversation, Timon selects the agent's level again on the new model. A level the model refuses, for example one kept from before a model change, is not dropped silently: the session runs on Kimi Code's level and a notice in the chat says which level was refused and why.

## What agents can do

Kimi Code is started with `kimi acp`, then set to the session mode of its own that matches the agent's permission mode:

| Permission mode | Kimi Code mode | What reaches Timon |
|---|---|---|
| **Plan** | `plan` | Nothing changes: Kimi Code analyses without editing files or running commands |
| **Default** | `default` (manual approvals) | Every file edit and every command |
| **Accept edits** | `default` (manual approvals) | Commands, and edits outside the project; edits inside the project go through |
| **Don't ask** | `default` (manual approvals) | Nothing: what the mode does not allow is refused |
| **Bypass permissions** | `yolo` | Nothing |

The meaning of `yolo` changed in Kimi Code 2. Before 2, it approves everything. From 2, it approves routine operations by itself and still asks before sensitive ones; in **Bypass permissions**, Timon allows them without a card. Kimi Code is never more permissive than the mode you chose.

**Auto** is not offered. Kimi Code 2's own `auto` (Never Ask in its documentation) runs everything, sensitive operations included, without a judge that blocks when in doubt. An agent set to Auto, or with no permission mode, runs in **Accept edits** ([Auto mode needs the CLI's own judge](agents.md#auto-mode-needs-the-clis-own-judge)).

What Kimi Code asks about appears as an **Allow / Deny** card, or is settled by Timon's permission mode without one, like on the other backends.

When Kimi Code asks you a question (its AskUserQuestion tool), it appears as a **question card** with the answers it offers: one choice, several, or up to four questions on the same card. What you pick goes back to Kimi Code. No permission mode answers for you, **Bypass permissions** included: if you close the card, nobody answers it within 40 minutes, or the mission runs unattended (a Kanban task, a routine, a mission started by another agent), Kimi Code is told the question was dismissed and carries on without an answer.

Replies stream into the chat and tool calls appear with their results. **Stop** in a chat ends the current turn and keeps the conversation; after a restart, the mission reopens its Kimi Code session. Timon's own tools (Kanban, questions, missions, memory) and the MCP servers configured for the agent reach Kimi Code.

### Plan review

When Kimi Code has written a plan and asks you to approve it (its ExitPlanMode tool), the plan appears on a **plan card**, not on an Allow / Deny card: the plan, then **Approve the plan** and **Reject the plan**, with a field for a remark. When Kimi Code proposes several approaches (two or three), each one is a button of its own in place of **Approve the plan**, and the approach you pick is the one Kimi Code carries out.

| What you do on the card | What Kimi Code gets |
|---|---|
| **Approve the plan**, or one of its approaches | The plan, or that approach, is approved: Kimi Code leaves its plan mode and carries it out |
| **Reject the plan** with a remark | Revise: Kimi Code stays in plan mode and revises the plan; your remark reaches it at the end of its turn |
| **Reject the plan** without a remark | Reject and exit: Kimi Code leaves its plan mode without carrying the plan out |

Kimi Code asks for the review in every one of its modes. What Timon answers depends on the agent's permission mode:

| Permission mode | Plan review |
|---|---|
| **Plan**, **Default**, **Accept edits**, **Don't ask** | The plan card |
| **Bypass permissions** | Approved without a card; with several approaches, the first one |
| Unattended mission (a Kanban task, a routine, a mission started by another agent) | Rejected and exited: the plan is not carried out, and Kimi Code is not sent back to revise a plan nobody read |

A closed card is a rejection too. If nobody answers within 40 minutes, or Kimi Code stops waiting, the review is dismissed and Kimi Code stays in plan mode.

In **Plan**, approving ends Kimi Code's own read-only plan mode, but not Timon's: every edit or command the plan leads to still gets its Allow / Deny card, and is refused on an unattended mission. Choose **Accept edits** or another mode on the agent for Kimi Code to carry a plan out without a card per step.

Your remark goes back as a message after Kimi Code's turn, because its plan review has no room for text. Kimi Code may propose a revised plan before that message reaches it, in the same turn: reject it with the same remark, or wait for the turn to end. A plan with more approaches than the card holds (three) is rejected, and Kimi Code is asked to propose it again with three at most.

### Extra folders

The agent's [extra folders](agents.md#extra-folders) with **Read and write** access are added to the Kimi Code session's workspace, next to the project folder: Kimi Code lists them to its model and works in them as in the project.

Folders with **Read only** access are not added. Kimi Code has no read-only workspace folder: a folder in its workspace is one it may edit, and it approves some edits there by itself, without asking Timon. A read-only folder therefore stays outside the session; Kimi Code can still read it by its full path, and the [mission isolation](mission-isolation.md#an-agents-extra-folders) keeps it read-only where it applies.

The folders are given when Kimi Code creates the session. A session reopened after a restart keeps the folders it was created with: a folder added or removed since applies from the agent's next new session.

## Compacting a conversation

**Compact** on a Kimi Code chat uses Kimi Code's own compaction: Timon sends it `/compact` in the same session, and the conversation goes on in the same mission. Kimi Code compacts in the background and says when it is done; the turn stays open until then, and the chat shows Kimi Code's own message with the tokens before and after. The context gauge drops to what is left at once. Earlier versions summarized the conversation and opened a new mission instead.

A compaction Kimi Code cancels, or cannot start (for example while one of its turns is still running), ends with Kimi Code's reason in the chat and the conversation as it was: try again once the agent is idle. **Stop** ends the wait; Kimi Code may still finish the compaction on its side.

Kimi Code also compacts by itself when the context fills up during a turn. Timon does not see those compactions: the gauge follows at the end of the turn.

## Plan usage

The LLM quotas widget and the strip under the chat composer show your Kimi Code plan: the share already used of its **5 h**, **weekly** and **monthly** limits, each with when it resets. A limit Kimi does not report for your plan is left out; one it reports without readable figures shows as unavailable.

To read it, Timon asks Kimi's usage service once, with the sign-in `kimi login` stored in `~/.kimi-code` (or the folder `KIMI_CODE_HOME` names), the same figures Kimi Code itself shows. Timon only reads that sign-in and never renews it: Kimi Code does, the next time it runs. Once the stored sign-in has expired, Kimi Code shows as not signed in until a mission or `kimi` runs again; run `kimi login` if it stays so. Both regions are supported: a sign-in to the global service (`kimi.ai`) is read from its own slot, as Kimi Code keeps it. An account added in Timon is read from its own folder, so each account shows its own gauge. A reading is reused for a minute; the widget's ↻ button asks again. An account the service has no plan figures for shows no gauge.

What the gauge does not show:

- **The end of your subscription.** Kimi's service does not give it; the monthly limit's reset is the closest date it reports.
- **Booster credits.** The prepaid balance Kimi spends once a limit is reached is not shown, and a limit at 100 % counts as reached even when credits are left.
- **The Kimi Code share of the monthly limit.** Only the monthly total is shown.

The context window of the current conversation is a separate gauge, filled from what Kimi Code reports during the session.
