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
  · <a href="#quick-start">Quick start</a>
  · <a href="https://docs.timon-ai.com/">Docs</a>
  · <a href="https://timon-ai.com/go/discord">Discord</a>
  · <a href="CHANGELOG.md">Changelog</a>
</p>

<p align="center">
  <a href="https://github.com/ai-timon/timon/releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/ai-timon/timon?color=f6c697&amp;labelColor=302933"></a>
  <a href="https://docs.timon-ai.com/installation/requirements"><img alt="Windows, macOS and Linux" src="https://img.shields.io/badge/Windows_%C2%B7_macOS_%C2%B7_Linux-302933"></a>
  <a href="LICENSING.md"><img alt="AGPL-3.0 with a plugin exception" src="https://img.shields.io/badge/license-AGPL--3.0-f6c697?labelColor=302933"></a>
</p>

[![Multichat demo showing nine agents across four projects and a question waiting for your reply](.github/assets/multichat.jpg)](https://timon-ai.com/#workspace)

<p align="center"><sub>Multichat · Nine conversations, four projects, one question waiting for you. <a href="https://timon-ai.com/#workspace">Watch the demos</a></sub></p>

<p align="center">
  <br>
  <img src=".github/profile/nvidia-inception-program-badge.svg" alt="NVIDIA Inception Program" width="104">
  <br><br>
  Timon is a member of NVIDIA Inception.
</p>

## Quick start

[Download a desktop installer](https://github.com/ai-timon/timon/releases/latest) or use the command for your system.

**macOS and Linux**

```bash
curl -fsSL https://timon-ai.com/install.sh | sh
```

**Windows PowerShell**

```powershell
irm https://timon-ai.com/install.ps1 | iex
```

Open Timon, [connect your first AI](https://docs.timon-ai.com/installation/first-run) and pick a project folder. Try a read-only request first.

> Show me how this project is organized, where its tests live and how to run them. Leave the files untouched.

Timon is free for one user. Bring your own AI subscription, API key or [compatible endpoint](https://docs.timon-ai.com/usage/add-a-provider). Your provider's usage charges still apply. [Compare plans](https://timon-ai.com/pricing).

[Install on a server](https://docs.timon-ai.com/installation/headless-server) · [Run from source](GETTING-STARTED.md) · [Troubleshooting](https://docs.timon-ai.com/installation/troubleshooting)

<details>
<summary><strong>Check your setup from a terminal</strong></summary>

```bash
timon doctor
timon backends
```

The first command checks the installation. The second lists the agent backends Timon found.

</details>

## Give your TIMs a job

Each agent is a **TIM** with its own instructions, model, tools and memory. Start with one or [build a team](https://docs.timon-ai.com/usage/agents). Here’s how four TIMs could fix a CSV export.

> CSV exports split a customer’s address into two columns when it contains a comma. Fix it, add a regression test and leave the branch for me to inspect.

<p>
  <img align="left" width="48" src=".github/assets/tims/beige.webp" alt="">
  <strong>Orchestrator</strong><br>
  Turns the report into a plan. You choose the pipeline, models and how to integrate the work.
</p>

<p>
  <img align="left" width="48" src=".github/assets/tims/orange.webp" alt="">
  <strong>Coder</strong><br>
  Reproduces the bug in a Git worktree, adds a failing test and fixes the export.
</p>

<p>
  <img align="left" width="48" src=".github/assets/tims/blue.webp" alt="">
  <strong>Reviewer</strong><br>
  Checks the diff with a second model and asks for a test with quotes in the address.
</p>

<p>
  <img align="left" width="48" src=".github/assets/tims/green.webp" alt="">
  <strong>Merger</strong><br>
  Merges the approved fix into the job branch and leaves it there for you to inspect.
</p>

### Choose how changes land

![The full pipeline sends a Git change through review, merge and optional documentation. Other built-ins can skip review. Tasks can land directly or join a job branch.](public-docs/static/img/diagrams/kanban-pipeline.svg)

The example uses a [custom pipeline](https://docs.timon-ai.com/usage/kanban#custom-pipelines) based on **full**, with **On a branch, kept** selected. You can also add a human approval step or [open a GitHub pull request](https://docs.timon-ai.com/usage/pull-requests).

## When you close the window

With the [background service](https://docs.timon-ai.com/installation/background) running and your machine awake, work continues. Schedule tasks for the night or start a mission from a [webhook or routine](https://docs.timon-ai.com/usage/triggers).

- **A decision needs you.** Open the [web app on your phone](https://docs.timon-ai.com/installation/remote-access) to answer an agent or review a permission request.
- **A provider hits a limit.** Set [fallbacks](https://docs.timon-ai.com/usage/settings#providers-and-fallback-choices) for eligible tasks and choose which model can take over.
- **The next task needs context.** Give your agents access to [local Markdown notes](https://docs.timon-ai.com/usage/brain) and save recurring instructions as memory rules.

## Under the hood

![Desktop, web and CLI connect to the Timon daemon. Cordis plugins manage missions, tasks and tools. Provider profiles connect agents to local programs or remote services.](public-docs/static/img/diagrams/architecture.svg)

The daemon stores conversation history on your machine. If you use a hosted model, [the provider receives the context your agent sends](https://docs.timon-ai.com/usage/privacy).

<details>
<summary><strong>Follow a mission from the first message to the next turn</strong></summary>

![A turn can pause for a question. Your answer resumes it. After the result is saved, another message starts a new turn.](public-docs/static/img/diagrams/mission-lifecycle.svg)

A delegated agent can report its result while its session is still open. [How Timon works](https://docs.timon-ai.com/usage/how-timon-works)

</details>

### Build on Timon

Explore the [Cordis kernel](orchestrator/src/kernel/), [bundled plugins](orchestrator/src/plugins-bundled/) and [client slots](app/src/plugins-client/). The [Marketplace](https://docs.timon-ai.com/usage/plugins-gallery) brings together plugins, MCP connectors and skills.

To build a widget, a provider or a theme, start with the [plugin quickstart](https://docs.timon-ai.com/plugins/quickstart), [examples](examples/) and [SDK](packages/sdk/).

### Contribute

[Contributing guide](CONTRIBUTING.md) · [Translations](CONTRIBUTING-TRANSLATIONS.md) · [Report a bug](https://github.com/ai-timon/timon/issues/new/choose) · [Report a vulnerability privately](SECURITY.md)

Timon uses [AGPL-3.0-only](LICENSE) with a [plugin exception](LICENSING.md). The SDK and examples use MIT. See [trademarks](TRADEMARKS.md), [third-party notices](THIRD_PARTY_NOTICES.md) and the [contributor agreement](CLA.md).

<p align="center">
  <sub>© 2025 NVIDIA, the NVIDIA logo, and NVIDIA Inception are trademarks and/or registered trademarks of NVIDIA Corporation in the U.S. and other countries.</sub>
</p>
