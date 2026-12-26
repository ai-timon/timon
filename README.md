<p align="center">
  <a href="https://timon-ai.com/"><img src=".github/profile/banner.jpg" width="100%" alt="Timon — Ship while you sleep."></a>
</p>

<p align="center">
  <strong>Timon is an open-source workstation for AI coding agents.</strong><br>
  Run Claude Code, Codex, GitHub Copilot, Grok, opencode and Hermes side by side on your machine.
  Choose who writes the code, who reviews it and when to merge.
</p>

<p align="center">
  <a href="https://timon-ai.com/#download"><strong>Download Timon</strong></a>
  · <a href="#features">Features</a>
  · <a href="#quick-start">Quick start</a>
  · <a href="https://docs.timon-ai.com/">Docs</a>
  · <a href="https://timon-ai.com/go/discord">Discord</a>
  · <a href="CHANGELOG.md">Changelog</a>
  · <a href="#write-a-plugin">Write a plugin</a>
  · <a href="https://timon-ai.com/">Website</a>
</p>

<p align="center">
  <a href="https://github.com/ai-timon/timon/releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/ai-timon/timon?color=f6c697&amp;labelColor=302933"></a>
  <a href="https://github.com/ai-timon/timon/releases"><img alt="Downloads" src="https://img.shields.io/github/downloads/ai-timon/timon/total?color=f6c697&amp;labelColor=302933"></a>
  <a href="https://www.star-history.com/#ai-timon/timon&amp;Date"><img alt="Stars" src="https://img.shields.io/github/stars/ai-timon/timon?color=f6c697&amp;labelColor=302933"></a>
  <a href="https://docs.timon-ai.com/installation/requirements"><img alt="Windows, macOS and Linux" src="https://img.shields.io/badge/Windows_%C2%B7_macOS_%C2%B7_Linux-302933"></a>
  <a href="LICENSING.md"><img alt="AGPL-3.0 with a plugin exception" src="https://img.shields.io/badge/license-AGPL--3.0-f6c697?labelColor=302933"></a>
  <a href="https://timon-ai.com/go/discord"><img alt="Join Discord" src="https://img.shields.io/badge/Discord-join-f6c697?logo=discord&amp;labelColor=302933&amp;logoColor=white"></a>
  <a href="https://docs.timon-ai.com/"><img alt="Documentation" src="https://img.shields.io/badge/docs-timon--ai.com-f6c697?labelColor=302933"></a>
</p>

<p align="center"><strong>Works with the AI tools you already use</strong></p>
<p align="center">
  <img alt="Claude Code" title="Claude Code, with your Claude subscription" src=".github/assets/logos/claude.svg" width="32">
  <img alt="Codex" title="Codex, with your ChatGPT subscription" src=".github/assets/logos/codex.svg" width="32">
  <img alt="GitHub Copilot" title="GitHub Copilot CLI" src=".github/assets/logos/copilot.svg" width="32">
  <img alt="Grok" title="Grok CLI" src=".github/assets/logos/grok.svg" width="32">
  <img alt="opencode" title="opencode" src=".github/assets/logos/opencode.svg" width="32">
  <img alt="Pi" title="Pi" src=".github/assets/logos/pi.svg" width="32">
  <img alt="Kimi" title="Kimi" src=".github/assets/logos/kimi.svg" width="32">
  <img alt="Ollama Cloud" title="Ollama Cloud" src=".github/assets/logos/ollama.svg" width="32">
  <img alt="Hermes" title="Hermes Agent, by Nous Research" src=".github/assets/logos/hermes.svg" width="32">
</p>

<p align="center">
  <sub>Use your <a href="https://docs.timon-ai.com/usage/subscription-accounts">CLI subscriptions</a>, connect a <a href="https://docs.timon-ai.com/usage/add-a-provider">compatible endpoint</a> or run a <a href="https://docs.timon-ai.com/usage/local-llm">local model</a>.<br>
  Add agents from the <a href="https://docs.timon-ai.com/plugins/providers#agents-from-the-acp-registry">ACP registry</a> or write a <a href="https://docs.timon-ai.com/plugins/providers">provider plugin</a>.</sub>
</p>

<p align="center">
  <br>
  <img src=".github/profile/nvidia-inception-program-badge.svg" alt="NVIDIA Inception Program" width="104">
  <br><br>
  Timon is a member of NVIDIA Inception.
</p>

## Meet your agent team

