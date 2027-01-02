---
title: Control another computer
sidebar_position: 3.5
---

An agent does not have to run on the computer it controls. A typical setup: the agent lives on a server (a VPS that works around the clock) and drives the screen of your Mac. [Computer use](computer-use.md) needs the Timon **desktop app** on the computer that owns the screen; this page explains how to aim an agent running on another machine at it.

Two Timon daemons are involved. This page calls them:

- the **agent's daemon**: the one where the agent runs (the VPS);
- the **host**: the computer with the screen and the Timon desktop app (the Mac).

## How it works, and why it is safe

The host opens the connection, never the agent's daemon. You pair the agent's daemon into the host's fleet of [machines](machines.md); the host then keeps a channel open to it, **only if you turned on sharing for that machine**. The agent's daemon never connects to the host: it only leaves commands in a queue, and the host picks them up, one at a time, and runs them under its own rules. The host needs no open port and no address reachable from the internet.

**Both sides must agree.** This is the double consent:

1. **On the agent's daemon**, a person points the agent at the host and gives it a [level](computer-use.md#choose-what-the-agent-may-do): **Read**, or **Read and write**. An agent set to **Read** changes nothing on the host either.
2. **On the host**, a person turns on sharing for that machine and chooses which agents may control this computer, and in which applications and mode.

Neither side can widen what the other allows. Only a person can change either one: an agent cannot, whatever its account holds.

### Choose the applications on the host

The host keeps its own list for each agent of the other machine, in that machine's **Computer sharing** settings. The list alone decides which applications the agent reaches: its level covers the whole computer, so it narrows nothing on that side.

- **Listed applications**: the agent drives these only, each in the mode you choose. Name an application by its name, its executable or its bundle identifier, case apart.
- **All applications**: the agent drives every application of this computer except the ones in the exclusion list, which starts with password managers, terminals and Timon itself. Turn it on only for an agent you trust: it can reach whatever is open on this computer, including windows you forgot about.

Password managers and Timon's own windows stay off limits whatever the list says.

