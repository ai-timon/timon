---
title: Settings
sidebar_position: 8
---

Open **Settings** from the navigation rail, or press **Ctrl+,** (**Cmd+,** on macOS) from any page: it opens as a window over the page you are on, and the page stays usable. Move the window by its title bar, hold **Shift** while you drag to dock it beside the page, and use the menu at the top right to dock it, keep it on every page, or fold it. Close it with the **×** or the Back button. On a phone, and on a page that has no room for such a window, Settings covers the page instead; Escape closes it there too.

The left column starts with your account, then groups the categories: **Interface**, **Notifications** and **Voice** under **Personal**; Agents, AI models, Memory and Missions under **Agents**; Devices & network, Integrations, Tools and Plugins under **Connections**; Security & data and System under **This computer**. **License** is at the foot, for the superadmin. Made narrow, the column keeps only its icons; on a phone, the categories are the first page and the arrow beside a title goes back to them.

A category is one page: the links across its top jump to its parts and follow you as you scroll. A provider or a plugin opens a page of its own, with an arrow to go back; so does a step that asks for more, such as a new secret or a restore. A plugin's settings appear in the category they concern, or under **Plugins** otherwise, and disappear while the plugin is disabled.

## Save a change

A switch or a choice applies at once. A value you type waits: a bar at the foot of the window counts the changes, **Save** keeps them all and **Cancel** drops them. Enter in a field saves that one. Closing the window with changes waiting asks first. A change that weighs more, such as signing a device out, asks for confirmation on its own row.

## Search

The search field at the top of the left column looks through every setting at once: names, descriptions, setting keys and a few hidden keywords (searching `dark` finds Appearance, `concurrency` finds the live missions limit). Accents and case do not matter, and every word you type has to match. Results are grouped by the place that holds them. Pick one: its page opens on it, and the setting is lit for a moment. Clear the field with its **×**, press Escape, or pick a category to leave the search.

In Simplified Chinese, built-in setting names and descriptions can be searched in Chinese or in English. Setting keys such as `TIMON_MAX_LIVE_MISSIONS` and plugin IDs are unchanged.

Every setting is always listed: nothing hides behind a "show advanced" button, and the search covers all of them (an installation configured with the lite preset still leaves its advanced settings out). A setting that belongs to a disabled plugin is not listed, and neither is it found.

**Environment → configuration file → saved UI value → default** is the precedence order. If an environment or file value controls a setting, changing the saved value does not override it. See [Configuration](../installation/configuration.md).

A value you set in Settings gets a round arrow that restores the default; hover over it to see what the default is. A value set by the environment or the configuration file says so, and cannot be changed here. On a computer, hover over a setting's name to see its key, such as `TIMON_MAX_LIVE_MISSIONS`, the name to use in the configuration file or the environment; on any device, the search finds a setting by its key.

## Global instructions

**Settings → Agents**, under **For every agent**, holds what you want from **every** agent: the language to answer in, your commit style, how you test. Write in the field and save. It is one Markdown file, `global-instructions.md` in the Timon folder (the table in [Where Timon keeps its files](../installation/configuration.md) gives its place on your OS, and the menu beside the title shows its path and copies it).

Timon sends it to every agent each time one starts, right after the Timon preamble. A change applies from the next mission, not to one already running. In an agent's **Injections** tab it appears under its own origin, marked as yours. Keep it short: it is added to every prompt.

**Written by Timon**, below, opens the preamble Timon sends before your text: read-only, as your agents receive it.

## Connections

**Settings → Integrations → Connections** lists your own connections to the services plugins talk to, grouped by the plugin type that uses them. **Add a connection** asks for an address and the keys the plugin needs; keys go to the vault and are never shown again. A new address waits for an administrator's approval before the plugin can reach it; **Test** works once it is approved. Tick *This service is on my machine or local network* for an address on your computer, your LAN or Tailscale: without it, such addresses are refused, and plain `http://` is only accepted for those. **Edit** reopens the form on a connection with its current values; leave a key empty to keep it. A new address, or a change of the local network setting, waits for approval again. Administrators see every connection under **Approval requests**, with who asked and where it points, and approve, refuse or revoke it. Uninstalling a plugin with `timon plugin remove` keeps its connections but sends them back to approval and deletes their keys: after a reinstall, an administrator approves them again and each owner re-enters the key with **Edit**.

The same page has a **Messaging integrations** section as soon as a plugin has created a messaging connection for you. It shows, per connection, the messages waiting, being retried or given up on. A message that keeps failing is retried for about a day of daemon uptime; Timon then stops, sends you an alert and keeps the message for `TIMON_INTEGRATION_RECEIPT_RETENTION_DAYS` days (30 by default). Each entry shows the last error. **Replay** sends a message back to where it stopped: a mission already started is not started again, and a reply resumes where it left off. **Replay all** does it for a whole connection once the provider is back. **Discard** gives up on a failed message for good. Replaying and discarding need you to be signed in: an agent cannot do it for you.

## Revealing a secret

Stored secrets are never displayed by default. To read one again, open it from the **Secrets** page and choose **Show**: Timon asks for your account password, then displays the value for 30 seconds, with **Copy** and **Unmask**. Only a superadmin signed in from the browser can do this, and every reveal is recorded. Too many wrong passwords lock the gesture for a while.

## Obsidian vault

The **Obsidian** tab is the last one of **Settings → Memory**, which opens on **Injection**. Type the path of your vault folder, or choose **Browse**: the desktop app on this computer opens your system's folder picker; connected to another machine, or in a plain browser, Timon lists the folders of the machine it runs on, since that is where the vault is read.

This field holds your first vault; leave it empty and nothing is read, since Timon never searches your disk for one. Further vaults are added from the Brain view, which also has a selector and per-vault excluded folders: see [Brain](brain.md).

**Let agents write in the vault**, on the same tab, is on by default: every agent may write in the vault folder as in its own project, so a mission in Accept edits mode, or a Claude Code mission in Auto mode, notes a decision there without a card, and the sandbox lets it through. Turn it off to make a write in the vault ask first, or be refused on a mission nobody watches. A vault you gave an agent or a project as a read-only extra folder stays read-only for it.

## Capacity

**Settings → Missions → Capacity** sets how much of the computer missions may take. **Daytime** says when the day starts and ends; the rest is the night. Under **Ceilings**, each row has a value for the day and one for the night: live missions, Kanban tasks in parallel, processor, total memory and processor priority. **Safeguards** holds the limits that apply at any hour: confining each mission, the memory of one mission, the free disk space below which tasks wait. The rest, such as the disk priority or how often Timon looks for work, is folded under **Technical settings**.

### Memory presets

**Memory (GB)**, at the top, shows the detected RAM. Choose **8, 16, 32 or 64** to save three memory limits together:

| RAM class | Per mission | All missions, day | All missions, night |
| --- | --- | --- | --- |
| 8 GB | 2 GB | 3 GB | 4 GB |
| 16 GB | 4 GB | 6 GB | 8 GB |
| 32 GB | 8 GB | 10 GB | 16 GB |
| 64 GB | 12 GB | 16 GB | 24 GB |

Without an explicit setting, each limit uses the highest class for which
detected usable RAM reaches at least 90% of the nominal capacity. This allows
for RAM reserved by the kernel and firmware: 7.6 GB uses 8 GB, 15.4 GB uses
16 GB, 31 GB uses 32 GB, and 62.5 GB uses 64 GB. The 64 GB class starts at
57.6 GB; 57 GB still uses 32 GB. Below 8 GB the minimum class remains 8 GB;
12 GB uses 8 GB and 28 GB uses 16 GB. Detection uses GB of 1024³ bytes.
Existing saved limits are kept. CPU limits are unchanged.

Preset values remain editable individually. Environment and configuration-file
values keep priority over saved presets. Reset a saved field to return to its
automatic default, unless a higher-priority value still controls it.

The resource guard applies changes on its next tick (normally within 30 seconds)
without restarting Timon. Lowering a ceiling can stop a process already over
that limit. Enforcement uses the host's available confinement support;
detecting RAM does not add systemd confinement to Windows or macOS. The guard
is a plugin installed with Timon (**Resource guard**): without it, the shared day
and night ceilings are neither applied nor watched.

## Providers and fallback choices