Describe the job. The **orchestrator** assigns tasks and flags anything that needs you.
Follow several projects in [Multichat](https://docs.timon-ai.com/usage/missions#several-conversations-side-by-side)
or focus on one conversation in the cockpit.

[![Multichat demo showing nine agents across four projects and a question waiting for your reply](.github/assets/multichat.jpg)](https://timon-ai.com/#workspace)

<p align="center"><sub>Multichat · Nine conversations, four projects, one question waiting for you. <a href="https://timon-ai.com/#workspace">Watch the demos</a></sub></p>

### Give your TIMs a job

Each [TIM](https://docs.timon-ai.com/usage/bots) is an agent with its own instructions, model, tools,
[skills](https://docs.timon-ai.com/usage/agents#skills) and memory. Try a request like this.

> CSV exports split a customer’s address into two columns when it contains a comma. Fix it, add a regression test and leave the branch for me to inspect.

<p>
  <img align="left" width="48" src=".github/assets/tims/beige.webp" alt="">
  <strong>Orchestrator</strong><br>
  Splits the job into tasks and tracks progress against the plan you approve.
</p>

<p>
  <img align="left" width="48" src=".github/assets/tims/orange.webp" alt="">
  <strong>Coder</strong><br>
  Reproduces the bug in a Git worktree, adds a regression test, runs the checks and commits the fix.
</p>

<p>
  <img align="left" width="48" src=".github/assets/tims/blue.webp" alt="">
  <strong>Reviewer</strong><br>
  Reads the diff with another model and asks for a test with quotes in the address.
</p>

<p>
  <img align="left" width="48" src=".github/assets/tims/green.webp" alt="">
  <strong>Merger</strong><br>
  Checks the approved fix and merges it into the job branch for you to inspect.
</p>

A **Researcher** turns findings from the code and the web into a brief.
An **Ops** agent handles dependency updates, cleanup and release notes.

[Build a team](https://docs.timon-ai.com/usage/agents), rename a TIM without changing its role,
define new roles or [import your agents](https://docs.timon-ai.com/usage/import-agents).

## Features

### Plan the work together

Type or [dictate](https://docs.timon-ai.com/usage/voice-dictation) a request.
Choose models and fallbacks for each part on one screen. Approve the plan to dispatch the tasks.

![The orchestrator turns a request into a plan, lets you pick models and dispatches Kanban tasks](.github/assets/features/orchestrator.gif)

<table>
  <tr>
    <td width="50%" valign="top">
      <a href="https://docs.timon-ai.com/usage/kanban"><img alt="A Kanban task moves from code to review to merge" src=".github/assets/features/kanban.gif"></a><br>
      <strong>Code, review, merge</strong><br>
      Work in separate Git worktrees. Let a second model review each diff.
    </td>
    <td width="50%" valign="top">
      <a href="https://docs.timon-ai.com/usage/agents#skills-and-tools"><img alt="An agent asks a question with buttons and requests permission for a command" src=".github/assets/features/approvals.gif"></a><br>
      <strong>You stay in charge</strong><br>
      Answer questions with a click. Review permission requests in chat.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <a href="https://docs.timon-ai.com/usage/triggers"><img alt="A nightly routine and scheduled tasks on the Kanban board" src=".github/assets/features/night.gif"></a><br>
      <strong>Work while you sleep</strong><br>
      Schedule tasks overnight. Start routines from cron, webhooks or events.
    </td>
    <td width="50%" valign="top">
      <a href="https://docs.timon-ai.com/usage/plugins-gallery"><img alt="A widget joins the cockpit, the theme changes and the installed plugins appear" src=".github/assets/features/plugins.gif"></a><br>
      <strong>Make it yours</strong><br>
      Add widgets, themes and signed plugins without a restart.
    </td>
  </tr>
</table>

### Choose how changes land

![The full pipeline sends a Git change through review, merge and optional documentation. Other built-ins can skip review. Tasks can land directly or join a job branch.](public-docs/static/img/diagrams/kanban-pipeline.svg)

For the CSV fix, duplicate **full** and select **On a branch, kept**.
[Customize the pipeline](https://docs.timon-ai.com/usage/kanban#custom-pipelines) to require human approval
or [open a GitHub pull request](https://docs.timon-ai.com/usage/pull-requests).

### Keep track of every mission

Set [permissions](https://docs.timon-ai.com/usage/agents#skills-and-tools) per agent.
On backends with interactive approvals, you can review commands such as `git push` before they run.
Use the [secrets vault](https://docs.timon-ai.com/usage/secrets) to grant access to credentials without pasting them into chat.

![Timon cockpit showing running missions, project tasks and a command waiting for your approval](.github/assets/screen-cockpit.jpg)

- **Memory.** Save rules for future missions and share [local Markdown notes](https://docs.timon-ai.com/usage/brain).
- **Mission history.** Inspect tool calls, switch models mid-conversation or [resume an interrupted session](https://docs.timon-ai.com/usage/missions#what-state-a-mission-is-in).
- **Quota fallbacks.** [Choose a backup model](https://docs.timon-ai.com/usage/settings#providers-and-fallback-choices) for a task or an overnight series. Eligible tasks switch over when the first model hits its limit.
- **Built-in browser.** [Annotate pages](https://docs.timon-ai.com/usage/browser-annotations) or [record a sequence](https://docs.timon-ai.com/usage/browser-recording). Each mission has its own tabs.
- **Voice.** Dictate a prompt and listen to replies hands-free.
- **Access.** Desktop, [web and phone](https://docs.timon-ai.com/installation/remote-access), Telegram, [CLI](https://docs.timon-ai.com/usage/cli) and [remote API](app/src/app/api/remote/openapi.json/route.ts).
- **Background work.** Close the window and the [service](https://docs.timon-ai.com/installation/background) keeps running. Leave the machine awake for overnight tasks.

## Quick start

### Download the desktop app

<p align="center">
  <a href="https://timon-ai.com/go/download/windows"><img alt="Download for Windows x64" src=".github/assets/download-windows.svg" width="220"></a>
  <a href="https://timon-ai.com/go/download/macos"><img alt="Download for Apple silicon" src=".github/assets/download-macos.svg" width="220"></a>
  <a href="https://timon-ai.com/go/download/linux"><img alt="Download the Linux x64 AppImage" src=".github/assets/download-linux.svg" width="220"></a>
</p>

| System | [Requirements](https://docs.timon-ai.com/installation/requirements) | Download above |
| --- | --- | --- |
| [Windows](https://docs.timon-ai.com/installation/windows) | Windows 10+, x64 | Installer |
| [macOS](https://docs.timon-ai.com/installation/macos) | 13.5+, Apple silicon or Intel | Apple silicon DMG |
| [Linux](https://docs.timon-ai.com/installation/linux) | x64 or ARM64, glibc 2.28+ | x64 AppImage |

**[Intel Mac, Linux ARM64 and Debian packages](https://github.com/ai-timon/timon/releases/latest)** are available on the release page.

Desktop packages include Node.js 24. Git enables worktrees. The Windows installer adds Git if missing.

### Install with one command

The installer detects your system and processor, verifies the signed release list and checks the package size and checksum.

**macOS and Linux**

```bash
curl -fsSL https://timon-ai.com/install.sh | sh
```

**Windows PowerShell**

```powershell
irm https://timon-ai.com/install.ps1 | iex
```

### Run your first mission

Open Timon and [connect your first AI](https://docs.timon-ai.com/installation/first-run).
Sign in to a CLI such as `claude`, `codex`, `copilot`, `grok`, `opencode`, `pi`, `hermes-acp` or `agy`.
Check your setup in a terminal.

```bash
timon doctor     # Check the service, backends and paths
timon backends   # List the agent backends Timon found
```

Choose a project folder and send your first TIM a request.

> Show me how this project is organized, where its tests live and how to run them. Leave the files untouched.

### On a server or from source

On a [headless server](https://docs.timon-ai.com/installation/headless-server), the one-command installer
sets up the service. For a manual installation, preview the settings before installing it.

```bash
timon service install --dry-run
timon service install
```

Create your account with `timon init` before setting up [remote access](https://docs.timon-ai.com/installation/remote-access).

**From source.** [Clone and run Timon](GETTING-STARTED.md) on any supported system without the desktop app.

[Installation guide](https://docs.timon-ai.com/installation/overview) · [Updates](https://docs.timon-ai.com/installation/upgrading) · [Troubleshooting](https://docs.timon-ai.com/installation/troubleshooting)

## Free or Pro?

Free is for one person on one machine. Pro adds [accounts, groups and per-user permissions](https://docs.timon-ai.com/usage/multi-user).

| | Free | Pro |
| --- | --- | --- |
| Agents, missions, memory and local notes | Yes | Yes |
| Kanban, Git worktrees, triggers, routines and workflows | Yes | Yes |
| Your CLI subscriptions and quota fallbacks | Yes | Yes |
| Desktop, browser, phone, Telegram and CLI | Yes | Yes |
| Built-in modules and community plugins | Yes | Yes |
| Premium plugins and white labelling | — | Yes |
| Accounts | One | Multiple |
| Support | [Discord community](https://timon-ai.com/go/discord) | Premium |
| Price | Free | [See plans](https://timon-ai.com/pricing) |

[Cloud](https://timon-ai.com/pricing) adds help setting up Pro on your own server.

AI usage is separate. A supported CLI subscription works without an API key.
Metered endpoints follow your provider’s pricing.

## How it fits together

![Desktop, web and CLI connect to the Timon daemon. Cordis plugins manage missions, tasks and tools. Provider profiles connect agents to local programs or remote services.](public-docs/static/img/diagrams/architecture.svg)

The daemon runs under systemd, launchd or Windows Task Scheduler.
The [Cordis kernel](orchestrator/src/kernel/) hosts [bundled plugins](orchestrator/src/plugins-bundled/).
Agents can use [Timon’s MCP tools](https://docs.timon-ai.com/usage/agent-tools) and the MCP servers you connect.

The daemon stores conversation history on your machine. If you use a hosted model, [the provider receives the context your agent sends](https://docs.timon-ai.com/usage/privacy).

<details>
<summary><strong>Follow a mission from the first message to the next turn</strong></summary>

![A turn can pause for a question. Your answer resumes it. After the result is saved, another message starts a new turn.](public-docs/static/img/diagrams/mission-lifecycle.svg)

A delegated agent can report its result while its session is still open. [How Timon works](https://docs.timon-ai.com/usage/how-timon-works)

</details>

**Built with** TypeScript, Node.js (22 or later for development), Cordis, SQLite, Next.js, React, Tailwind CSS and Electron.

## Write a plugin

Create a widget, page, theme, layout, provider or bundle. [Plugins](https://docs.timon-ai.com/plugins/overview)
can run in the daemon, fill [client slots](app/src/plugins-client/) or do both.

1. Copy a [template](examples/) and follow the [quickstart](https://docs.timon-ai.com/plugins/quickstart).
2. Build with [`@timon-ai/sdk`](https://www.npmjs.com/package/@timon-ai/sdk). See the [API reference](https://docs.timon-ai.com/plugins/api-reference), [SDK source](packages/sdk/) and [examples by kind](https://docs.timon-ai.com/plugins/examples).
3. Run `timon plugin check .`, then [sign and publish on npm](https://docs.timon-ai.com/plugins/publishing).

Browse plugins, MCP connectors and skills in the [Marketplace](https://docs.timon-ai.com/usage/plugins-gallery).

## Community

- [Contribute code](CONTRIBUTING.md). Your first pull request asks you to sign the [CLA](CLA.md).
- [Report a bug](https://github.com/ai-timon/timon/issues/new/choose). Include your version, OS, reproduction steps and `timon doctor` output with private information removed.
- [Translate the interface](CONTRIBUTING-TRANSLATIONS.md) by editing language files in a pull request.
- [Report a vulnerability privately](SECURITY.md).
- [Join Discord](https://timon-ai.com/go/discord) for help, plugin discussions and demos.

If Timon saves you time, [star the repository](https://github.com/ai-timon/timon) to help others find it.

<p align="center">
  <a href="https://www.star-history.com/#ai-timon/timon&amp;Date">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/svg?repos=ai-timon/timon&amp;type=Date&amp;theme=dark">
      <img alt="GitHub stars over time for ai-timon/timon" src="https://api.star-history.com/svg?repos=ai-timon/timon&amp;type=Date" width="600">
    </picture>
  </a>
</p>

## License

Timon is free software under the [GNU AGPL v3](LICENSE) (AGPL-3.0-only).
The [plugin exception](LICENSING.md) lets you choose your own licence for a plugin.
The [SDK](packages/sdk/LICENSE) and [examples](examples/LICENSE) use the MIT licence.

The Timon name, logo and mascot are covered separately by the [trademark policy](TRADEMARKS.md).
See [third-party notices](THIRD_PARTY_NOTICES.md) for other components and artwork.

<p align="center">
  <sub>© 2025 NVIDIA, the NVIDIA logo, and NVIDIA Inception are trademarks and/or registered trademarks of NVIDIA Corporation in the U.S. and other countries.</sub>
</p>