| | Foreground | Free pointer | Background |
|---|---|---|---|
| What the agent uses | Screenshots, mouse, keyboard, and accessibility | Captures of the application's window, clicks and keys sent to that window, and accessibility | Accessibility only (`computer_a11y_tree`, `computer_a11y_action`) |
| The host's screen, mouse and keyboard | The agent takes them | Stay yours: the agent has its own pointer | Stay yours: you can keep working |
| `focus_window` and `open_app` | Allowed | Allowed without bringing the window to the front | Refused (`computer_background_only`) |
| Needs | Nothing | [Cua Driver](computer-use.md#use-cua-driver-as-the-engine) on the host, and an application that takes clicks and keys sent to its window | An application whose controls the system describes: most native ones, not games or canvas applications |

With the free pointer, using the real screen, pointer or keyboard for that application is refused (`computer_virtual_only`). Without Cua Driver, the agent gets `computer_virtual_input_unsupported` and stops: it never falls back to your real pointer.

### Actions that need a rule

The person who chose the agent's level is not always in front of the host, so a shared computer stays stricter than the agent's own. Without an [action rule](computer-use.md#set-action-rules) on the agent's daemon:

- clicks, double-clicks, drags and accessibility actions such as pressing a button or setting a value are refused; accessibility focus and scrolling into view are allowed;
- Space, Enter, Delete, arrow keys, common shortcuts such as Ctrl+S, and text that presses one of them ask for a one-time confirmation in the agent's conversation, and are refused when nobody is there;
- Tab and Shift+Tab are allowed, other shortcuts are refused.

The [stop switch](computer-use.md#stop-it-at-any-time), the banner and the action journal work on the host as they do for a local agent.

## Set it up

You need the Machines plugin on the host, and an [account](multi-user.md) that owns both ends: the account that pairs the machine is the one that sets up the agent.

1. **On the agent's daemon**, open **Settings → Devices & network → Devices** and choose **Authorize a new device**: a one-time code appears, valid 5 minutes (from a terminal on that machine: `timon device pair`). The daemon must be reachable over HTTPS from the host: see [Machines](machines.md#add-a-machine) and [Run Timon on a headless server](../installation/headless-server.md).
2. **On the host**, open **Settings → Devices & network → Machines** → **Add a machine**, and enter the agent's daemon address and the code. The host now holds a device token for the agent's daemon.
3. **On the host**, open that machine's **Computer sharing** settings, turn on **Share this computer with this machine**, and add the agents that may control it, each with the applications they may use and their mode (foreground or background). A change applies to the next command, no restart needed. Turning sharing off closes the channel.
4. **On the agent's daemon**, open the agent's settings, choose its **Computer use** level, and choose the host next to **Control**. The host's device appears in the list once it has connected.

Keep the Timon desktop app open on the host: it is what clicks and types. The host announces itself to the agent's daemon every 15 seconds and shows as connected in the agent's settings.

## What the agent sees

The agent uses the same tools as for a local computer: nothing changes in how it works. Its commands go to the host, and the answer comes back the same way.

When the host cannot be reached, the agent gets a clear error instead of a silent wait:

| Error | Meaning |
|---|---|
| `computer_host_offline` (HTTP 503) | The host has not announced itself for 45 seconds. The message names the computer: open Timon on it and turn on sharing with this machine. |
| `computer_remote_not_allowed` (403) | The host's person has not allowed this agent. The message names the agent and the machine. |
| `computer_read_only` (403) | The agent's level is **Read**: it may look, not act. |
| `computer_action_denied` (403) | The action [needs a rule](#actions-that-need-a-rule), or a rule refuses it. |
| `computer_app_not_allowed` (403) | The application is not on the host's list for this agent. |
| `computer_background_only` (403) | The host allows the application in the background only. |
| `computer_stopped` (409) | The host's person stopped computer use. Only a person on the host resumes it. |
| `computer_screen_locked` (409) | The host's screen is locked, asleep or taken by another user's session. The agent stops and warns; the host's person unlocks it. |
| `computer_host_timeout` (504) | The host did not answer within 35 seconds. |

An agent that runs on a machine with no desktop, and has no target computer set, is told where it runs, which computers already share with that machine, and the two settings that aim it at one (sharing on the other computer, the target in the agent's settings); it is asked to request the user's help rather than install anything elsewhere. The agent's computer-use card shows the same explanation, with a one-click **Control** button for a computer that already shares. When a host has no entry for the agent yet, a request appears on that computer and the agent's error says so.

## Stop, resume and the journal

- **Stop** from the host (banner, shortcut or button) refuses every command of every agent, local or remote, until a person resumes it on the host.
- **Resume** is only ever done **on the host**. No remote command can resume, set up the system permissions or restart the app.
- **Journal**: each command is journaled on **both** sides. The host's journal names the machine the command came from and the remote agent. Neither keeps the text typed (only its length) or a screenshot.

## Limits

- A command delivered at the very moment the host's connection closes is lost: the agent gets `computer_host_timeout` after 35 seconds and can try again.
- The host runs one command at a time per agent daemon; commands wait in order.
- The queue and the list of hosts live in the agent's daemon's memory: after it restarts, hosts reappear within 15 seconds.
- Screenshots from an updated host contain only the selected application window. [Action rules](computer-use.md#set-action-rules) are configured on the daemon running the agent. The host still applies its own sharing and application permissions.
- The same cautions as for a local agent apply, and more so: the agent acts with your accounts on a computer you may not be looking at. Share the host only with the agents you trust, in the applications they need, and keep the background mode for applications that have a rich accessibility tree.

## Security

- **The host opens the channel and decides.** The agent's daemon has no way into the host, and a host that is not shared answers nothing.
- The channel accepts only the host's **device token**: a person's session, an agent's token and an anonymous caller are refused.
- Revoking the host's device on the agent's daemon (**Settings → Devices & network → Devices**) or removing the machine from the host's fleet cuts the channel at once.
- Pair over HTTPS only, and treat a pairing code like a password: see [Connected devices](connected-devices.md#keep-it-safe).