**Settings → AI models → Providers** lists built-in providers, providers installed by
plugins, and providers you added yourself. Only a superadmin, or an account with full
access to the Providers screen (see [Several accounts](./multi-user.md#access-to-the-providers-screen)), can change them.

### The providers list

- **Default provider**, at the top, is the provider a mission runs on when nothing names one. It is the same setting as **Preferred provider** in **Auto switch**: **Automatic** leaves the choice to Timon and says which provider that is now.
- The providers come in two groups: **Connected**, the ones a mission can run on now, and **Other providers**. The search field filters both, accents ignored.
- Each row shows the provider's logo, its name and one status: **Account connected**, **Available on this computer**, **Not connected**, **Not downloaded**, **Waiting for your authorization**, **Blocked** or **Turned off**, plus an **Update available** badge when its program or catalog agent has a newer version. A provider that runs on an API key (Z.ai, Kimi, Ollama Cloud, an endpoint you added) stays **Not connected** until its key is saved, even when the program it uses (Claude Code, Codex) is signed in on this computer. Click a row to open the provider's page.
- **Reorder** shows the providers in the order of the model selectors. Drag a row's handle to move it; keyboard users press Space on the handle, move with the arrow keys, then press Space again. **Done** brings the groups back.
- **Check** looks again, in one go, for every provider's program and its updates, and for the catalog: after you installed a tool while Timon was running, for example.

### A provider's page

The page of a provider (**Settings → AI models → Providers → _its name_**) has these sections, in this order, each shown only when it applies: **Connection**, **API key**, **Models**, **Program** and **Settings** (the provider's own settings, such as the Claude long-lived token). Its header says how many agents use it, and holds the switch that turns it on or off.

Every section reads the same way: one row per thing to know, its state underneath, one button at the right for what to do next, and the other actions in the row's **…** menu. Fields open under their row only once you ask for them.

Turning a provider off hides it from selectors and refuses new launches that
explicitly name it. Timon shows the agents, routines and pending tasks that
still reference it in a confirmation dialog; those choices are kept, without a
silent fallback. The last active provider cannot be turned off. If the usual
default is turned off, launches with no explicit provider use an active one.
Existing running missions are not stopped by this setting.

Its **Models** section starts with a line such as *3 of 12 models appear in the
selector*, with **Hide all** or **Show all** beside it, and a search field.
**Hide all** and **Show all** act on the models the search shows, or on every
model without a search. **Hide all** never hides the default model: it stays
visible, with a message saying so; make another model the default to hide it.
Each model is a row with its label, its exact ID and a switch that shows or hides it
in the selectors, saved at once. A row's **…** menu makes it the default model,
opens **Edit** (label, picture, context window and, for a provider you added
yourself, how it thinks) or removes it. The line's **…** menu adds a model by
its exact ID, or opens **Edit or reorder the list**: the full editor, where the
handle changes the order, saved with **Save**. An exact model ID is sent
unchanged; a display label does not create an alias. Newly added models appear
first and carry a **New** badge for seven days. Renaming one does not restart
that period. On Grok, an ID that is not in the Grok CLI catalogue (a beta you
reach with an API key, for example) also needs a `[model.<id>]` table in your
`~/.grok/config.toml`, as the Grok CLI documents for custom models. Timon copies
those `[model.*]` and `[model_providers.*]` tables into each Grok mission; adding
the ID here only makes it appear in the selectors.

Its **Settings** section appears for a provider you added yourself: a row with
its picture, its name and the address it reaches. **Edit** opens the name and
picture the selectors show and, under **Advanced**, its protocol, address and
API key: the key field stays empty, typing one replaces the stored key, and
**Test** checks the saved address with the stored key while you change
nothing. **Remove this provider**, in the row's **…** menu, deletes it. When
its file holds a credential in clear text, a warning shows under the row.
Built-in and plugin providers keep their name, picture and connection under
their provider's control. On the Claude page, **Settings** holds the
**Long-lived token** row: **Create** makes one in the app, through the same
sign-in page and code as above (valid for a year, missions then never renew
the sign-in); when Claude Code finishes the sign-in by itself in a browser it
opened, the form closes on its own with no code to paste. **Renew** replaces it, and the row's **…** menu pastes one
printed by `claude setup-token` in a terminal or removes it (see
[macOS](../installation/macos.md#keep-timon-running-when-you-are-logged-out)).

**Add a provider**, next to the search of the list, opens a page with two ways:
**From the catalog** installs an agent of the official Agent Client Protocol
registry (see [Agents from the ACP registry](../plugins/providers.md#agents-from-the-acp-registry)),
and **Compatible endpoint** adds a service that speaks the Anthropic or OpenAI
Responses protocol (see [Add a provider](./add-a-provider.md#from-settings)).
Nothing is read from the registry until you choose the catalog. Either way the
new provider joins the list and opens on its own page.

A model's **Edit** form also has a **context window** field. Its placeholder shows the
window Timon detected (for example `auto · 400k`). If the context gauge in the
chat (the ring after the permission shield, with the maximum in its centre)
shows the wrong limit for your plan or gateway, type the right one, such as
`200k`, `1M` or `128000`. A value you type is used instead of the detected one,
including the value the CLI reports. Clear the field to go back to detection.

Use the live backend catalogue (`timon backends`) rather than copying model IDs from an old guide. Providers can appear or disappear as tools, credentials or plugins change. Select the backend and its model together. To add a provider of your own, see [Add a provider](./add-a-provider.md).

### A provider's program

Open a provider in **Settings → AI models → Providers**: its **Program** section shows the command-line tool Timon runs for it on this computer (`claude`, `codex`, `grok`, `copilot`…). Only a superadmin, or an account with full access to the Providers screen, signed in to the app sees it. A provider reached over the network has no program, and no such section.

- A **Version** row: the installed version, and the newer one when there is one (`v2.1.322 · 2.1.325 available`), or what stands in the way — **Not found on this computer**, **The path you set cannot be run**. Antigravity updates itself, so its row shows the installed version and never a newer one. Its **…** menu opens **Advanced settings**, which shows the one path Timon launches; when that path is a link, **About this path** shows the file it points to.
- **Install** runs the vendor's official installer when the tool is missing (Claude Code, Codex, Grok, Copilot CLI, Pi, Antigravity); **Update** runs it again when the vendor has published a newer version. For these tools, when the copy Timon runs was installed globally with npm, **Update** updates that copy with npm (`npm install -g --prefix <its folder> <package>@latest`) rather than installing a second one beside it. If a newer copy of the tool is elsewhere on the computer and Timon does not run it, the card says which copy missions run and where the newer one is, and no longer offers an update that would not reach the copy missions run: uninstall the older copy, or set the newer one as the path under **Advanced settings**. The command being run and the installer's own output appear while it works; **Run it yourself** shows the same command to paste into a terminal. Hermes links to its installation page instead. Pi's installer needs Node.js 22.19 or newer and npm already installed.
- **OpenCode** uses the [release tested with Timon](opencode.md#set-it-up) on Windows, macOS and Linux. Install and Update both use that version, including for global npm updates. A 1.x copy that is already newer stays as it is, even while Timon shows an update for it. If you used another package manager, use it to manage that copy.
- Timon looks for new versions shortly after it starts and then every 12 hours. To stop these checks, turn off the **Check for CLI updates** setting (`TIMON_CLI_UPDATE_CHECK`); `TIMON_CLI_UPDATE_INTERVAL_HOURS` sets the interval, one hour at the least. Turned off, Timon asks the vendors for nothing and still shows the installed version.
- **Check again**, in the row's **…** menu, looks for the tool once more, and for a newer version — after you installed one while Timon was running, or after you edited `host.binaries` in `timon.config.json` by hand — without restarting.
- A provider installed from the agents catalog shows the version installed, and **Update to…** when the catalog has a newer one (**Reinstall** when its files changed or are missing). Its logo is the one the catalog publishes: an agent installed before Timon carried these logos gets it the next time the list reads the catalog, without a reinstall.

**Advanced settings** also hold the path you set yourself. If the tool is installed somewhere Timon does not look, type its full path (for example `/opt/homebrew/bin/claude`, `~/.local/bin/claude` or `C:\Users\you\AppData\Roaming\npm\claude.cmd`) and choose **Save path**. In the desktop app, **Browse…** opens a file picker; on macOS it can open an app bundle to reach the binary inside it. While the window is connected to another machine, or in a web browser, **Browse…** lists that machine's folders and files instead, opening on the set binary when there is one. The field names the tool it expects, which is not always the provider's own name: Ollama Cloud, for example, runs on the Codex CLI, so its field asks for the path of `codex`. Timon checks that the file exists and can be run and, for a tool that says how to recognise it (Codex does), asks the file its version and refuses another program (*This file is not the codex CLI.*), as well as a program that does not answer properly; on Windows, pick the program's `.exe` or the `.cmd` file npm installed for it. `timon doctor` marks such a path as failed: it asks every pinned program again, while the diagnostic shown in the app reuses the last answer about the same file. Then the next mission uses it: no restart. Saving or removing a path is reserved for a superadmin signed in to the app: with several accounts, full access to the Providers screen is not enough, and a paired device cannot do it either. **Remove pin** goes back to automatic detection. When the path you set no longer runs, **Advanced settings** open by themselves.

For a provider brought by a plugin you installed, the section also shows the plugin and the program's **security authorization**:

- **To authorize**: the plugin waits for your agreement to run this program — it is new, was moved or was updated. **Review and authorize** shows the exact paths Timon found, and nothing runs before you confirm.
- **Authorized**: the plugin may run this program, at this exact path.
- **Install it first**: the program is not on this computer yet; once installed, you authorize it before its first run.
- **Blocked: this program cannot be run by a plugin**: no plugin may run a shell, a script interpreter, a generic launcher or a program Timon manages itself (such as `claude` or `codex`). No authorization can unblock it; only the plugin's publisher can change what it runs.

Providers that come with Timon are not asked for any authorization.

**Settings → AI models → Auto switch** opens on **Preferred provider**: the provider new agents, missions and chats run on when they name none. It applies only while that provider is signed in; **Automatic** takes the first signed-in provider. A provider whose CLI is installed but signed in to nobody carries a **Not signed in** badge in every model selector, and Auto switch never moves work onto it: with a single signed-in provider, a quota limit stops the work instead of switching. Changing the preferred provider never moves a conversation already started: it keeps the provider it began on.

**Settings → AI models → Auto switch** controls global fallback behaviour. The **Fallback model** control shows the last-resort backend and model currently set; click it to open the same [model picker](missions.md#choosing-a-model) as the chat and pick both together. **Try my fallback before automatic matching** (off by default) moves that fallback ahead of the model-equivalence step: with it on and a fallback set, Timon tries it right after the pilot's other connections of the same provider, and falls back to the equivalence step only if it is unavailable (cooling down, signed out or not installed); with it off, equivalence keeps the original model tier and the fallback is the last resort. Task and series overrides always come first. **Remove** leaves no last resort (the switch stops at the model-equivalence step), and **Default** restores the shipped pair. The **Circuit breaker** tab next to it sidelines a backend after repeated sterile turns, and sets how many times Timon retries the turn of an unattended mission whose provider dropped the connection (3 by default, 0 turns it off). A series can override it by scope, and a task can carry an even more specific override. Unknown quota reset times are displayed as unknown; the cooldown is a fallback estimate, not a provider guarantee.

### Connection and API key on a provider's page

Choose a provider in **Settings → AI models → Providers** to open its page. Two sections deal with how Timon reaches it, each shown only when it applies:

- **Connection** has a **This computer** row saying whether this computer is signed in to the provider (**Signed in on this computer** or **Not signed in**). When it is not but one of your subscription accounts is, the row says missions use your subscription accounts: nothing to fix. **Connect** types the provider's sign-in command in Timon's terminal, or copies it when no terminal is open, then shows the command and its steps under the row; sign in through your browser, then click **Try again**. **Try again** and **Show the sign-in command** are also in the row's **…** menu. On the Claude and Codex pages, no terminal is needed: **Sign in** opens the steps under the row and walks you through the sign-in in your browser, and Timon keeps that sign-in in a folder of its own rather than in `~/.claude` or `~/.codex`. For Claude, the dialog gives the sign-in page to open and a field for the code that page shows at the end. For Codex, it gives the OpenAI page to open and a one-time code to enter there; the dialog notices by itself when you have approved it, with nothing to paste back. The row then reads **Signed in with Timon as** _your email_; its **…** menu signs in again, or **Use the terminal session instead** goes back to the sign-in of the provider's command-line tool in your terminal. A computer already signed in from a terminal (`~/.codex/auth.json` for Codex) keeps using it as is, and its menu offers **Sign in with the browser instead**. On macOS with missions fenced, a Claude sign-in made in a terminal cannot be renewed by a mission and can end up revoked: create the long-lived token (below) or sign in with the browser (see [Troubleshooting](../installation/troubleshooting.md#macos-the-claude-sign-in-of-the-terminal-is-revoked)). When the provider takes several subscriptions, each account is a row below, with the gestures described in [Subscription accounts](#subscription-accounts).
- **API key** says whether the key the provider expects is in the vault (**Key saved** or **No key**). **Add a key** or **Replace** opens a field under the row to paste it. The key is reserved to that provider and never shown again: a saved key can only be replaced. **Open Secrets**, in the row's **…** menu, leads to the vault for anything else, such as sharing the key or deleting it.

### Model pool

**Settings → AI models → Auto switch → Model pool** lists the accounts and models Timon may use when the planned one is unavailable: quota used up, provider or account signed out, account deleted, model at capacity or refused. Give each entry a level (**Large**, **Medium**, **Small**). At each launch, Timon keeps the entries that work at that moment, then takes:

1. one of the same level as the planned model, otherwise one level below, otherwise a stronger one;
2. inside a level, the one with the most quota left; the order of the list settles a tie. An account whose usage cannot be read counts as half full.

- An **Urgent** task, or one that carries a **critical** idea, never moves to a weaker model: it waits.
- An entry that has just failed on a task, before answering anything, is not offered to that task again for an hour.
- Timon never uses anything outside the list. When nothing in it works, the task waits and starts on its own once an entry, or its planned model, is back.
- After a running task hits a usage limit, Timon can put it back in the queue and choose an available account at its next launch. An unread blockage message to the orchestrator expires when the task goes back into the queue.
- The menu at the top right gives one kind of work (code, review, orchestrators and chats…) its own list. Without one, it uses the list for all work.
- A fallback set on a task or a series is tried first, and a refusal to fall back stays a refusal. A [strict task](kanban.md) only follows a fallback set on it or on its series.
- An account is only used for work whose owner may use it.

Once the pool has an entry, the single **Fallback model** and the automatic matching no longer apply. With an empty pool, nothing changes.

## Subscription accounts

Subscription accounts live in the **Connection** section of each provider's page (**Settings → AI models → Providers**, then the provider), for everyone. An account that is not the superadmin sees that screen at the level its role gives (see [Several accounts](./multi-user.md#access-to-the-providers-screen)): with **Own accounts only**, the list of providers and, on a provider's page, the **Connection** section with its own accounts and nothing else. You can use several subscriptions of the same provider, for example a personal and a work Claude plan, or two ChatGPT plans for Codex. Each account appears in every model selector as its own choice (`Claude · Perso`), next to the provider's plain entry.

- **Add an account** asks for the provider and a name (administrators also choose who it is **For**: themselves, a user, or the instance), then starts the sign-in on the Timon machine while you stay in your browser.
- A row shows the address the account is signed in as and its state: **Signed in**, **Not signed in**, **Sign in again** or **Out of quota**. Its button signs it in when it needs it; signing in again, **Rename**, **Assign** and **Delete** are in its **…** menu.
- You sign in your own accounts. An administrator sees and signs in everyone's.
- A mission never moves to another subscription on its own.
- A member with no account of their own or assigned to them is refused rather than billed to the computer's sign-in, unless an administrator turns on **Members can use this computer's AI sign-in** (**Settings → Missions → Permissions**). It only applies to members whose missions are trusted: a confined mission never uses the computer's sign-in ([Several accounts](multi-user.md#who-pays-for-a-members-missions)).

How sign-in works, who may use which account, instance accounts, assigning an account to a user, and how it interacts with quotas and Auto switch are in [Subscription accounts](subscription-accounts.md).

## Installation (System)

**System › Installation** shows how Timon runs on this computer. Only the superadmin sees this tab.

- **Version**: the version of Timon's daemon and, in the desktop app, the app's own version. When the two differ, the daemon was not updated with the app: quit and reopen Timon, and if they still differ, run the `timon service install` command the tab shows. **Data version** is the version that last opened your data; it catches up at the next start once you accept the update. The tab also shows your edition, plan and licence status, the operating system and the runtime.
- **Daemon**: whether it runs as a system service (it keeps running when the app is closed), inside the app (it stops when you quit Timon) or was started by hand, the address and port it listens on, the web app's address, and its process ID.
- **Service**: whether a service is installed and running — a systemd unit on Linux, a launchd agent or daemon on macOS, a scheduled task on Windows, with its revision. **Install the service** appears when there is none; **Repair the service** when it is out of date. Both do what the first-run setup does (an administrator prompt on Windows). When the daemon answering you *is* the service, reinstalling it would stop it mid-request, so the tab gives the command to run in a terminal instead: `timon service install`. A service installed while the app's own daemon holds the port takes over at Timon's next launch.
- **Support diagnostic**: **Copy diagnostic**, **Save report** and **Show report** prepare the report to send with a support request (versions, how Timon runs, the service, detected problems, latest log lines newest first; secrets masked), and **Open logs folder** in the desktop app. See [Troubleshooting](../installation/troubleshooting.md#diagnostic-report-and-logs).
- **Paths**: the installation folder, the data folder, the configuration file, the logs folder (one file per day) and the daemon's service output — a file for the Windows and macOS services, the system journal for the Linux service (with the `journalctl` command to read it), the app's or the terminal's output otherwise.
- **Export and import**: **Export my data** writes a portable archive to the data folder (secrets are never included) and shows its path. Importing replaces the database, so it cannot run while Timon runs: quit the app, then run the commands the tab lists, with your data folder filled in (replace `ARCHIVE.tar.gz` with your archive). See [Upgrading](../installation/upgrading.md) for what an import restores.

## Security & data

**Settings → Security & data** gathers who may reach what on this computer, and what Timon keeps. You see only the parts your account may open.

- **Mission isolation** shows whether missions run inside the operating system's fence on this computer, and sets the isolation mode (**Automatic**, **Required** or **Off**), Unix sockets, and exceptions for one agent or project. Only the superadmin sees this tab. See [Mission isolation](mission-isolation.md).
- **Computer use in Timon** says what an agent may do in Timon's own windows. See [Computer use](computer-use.md).
- **Vault** holds your secrets: open one, add one or import a file without leaving Settings. See [Secrets](secrets.md).
- **Privacy** says what is kept and for how long. See [Privacy](privacy.md).
- **Backups & trash** is described [below](#backups-and-the-agent-trash).

The plugins you let act for your own account are on your account's page, at the top of the left column, under **Authorized plugins**. See [A plugin that asks to act for you](plugins-gallery.md#a-plugin-that-asks-to-act-for-you).

## Backups and the agent trash

**Settings → Security & data → Backups & trash** holds the safety net of your data.

- **Nightly backup**: Timon writes an archive of your data folder every night at 03:30, secrets excluded, under `backups/` in your data folder. It is on by default. A backup you turned off stays off; `timon backup enable` turns it back on and `timon backup status` shows the archives. It runs as a routine: it stops while the **Routines** plugin is uninstalled or switched off. The backup covers every account's data, so only a superadmin can see or switch it on.
  Timon verifies a backup before recording it as successful. Keep the hidden backup receipt with the archives: after a restart Timon uses it to finish recording the interrupted run without creating a second archive. If an archive exists without matching proof, Timon preserves it and logs the problem instead of overwriting it or recording a success.
- **Backups kept** (7 by default) and **Delete backups older than** (in days, `0` = no age limit): before and after each backup, the archives beyond these limits are deleted, even on a night the backup fails. The newest archive is always kept, and only complete archives count: a backup in progress is written as `timon-<date>.tar.gz.partial` and removed if it fails.
- Before writing an archive, Timon checks that the disk has about one and a half times the size of the newest one free. If not, it skips the backup and alerts you in the Notification center. Any other failure is alerted after three nights in a row; the alert closes by itself at the next successful backup.
- **Keep deleted agents in the trash** (on by default): deleting an agent moves its configuration, system prompt, identity docs and memory to the trash instead of erasing them. Off, a deletion is final.
- Whether the trash is on or off, deleting an agent revokes the secrets and the browser profiles granted to it, so an agent created later under the same name starts without them. The agent's own browser, with its signed-in sessions, waits in the trash with it and is erased when the agent leaves the trash for good. So do the memory rules written for that agent alone: a new agent of the same name starts without them, a restore brings them back, and they are deleted with the agent. The facts its missions taught a project stay with the project.
- **Empty the trash after** (30 days by default, `0` = until you delete them yourself): a deleted agent is deleted for good this many days after its deletion.

Below the settings, **Deleted agents** lists what the trash holds, with who deleted each agent and when it will be purged. **Restore** puts an agent back under its name, with its own browser but without its secrets: grant them again from the **Secrets** page; it is refused while another agent holds that name, so rename or delete that one first. Restoring takes the same rights as creating the agent: an account that may not choose tools, MCP servers or permission levels cannot restore an agent that has them, and an agent cannot restore one that orchestrates others. **Delete for good** removes it at once. A restored agent gets its files and memory back, but not its *always allowed* approvals nor the messages that were waiting in its inbox.

The same settings can be written in `timon.config.json`, under `settings`:

```json
{ "settings": { "TIMON_BACKUP_KEEP": 14, "TIMON_BACKUP_MAX_AGE_DAYS": 30, "TIMON_AGENT_TRASH_RETENTION_DAYS": 60 } }
```

## Mission timelines and history

Two settings bound what Timon keeps about finished missions. They are independent.

`TIMON_TRACE_SPANS_RETENTION_DAYS` (90 by default) removes the timeline of a mission over for that long. The mission list still shows its tools, errors and duration, and **Rebuild the timeline** on the mission brings it back from its events. A workflow run's own steps are kept. Set it to 0 to keep every timeline. `timon trace backfill` without `--days` stops at this horizon, since anything older would be removed again by the next daily pass.

`TIMON_EVENTS_HOT_DAYS` (0 by default, off) moves older events to `archive/events.db`. They stay readable, but a standard export or backup no longer includes them unless you pass `--with-archive`, which is why it is off until you ask for it.

`TIMON_EVENTS_RETENTION_DAYS` (180 by default) deletes for good, once a day, the history of a mission idle for that many days; past it, **Rebuild the timeline** has nothing left to rebuild from. `TIMON_LEARNINGS_RETENTION_DAYS` (0 by default, off) does the same for raw memory facts. Both are set in **Settings → Security & data → Privacy**; see [Keeping less](privacy.md#keeping-less).

The same tab holds **Share anonymous usage statistics**: its row says whether statistics are sent, **Turn off** stops them at once without a restart, and its **…** menu shows what is sent and opens the privacy notice. When `TIMON_TELEMETRY` or `timon.config.json` decides, the row says which one and offers no button. The row belongs to the **Usage statistics** plugin: uninstalling it removes the row, and nothing is sent. See [Usage statistics](privacy.md#usage-statistics).

## Stopping stuck missions (Cleanup)

**Settings → Missions → Cleanup** decides when Timon frees a mission that no longer needs its process, or stops one that is stuck. Two settings govern a turn that is still running:

- **Silent turn before reap** (45 min by default): a turn is stopped as stuck only once its agent has produced nothing for that long, no output, no tool progress, no event. A long turn that keeps working is left alone. The mission shows **Interrupted**, cause *silent too long*.
- **Turn budget** (4 h by default, `0` turns it off): a ceiling on the length of a single turn, even one still working. Past it, the turn is stopped with the cause *turn budget reached*, and its Kanban task is not replayed automatically. On an autonomous mission, turns the agent resumes by itself after a background job finishes count as one.

A turn waiting on a permission card you have not answered is never stopped by either setting.

A fast loop is caught without a setting: an agent that keeps making the same tool call and getting the same result (six of its last twenty calls) is told, in its running turn, to report what it cannot do instead of trying again. If it goes on (twelve of the last twenty), the mission is stopped with the cause *same tool call repeated*, and its Kanban task is not replayed automatically. Tools made to wait, such as reading a background job's output, are not counted.

Two optional ceilings, off by default, stop a model that loops on varied calls, which the check above does not catch. Both are in **Settings → Missions**:

- **Tool calls per turn (limit)** (`TIMON_MAX_STEPS_PER_TURN`, `0` turns it off): the most tool calls one turn may make. The count starts again at each turn.
- **Token budget per mission** (`TIMON_MISSION_TOKEN_BUDGET`, `0` turns it off): the most input plus output tokens a mission may use across all its turns. Timon adds what each turn used, including for Codex, whose provider reports its session total rather than the turn's.

At 80 % of a ceiling the agent is told, in its running turn, to wrap up or report what blocks it. At 100 % the mission is stopped with the cause *tool call limit reached* or *token budget reached*, shown on its Kanban task, which is not replayed automatically. Timon keeps these counts in memory: a restart of the daemon starts them again at zero.

Two more govern an autonomous mission (a Kanban task, a routine, a sub-mission) whose turn has ended:

- **Idle time before reap** (10 min by default, `TIMON_REAP_IDLE_MS`): the mission is ended and frees its slot once its turn has ended and nothing has been heard from it for this long.
- **Idle time before reap, background job running** (1 h by default, `TIMON_REAP_BG_MS`): a mission whose CLI still runs a process it started, such as a test suite launched in the background, is spared past the idle time, up to this ceiling measured from the end of its turn.

Once you write in a routine or wake conversation, it counts as your conversation: it is no longer ended to make room for other missions, and it is freed only after an hour of quiet (`TIMON_REAP_CHAT_IDLE_MS`), like any conversation you open. You can pick it up again afterwards. A Kanban task mission keeps the rules above.

The same tab holds **Worktree creation without progress** (2 min by default, `TIMON_WORKTREE_ADD_STALL_MS`): how long a Kanban task's worktree creation may go without git reporting any checkout progress before it is stopped and the task blocked. See [Kanban](kanban.md).

## Answer deadlines on autonomous missions (Permissions)

A card opened by a mission nobody is watching (a Kanban task, a routine, a sub-mission) does not wait forever: past a delay, the agent is told it got no answer and goes on without it. The card shows the time left (**Expires in 12:34**). A conversation you are having never expires: a question or a plan the agent asks you waits until you answer, whatever its provider. One exception remains, an agent CLI with a limit of its own that Timon cannot lift (Hermes ends a call after 5 min): its card then stays answerable, and your answer reaches the mission as a new message. **Settings → Missions → Permissions** sets the delays:

- **Delay before auto-deny (autonomous missions)** (5 min by default): an Allow / Deny card, when no phone could be notified.
- **Delay before auto-deny (human notified)** (35 min by default): the same card, once a push notification reached one of your devices.
- **Delay before a form expires (autonomous missions)** (30 min by default): a form the agent opens, which takes reading and choosing.

All three stay under the **Silent turn before reap** delay above.

**Delay before an MCP confirmation is cancelled** (15 min by default, `TIMON_ELICITATION_TIMEOUT_MS`) is the time you have to answer an MCP server that asks you to confirm an action from a conversation; past it, Timon answers **Cancel** for you. An autonomous mission never shows that card: its requests are declined at once. See [When a server asks you to confirm](connectors.md#when-a-server-asks-you-to-confirm). When a form expires and the agent asks the same questions again, the new card starts from what you had already ticked and typed in this browser tab. The Kanban planner does the same, and also keeps your choices across a page reload, until you launch the plan.

## Conversation titles

A conversation you open in the chat gets a short title as soon as the agent starts on your first message: four to six words in the language of your message, shown in the chat's mission list, in the Missions table and in the multichat picker instead of the first line of your message. The model reads your first messages only, up to three, never the replies; when the first message is only an image or a file, the next one with text brings the title. If the call that writes the title fails, Timon tries once more, then keeps the first line of your message. Missions started by a Kanban task, a routine, a trigger, a workflow or another agent keep the name their launcher gave them, or the name of the mission that delegated them; nothing is generated for them. Right-click a mission in the chat's list and choose **Rename** to give it a name of your own: that name is kept, and never replaced by a generated one. Clear it to show the first line of your message again: Timon generates a title only once, and clearing it does not bring generation back.

**Settings → Missions → Execution → Conversation titles** chooses, for your account, the model that writes these titles:

- **Instance setting** follows what the administrator set (`TIMON_MISSION_TITLE_MODEL`: `auto`, `off` or `backend:model`);
- **Automatic** uses the lightest model of the backend the conversation runs on;
- **A model of my choice…** opens the [model picker](missions.md#choosing-a-model) on the models that can write titles; a backend served remotely, which cannot answer such a short call, is left out and named under the picker with the reason;
- **Off** generates nothing: only the names you type and the names launchers give remain.

Each generated title is one short call on the quota or credits of the chosen backend (two when the first one fails), and the first message of the conversation is sent to that backend. Conversations that already exist are not renamed.

## Appearance and plugin settings

Appearance is laid out like the other settings pages: each section is a card of rows, with what is set now on the left and one action on the right (a switch, a choice, a colour swatch, or **Change** to unfold an editor such as the style cards or the workspace background), the rest in the row's **…** menu.

**Interface size**, at the top of Appearance in the desktop app, makes text and controls larger or smaller: its row shows the current size, **−** and **+** move one step between 80% and 200%, and the reset arrow goes back to 100%. On a screen where Timon reads too small, 120% or 125% is usually right. The keyboard does the same in any window: **Ctrl** and **+**, **Ctrl** and **−**, and **Ctrl** and **0** to reset, on any keyboard layout and on the numeric keypad; on macOS, **Cmd** takes the place of **Ctrl** in all three. On Windows and Linux, **Ctrl** with the mouse wheel does it too. The **View** menu has the same three entries: in the menu bar on macOS, and on Windows and Linux in the menu that **Alt** shows. The size applies to every window at once, whichever machine it shows, and is remembered on this computer across restarts. The built-in browser panel keeps the size of the site it shows. A web browser has its own zoom, so the setting is not offered there.

**Frosted glass** in Appearance blurs what lies behind the widgets, the top bar and the side menu. **Where the glass sits** chooses who carries it: **Whole island** (the default) makes each island one frosted plate, its widgets standing out by a slightly lighter surface; **Widgets** leaves the islands clear, so the wallpaper shows sharp between the cards, and makes each widget and the chat's reading column a frosted card. Any island can choose otherwise from its menu (right click on its tab → **Glass**): **Follow the Appearance setting**, **Whole island** or **Widgets**, remembered for that island on that page. A page shown alone has no tab: its choice is in **Customize interface** in the top bar (the palette icon) → **Glass of this page**. On a narrow screen, where the islands are stacked, the menu of each tab in the row at the top offers **Glass** for its island. A popup island (a terminal opened over the page, for example) is always frosted like a widget, over what lies under it.

**Dark mode tint** and **Light mode tint**, under the accent colour, set the mood of the neutral surfaces from a single colour per mode. The colour you pick is the page background: its hue colours every background level, border and secondary text, and its lightness moves them all together, so the steps between canvas, cards and fields stay the same. A dark blue-grey turns the dark mode bluish, a light beige warms the light mode. The lightness stays within a range where text remains readable, and a very vivid colour is toned down to a tinted grey. **Use the native greys**, in the row's **…** menu, goes back to the default. The accent colour, for buttons and links, stays independent.

**Mascots** in Appearance sets how agents' mascots look: **Animate mascots** lets them move (off, they show their state with their eyes only), and **Mascot style** draws them in **3D** (the default) or **2D**. A browser that cannot draw in 3D shows them in 2D, and the setting says so. See [What a mascot shows](agents.md#what-a-mascot-shows).

**On this phone** in Appearance, on a phone only, says which **Hand** you hold it with: **Right** (the default) or **Left**. It is the side of the button that opens your agents, see [A conversation on a phone](missions.md#a-conversation-on-a-phone). The choice is kept on that phone. When you have moved that button up, **Put it back** returns it to its corner.

**Dock icon** in Appearance, in the desktop app on macOS only, chooses the icon the Dock shows for Timon while the app runs: **Classic**, in Timon's colours, or **Dark**, in black and white. The change is immediate and kept for the next launches. Finder, and the Dock before Timon starts, keep the classic icon: it belongs to the signed app.

**Widget style** in Appearance sets **No borders** and **Transparent background** for every widget at once, so a wallpaper with frosted glass takes one switch instead of one menu per widget. Switching one of them restyles every widget at once, including those you styled one by one; a choice you make afterwards from a widget's own menu (**Appearance**) is kept, and **Follow the site style** there hands the widget back to the site's. Islands and popups have the same **Appearance** entry; they follow their own choice only, not this setting. See [One header and one menu](#one-header-and-one-menu). Select an installed theme from Appearance. Installed themes that are not selected remain in Marketplace without overriding the current palette. **Timon**, the brand theme, ships with the app in a dark and a light version: the website's violet-tinted night in dark, a beige page with white cards, menus and fields in light (a white row turns light beige under the pointer), peach and copper accents. It is the theme of every account created from version 0.1.7 on; an account that existed before keeps the theme it had, and can switch to Timon here.

Plugins can add fields to an existing tab or provide their own tab under **Plugins**. A manifest-only settings declaration generates a form automatically. Secret fields display whether a value is configured; they do not return the stored secret to the browser.

## Layout preferences

A fresh install starts with few widgets. The cockpit shows your main agent's chat on the left, [Workstreams](jobs.md#the-workstreams-card) above **Recent missions** in the middle, and the **Clock**, the **Notification center** and the **Task queue** on the right. The Workstreams card comes from the **Chantiers** plugin: if you turn it off, the recent missions take the whole middle. The conversations of the cockpit come from the **Agent chat** plugin, which you can uninstall and reinstall like any other: its cards come back where they were. A project's chat shows **Missions** on the left, and one card on the right with **Files** and the **Project TO DO** as tabs. Every other widget, such as **Branches**, **Docker containers** or **MCP servers**, waits in the widget window. A page whose widgets you have already arranged keeps your arrangement when Timon is updated. The agents canvas starts with no widget, only a **Your widget here** card at the foot of each column. Click the **+** of a **Your widget here** card to open the widget window. You can move that card or delete it like any other widget.

Widgets move and resize at any time: there is no layout mode to switch on. Drag a widget by its title, a stack by the space beside its tabs, or a tab to take that one alone. See [One header and one menu](#one-header-and-one-menu) for the controls and keyboard shortcuts. Deleting offers **Undo** for a few seconds, and a removed card remains available in the palette. In a column, widgets always share its whole height; drag the gap between two of them to trade height, with natural stops at 25 %, 33 %, 50 % and 100 % of the column (Shift drags freely). **Add widget** opens the widget window (the catalog of removed widgets) with its **Done** button; Done, its cross or Escape close it. The window has one tab per page (Cockpit, Chat, Agents, Sidebars, Top bar), a search that reads each widget's name and description, and a one-line description under every name. Drag a card from the window into a zone: the widget itself follows your pointer, as it will appear; while you drag, empty zones show where they are. From the **Manage** mode of the appearance menu, you can also apply a saved layout to every project's view of the same page (the island tabs it replaces there close, and a replaced terminal ends its shell), or overwrite a saved layout with the current one. Host configuration and disabled modules can hide surfaces independently of your personal placement preferences.

The right side of the top bar is a widget zone too. It holds the **Notifications** bell and the **LLM quotas** ring by default. Drag either one (rest the pointer on it for two seconds to show its menu) into the side navigation or the right sidebar: it stays compact there, the bell as its button and the quota rings stacked. Drop it into the cockpit or a chat column instead and it becomes a card, with the notification list or every quota window and its trend. Drag it back to the top bar to put it on one line again. Clicking the bell or the rings opens their detail next to them, kept on screen. Each provider indicator renders concentric rings — hourly or daily usage inside and weekly or monthly usage outside, or a single ring when one window is reported. In the 472-pixel quota detail, the heading and 7-day **Trend** footer stay in place while the two-column provider tiles and compact unprobed rows scroll; hovering over the trend chart shows usage along the timeline, and the panel is capped at 68% of the visible window height, up to 640 pixels. Only widgets that have a compact form can go in the top bar; other cards are refused there.

**Customize the menu**, at the foot of the side navigation (hover it to unfold it) or of the mobile menu, lets you hide the pages you do not use and put the others in the order you want — the pages added by plugins included. Click a page's eye to hide or show it, and drag the page to move it (keyboard: press Space on the small grip at its left, move it with the up and down arrow keys, press Space again), then **Done**. A hidden page leaves only the menu: it still opens by its address, and the same button shows it again.

While customizing, you can also:

- **Add a separator** (button under the list): it appears at the end of the main list as a gap between two pages. Drag it where you want it, or remove it with its cross. The gap between the product's main pages and Activity is a separator like the others: move it or remove it too.
- **Put pages at the bottom of the menu**, just above Settings: drag them under the **Bottom of the menu** mark (or drag the mark up). Separators work there too.

The menu looks the same collapsed, unfolded and in the mobile menu. A plugin you switch off and on again finds its page where you left it. An agent can propose a menu too — hidden pages, order, separators and bottom pages — as a card in its conversation, applied only when you click it.

The bell opens the recent notifications: mark one or all as read, or open the full list. Marking as read moves a notification to that list's archive. Each notification names the agent that raised it, or Timon for its own.

Like every placement, this one is saved per page: moving the bell on the cockpit leaves it in the top bar of the chat.

### One header and one menu

A widget, an island or a popup with a single title has its buttons on the right of its header: the menu arrow and the close cross, plus **Minimize** on a popup. They appear when you point at the header, reach it with the keyboard or press and hold on a touch screen. A popup with a single title always shows its controls. There is no drag handle: drag the header or its title to move it (in a stack of tabs, drag a tab, or the free room of the header). On a phone, a widget is dragged while **Add widget** is open.

A widget in the top bar or a sidebar icon is dragged by any of it, and reveals its menu arrow after two seconds with the pointer on it. To move a single widget by keyboard, choose **Move** in its menu, or press **M** while its title has focus, then use the arrow keys and press **Space**.

When several tabs share a header, they fill the row with pill-shaped tabs and full titles. The active tab and the tab under the pointer show a close cross when they can be closed. A faded edge indicates that more tabs are offscreen. Use the wheel or swipe sideways over the row to reach them, or drag the thin scrollbar that appears over the bottom of the row on hover. Drag a tab left or right to reorder it. With the keyboard, use **Left**, **Right**, **Home** or **End** to select a tab, **Delete** to close it, **M** to move the tab, or **Shift+M** to move its whole island.

Right-click a tab or press **Shift+F10** while it has focus to open its menu. A single title also has a menu arrow. The menu lists the actions available there:

- **Open as a popup** on something docked, and **Dock to the workspace** and **Keep on every page** on a popup. A widget opened from a column goes back there when you close the popup.
- **Minimize** on a popup, **Move this island** on a docked island or a stack of tabs, **Close this island** on a stack of tabs, and **Open in a window** where the content can have one of its own.
- **Detach tab**, in a stack of widgets.
- **Hide header** puts the whole header away, tabs included, and gives its room to the content. Point at the top edge, or reach it with the keyboard, to see it again; **Always show header** undoes it. A popup always keeps its header.
- **Glass**, while frosted glass is on, for an island or a popup.
- **Appearance** opens a second menu: **No borders**, **Transparent background**, **Hide title** (the icon stays), and **Follow the site style** on a widget that made its own choice. The choice is saved for that widget or that tab, and follows it from the grid to a popup and back. A docked island has no border to start with: clear **No borders** to give it one.
- **Close**, and **Delete** in red for a widget. The cross of a widget does the same as **Delete**; **Undo** is offered for a few seconds.

### Several columns in one widget

The **Column** widget holds columns of widgets, one shown at a time. Add it from the widget window like any other, on any page: it goes in the cockpit's grid, in the sidebar, beside a page or in a popup, and moves with everything in it. The side columns of a chat are Columns already: see [The chat's side columns](missions.md#the-chats-side-columns).

- **Fill it**: drag widgets into it, from the window or from the page. They stack one under the other at the full width of the column; drag them to change their order, or drop one on the middle of another to make tabs of the two.
- **Switch columns**: click a dash above the widget. With the keyboard, focus the dashes, then use the left and right arrow keys. When there are more dashes than fit, they stay on one line: scroll to see the others.
- **Show its controls**: rest the pointer on a dash for one second, right-click a dash, or focus one with the keyboard. The bar under the dashes has the **+** on the left, the menu and cross on the right. Move the pointer from the dash to the bar to use it. On a touch screen, tap the dash of the column in front.
- **Add a column**: the **+** in that bar, up to eight. When the widget is one tab among others, **Add a column** is in its menu.
- **Move a widget to another column**: drop it on that column's dash, or rest on the dash until the column opens and choose the place.
- **Rename this column** and **Remove this column** are in the menu of the widget. Press Enter to save a name or Escape to cancel. A column with a name shows it in place of its dash while it is in front. The widgets of a column you remove go to the one beside it.

A widget with nothing to show, such as **Docker containers** in a project without any, keeps only its title there, and the others take the room.

A view holds up to four **Column** widgets, and one cannot go inside another, nor inside the side column of a chat. If you delete one, its widgets are in the widget window; put the **Column** back and it returns with those you have not placed elsewhere.

### The cockpit's grid

On the cockpit every widget is a tile of one grid, the same as the islands of the chat page. All tiles are flat, without a border.

- **Resize**: drag the gap between two tiles, sideways for the width, up or down for the height; a double-click on the gap makes both equal. The bottom edge of a tile at the foot of the page can be dragged up too: it leaves an empty space under it. A height or a width sticks to a quarter, a third, a half, two thirds and three quarters of its column or row, and to the edges of the tiles in the others: a faint line shows when they are level, and they stay level when the window changes size. Hold **Alt** (or **Shift**) while dragging to place the edge freely. On a page of exactly three columns, hold **Ctrl** (**Cmd** on macOS) to move the other side in mirror: the left and right columns widen or narrow together, and the middle one takes up the difference. From the keyboard, focus the gap with **Tab**, then use the arrow keys (Shift for bigger steps).
- **Resize one tile of a grid**: when the gaps line up, as with four tiles two by two, the part of a line you drag moves alone. Drag the gap under a tile to change the height in its column only, or the gap beside it to change the width in its row only. To resize **all four at once**, drag the point where the gaps cross, in any direction: both lines follow the pointer, and show at their full length when it is on that point. With the keyboard, focus that point and use the arrow keys. If the gaps are a few pixels apart, drag one until it sticks to the other first. Beside other tiles, a grid with a full-width tile above or below it keeps its line in one piece.
- **Show its buttons**: on a tile with one title, point at the header, reach it with the keyboard (**F6**, then **Tab**), or press and hold the tile on a touch screen. The buttons appear at its top right. A popup with one title always shows them. For a stack, open the tab's menu.
- **Hide its header**: choose **Hide header** in the menu of the tile (the arrow, or a right click on the title). The title and the buttons go away and the content takes their room. Point at the top edge of the tile, press **F6** to reach it, or press and hold the tile on a touch screen, and the header comes back over the content. **Always show header**, in the same menu, undoes it. The choice is saved with the layout, tile by tile. A popup always keeps its header.
- **Move**: drag a tile by its title. A highlighted area and a label show where it will go before you release, and there are four places to aim at:
  - **The title bar of a tile, or the upper half of its middle**, stacks the two: the one you drag becomes a tab of the other.
  - **The lower half of its middle** swaps the two: they trade places and sizes.
  - **Near an edge of a tile** (top, bottom, left or right) splits that tile in two, and the one you drag takes that side.
  - **Right against a border of the grid, around the middle of that side**, takes the full width (top or bottom) or the full height (left or right). A little further in, or towards a corner, you are back on the edge of the tile there.

  Release on the gap between two tiles to insert it between them: both give it some room. Dragging a tile never makes a popup of it: to open one above the grid, use the arrow in its title. A popup moves freely over the tiles and stays where you release it. **Dock to the workspace**, in the same menu, puts it back in its place; to choose another one, hold **Shift** while you drag the popup, and release it on the highlighted area. Anywhere in the middle of a tile, it then becomes a tab of that tile. From the keyboard, press **Shift+M** on the title of a tile, choose another tile with the arrow keys and its middle or one of its edges with **Tab**, then press **Enter**.
- **Empty spaces**: a tile you move, minimize, open as a popup or remove leaves its place empty, and its neighbours keep their size. Drop a tile or a widget on the space to fill it. To give the room to the neighbours, point at the space (or press and hold it) and click its cross. A minimized tile returns to its space when you show it again. A grid holds up to eight empty spaces; after that, a tile that leaves gives its room to its neighbours.
- **Add**: open the widget window and drag a widget into an empty space, into the gap between two tiles, near an edge of a tile to split it, against a border of the grid to take the whole side, onto the middle of a tile to stack both as tabs, or onto **Your widget here** to take its place.
- **Remove**: the cross of the tile. **Undo**, offered for a few seconds, puts it back where it was.

The widgets you had in the right sidebar are part of this grid on the cockpit; other pages keep them in the sidebar. A cockpit you had arranged in columns opens as a grid with the same widgets, at the widths and heights they had. The arrangement is saved with the page's layout. In a window too small for the grid, the tiles become tabs.

On a phone, one widget shows at a time. **Swipe left** for the next one and **right** for the previous one, in the order of the tabs; after the last comes the first, so either direction leads to another widget. The dots in the top bar show where you are, and a tap on the name of the widget, on the line under that bar, opens the list of tabs. A swipe that starts on something that moves sideways itself (code, a table, a row of chips, a slider, a text field) or against the edge of the screen keeps its usual effect. Your layout does not change.

The [Columns beside a conversation](missions.md#columns-beside-a-conversation) are widget islands. Move, resize or close each one from the workspace and reopen it from the widget catalog.

The desktop app remembers its windows: each reopens at the size and position you left it, maximized or full screen if it was, and on the machine it showed; leaving either state gives back the size you had chosen before. If the screen a window was on is no longer connected, it opens inside a remaining screen, shrunk to fit if needed. See [Several windows in the desktop app](machines.md#several-windows-in-the-desktop-app). On Linux under Wayland, the compositor places the window itself: only its size is kept.

The main window of the desktop app has no title bar of its own: Timon's top bar takes its place. Drag the top bar, anywhere outside its buttons, to move the window; double-click it to maximize or restore it; resize the window by its edges as usual. On Windows and Linux the minimize, maximize and close buttons sit at the right end of the top bar; in full screen only the button that leaves full screen remains. On macOS the usual three colored buttons stay at the top left, beside the logo. To keep the title bar of your system instead (a tiling window manager on Linux, for instance), start Timon with the environment variable `TIMON_SYSTEM_TITLE_BAR=1`. The about and update windows keep their title bar.

## Interface language

Timon is available in English, French, German, Spanish, Italian, Dutch, Polish, Portuguese (Brazil), Japanese, Korean and Simplified Chinese. By default it follows the language of your browser, or of your computer in the desktop app: a regional variant reads the closest language available (French for `fr-CA`, Brazilian Portuguese for `pt-PT`), and any other language falls back to English. Simplified Chinese is selected automatically for Simplified Chinese locales, not for Traditional Chinese locales. **Settings → Interface → General → Language** lists **System language** first, which shows the language it detected, then every language Timon ships, each in its own name; choose **简体中文** to pin Simplified Chinese. A text not yet translated in that language shows in English. Dates, times, numbers, sizes and relative times (« 3 min ago ») follow the chosen language too, in the time zone of your computer. Changing the language reloads the page. The choice is kept by this browser (or by the desktop app), not by your account, so the sign-in screen already uses it.

In the desktop app, the application's own menus, the tray icon menu, the Dock menu on macOS, the taskbar jump list on Windows, the startup and update windows and Timon's dialogs follow the same choice. Menus switch as soon as you pick a language; a window already open keeps its words until it is opened again.

The vault disc and its calendar, mission history and statistics, chat empty states and file controls, and the bundled quota monitor also follow the chosen language. Recognized system warnings about missing backend CLIs are translated in the notification list and archive; their stored diagnostic and command examples are unchanged. User-written messages, note names, paths, provider names and unknown diagnostic details are not translated. Error messages from the daemon follow the chosen language too (tasks, the TO DO notebook, pipelines, memory, triggers, routines, Git, workflows, the built-in browser, the secrets vault, the web terminal, connectors and machines among others); a technical detail an error quotes, such as a git, Docker or validation message, stays in English. The setup wizard's errors follow it as well. The reasons Timon gives for a blocked task, the notifications it raises itself (alerts when Telegram or the web app stop starting and layout proposal cards included) and the task returns shown in the chat and on the Messages page follow it too; a reason or a notice written by an agent, a plugin or you stays as written, and push notifications on your devices stay in English, since the language is kept by the browser and not by your account.

## Voice conversation (GPT-Live)

For dictation in the chat and the cockpit's voice mode, see [Voice dictation](voice-dictation.md).

**Settings → Voice → Calls** can turn on a live voice conversation with your missions, powered by OpenAI GPT-Live. It is off by default. It runs on your ChatGPT subscription, through the voice session of the Codex CLI. This is experimental and may stop working when Codex changes. It comes from two plugins of Timon, both installed: **GPT-Live voice**, the voice itself, and **Voice calls**, which keeps the conversation and follows the agent's answers. Remove or turn off either one in **Plugins** and voice conversations stop; bring it back from there.

1. Install the [Codex CLI](https://developers.openai.com/codex/cli) (0.179.0 or later) on the computer that runs Timon, and sign in to it with ChatGPT.
2. Under **GPT-Live**, turn on **GPT-Live conversation**. The line below says whether Codex is ready, or what it lacks.

The first time you start a conversation, Timon asks whether GPT-Live may be used in your calls and says what leaves this computer: your voice, the replies and the last messages of the conversation. Your answer is kept for your account on that machine. To be asked again, after a refusal for instance, use **Ask again** under **Engine and account**. Another plugin can bring another voice: **Voice engine** then lets you choose which one carries your calls.

With several ChatGPT accounts signed in to Codex, open **ChatGPT account for calls** under **Engine and account**. **Codex on this computer** is the computer’s own sign-in. Other accounts use the names you see in **Providers**. The menu also shows the email address when you can see it there.

**Automatic** shows which account Timon would try first. It prefers your usual Codex account and switches to the next available one if the limit is reached. You can also pick an account to try first. If it reaches its limit during a call, the voice pauses for a few seconds, then the same call goes on with the next account that can answer, and Timon tells you which one. To see the account in use, point at the microphone on the edge of the sun. If no account can answer, Timon says when you can call again, if Codex says so. If an account you picked is no longer available, Timon tells you and goes back to **Automatic**.

The voice session cannot read your project files and does no work of its own: your requests go to the mission, whatever its backend. It counts within the limits of your ChatGPT plan. One conversation runs per person, for 30 minutes at most, and it ends when you close or reload Timon. You need to be signed in with an account allowed to start missions.

A conversation button then appears next to the mic in the chat composer. Click it and speak to your agent, with natural turn-taking and interruptions. The voice answers small talk and general questions itself, and hands everything that touches your projects, files, code, notes or memory, every action, and every fact worth checking to the mission. The agent does that work with its usual model, tools and project, writes its answer in the chat, and the voice says it aloud. Long answers and code are cut short in speech, but they stay complete in the chat.

While the conversation runs:

- A small sun floats over Timon, in the colours of your theme, and shows whether your agent is listening, speaking or working. It moves with the sound of whoever is talking, you or your agent, and looks the same on a phone as on a computer; if your system asks for reduced motion, only its light answers. The first time, it opens clear of the message box, an open question and the buttons of the last message, where the screen has room for that.
- Your words, as transcribed, and what the voice says appear in the conversation as it happens, with a small **voice** mark. The voice's lines carry the agent's name and picture. They stay in the mission's history and come back when you reopen it.
- Nothing shows twice. A request you speak becomes an ordinary message, and its answer is the one the agent writes: what the voice says about it, from "I'll look into it" to the answer read aloud, gets no bubble. What is written nowhere else, such as small talk, a question read aloud or the news of a job, still does.
- When the voice hands a request over, the agent also receives the recent spoken exchanges, so it knows what "that" refers to. The voice in turn starts each conversation with the latest messages of the chat.

Ask for a page of Timon ("go to the Kanban", "open the settings") and it opens at once in the tab that holds the conversation, without a click; when the idea is the agent's, the voice asks first and opens it if you say yes.

### Answering the agent's questions by voice

When the agent asks you something during a conversation, or was already waiting when you called, the voice reads its questions one at a time, with their choices. Answer with the name of a choice, its position ("the second one"; "the first and the third" or "I tried all three" when several are allowed), or your own words after "my answer is". The form on screen is ticked as you go, and you can mix voice and mouse.

- Say "repeat", "skip", "go back", "change the second one" or "cancel" at any time.
- Once every question has an answer, the voice reads your answers back. The form is not sent before you say yes.
- An answer that is not clear, such as "the first or the second", "both" when there are three choices, or "all three but the last", is never guessed. It goes to the agent as a message, like anything else you say: the form is [set aside](./missions.md#when-the-agent-waits-for-your-answer). The answers you had already given to its other questions are written under your message, marked as not confirmed.

A permission, a terminal command, a secret or a job plan is never answered by voice. A question you can only answer with a yes or a no (or go and cancel, confirm and refuse) is answered on the screen too, whatever it asks. So is a question that mentions something you cannot take back, such as pushing, merging, publishing, sending, sharing, paying or deleting, whether in the question itself, in one of its choices or in the message above it. The voice says that it waits on the screen, and you decide there. A "yes", a "no", an "OK" or a short order such as "push it" is not passed on to the agent; anything else you say still is.

If the agent cannot take your message yet, the voice says so, and the message goes through as soon as it can.

### Lost connection, other pages and hanging up

If the connection drops while you send a request, Timon checks the conversation without sending the request again. If you see **Delivery not confirmed**, check for a message to the agent or a reply before repeating yourself. A **voice** bubble alone only shows what Timon heard. When Timon refuses a request and says why, you get that reason instead.

If Timon confirms delivery but warns that the reply may not be read aloud, look for the written answer in the conversation. You do not need to ask again.

The conversation goes on when you open another page of Timon or another mission, a plugin's page included. It stays with the agent you called, and the sun stays where it is. If a page can only open by reloading Timon, for instance after an update, Timon asks first: **Stay in the call**, or **Reload** and hang up. In the desktop app, closing the window or quitting during a call asks too: **Stay**, or **Hang up and leave**. If the page also has unsaved changes, the warning about those shows instead. It works the same in the conversation and everywhere else:

- **Move it**: grab it anywhere and drag it. It stays where you let go, and starts there next time.
- **Put it in the cockpit**: drop it on an [empty space of the grid](#the-cockpits-grid). It fills that space whenever the cockpit is open, and goes back to its own place on the other pages. Drag it out to free the space.
- **Resize it**: turn the wheel or pinch on a trackpad while pointing at it, or use two fingers on a touch screen. Its size is kept too.
- **See the controls**: point at it, or tap it. The name of the agent appears next to it, with buttons to mute the microphone, go back to the conversation when it is not on screen, and hang up. They come by themselves when something needs you, and while a dialog covers the sun.
- **With the keyboard**: when it has the focus, the arrow keys move it, and **+** and **−** resize it.

While your microphone is muted, a small crossed-out microphone stays on the edge of the sun. Nothing is shown there while it is on.

You can swap the sun for another look. **Settings → Voice → Calls → Call sphere** shows six styles, yours among them; **See more** shows the others. The previews play a short made-up call, without using your microphone: among Timon's own styles, only yours and the one you point at move, while a plugin's style always does. Timon comes with **Sun**, the default, and eleven animated orbs: **Quantum**, **Bricks**, **Pixels**, **Water light**, **Storm**, **Terminal**, **Planet**, **Radar**, **LED wall**, **Meadow** and **Thermal**. A [plugin](../plugins/call-sphere-style.md) can add more, listed after Timon's own. Everything above works the same with any of them. Your choice is kept for your account, on every device you use, and applies at once, even during a conversation.

The orbs are drawn by your device's graphics chip. Where it cannot draw them (WebGL turned off, for instance), you get the sun, as you do when a plugin's style breaks or its plugin is removed. When your system asks for less motion, the orbs keep still: their look changes when the agent starts working or talking, and their light follows the voices. The orbs are adapted from [OrbKit](https://github.com/zzzzshawn/orbkit) by zzzzshawn, under the MIT licence.

Click the conversation button again, or hang up from the sun's controls, to end the conversation. The microphone is released as soon as it ends. Dictation and a voice conversation never share the microphone: starting a conversation stops a dictation, which keeps what it wrote, and dictation waits for the end of the conversation.

[Notification sounds](notifications.md#sounds) stay off from the moment the conversation connects until it ends, in every tab and window of the same browser, even while your microphone is muted. The notifications themselves still arrive, and the sounds you missed are not played afterwards.

The voice tells you instead when a job started from this conversation is finished, blocked, or waiting for you: "The floating sphere is finished and merged." It waits until nobody is speaking, groups the jobs that end close together into one sentence, and does not repeat what the agent has already told you. If the agent comes back later to a job you have heard about, the voice only says what is new. You hear about a job as a whole, not about its review or its merge. Jobs from your other conversations, and those that ended before the call, are not mentioned. Say "stop telling me" to hear no more of them until the end of the call. To know where the work stands, ask "what is finished?": the agent answers.

During a conversation, only you give the agent its next turn. What its missions, its tasks and other agents send back waits in its inbox, and reaches it within a minute after you hang up. Ask about a result to have the agent read it sooner. The agent is also told to hand long work (code, tests, research) to a mission or a task, so that it stays free to answer you. If it is already in the middle of a turn, your next request still waits for a pause in that work.

Your agent knows which page you are on. Walk through Timon during the call and ask it to rearrange this one: it [proposes a layout for the page on your screen](agent-tools.md#rearranging-your-screen), whatever that page is. The card to apply comes to you over that page; apply it with a tap.

The voice is your agent's: ask who it is, and it gives the agent's name. The work itself is done in writing, and the voice does not claim any it was not told about. Ask what the agent runs on and it names the backend and the model as they were when the conversation opened. The service that hears your microphone is named in the settings, when Timon asks for your agreement, and next to the microphone mark of the sun.

On a phone, the screen stays on during a conversation where the browser allows it. Do not lock it: with the screen locked, the voice may stop reaching the phone, which is what happened when we tried on Android. It can be heard again once the phone is unlocked, and the agent's written answers are in the chat. A call left in the background without a sign ends after 10 minutes, and Timon says so when you come back to a call that ended. Timon also announces the call to the system, with a hang-up button where the phone shows one.

If the voice arrives but the device does not play it, **Turn on sound** appears next to the sun.

:::tip No sound on Android: check the call volume
While the microphone is open, a phone can treat the conversation as a phone call. On Android, **call volume** is often a separate setting from **media volume**: turn it up in the phone's sound settings, or with the volume buttons during the conversation. The sound may also go to a connected Bluetooth or wired headset.
:::

Timon writes in its log (`[call] playback:`) what the player did, how smoothly the sun was drawn, and what kept arriving while the page was off screen, with no word of the conversation.

**Speaking pace** sets how quickly the voice talks: **Calm**, **Normal** (natural and lively, the default) or **Fast**, for its own remarks as well as when it reads the agent's answers. The voice model is asked for that pace when a call opens, so a change applies from the next call, and it follows it more or less closely.

## Remote access

For a server or a VPS, [Remote access to the web interface](../installation/remote-access.md) compares the methods (Tailscale, SSH tunnel, reverse proxy, Cloudflare Tunnel) and lists the ports and firewall rules.

To follow your agents from the Timon app of an iPhone or Android phone, open **Settings → Devices & network → Mobile app**: see [Mobile app](mobile-app.md).

The remote-access panel and WebUI settings show a Tailscale Serve command when Timon manages a known local web listener. The command uses that listener's configured port, regardless of the browser address.

For external hosting, including Docker behind a reverse proxy, the sharing command is withheld because the host-side target is unknown. Verify which local address serves Timon on the host before configuring Tailscale Serve. A port inside a container is not necessarily published on the host. If you switch to Timon's managed web server, reopen the panel to read its current configuration and update your existing Tailscale forwarding rule accordingly.
