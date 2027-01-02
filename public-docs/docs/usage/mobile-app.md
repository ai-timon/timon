---
title: "Mobile app: Timon on your phone"
sidebar_label: Mobile app
sidebar_position: 4.86
description: Connect the Timon app of your iPhone or Android phone to this computer with a QR code, through Timon's relay, Tailscale or a relay on your own Cloudflare account. Notifications, remote terminal, disconnecting a phone, and what to check when it does not connect.
---

The **Timon mobile app**, for iPhone and Android, lets you follow your agents and answer them from your phone. Your agents keep running on your computer: the phone reads and drives the Timon installed there, and nothing works while that computer is off or asleep.

It is not the same thing as opening Timon in your phone's browser, which needs no app: see [Remote access to the web interface](../installation/remote-access.md).

Everything is set in **Settings → Devices & network → Mobile app**, in the Timon of that computer. For a server without a screen, open its own interface through its Tailscale address or an SSH tunnel ([Remote access](../installation/remote-access.md)). The address is `?settings=network/mobile-app`. If the tab is missing, the **Mobile app** plugin is turned off or uninstalled (open its card in **Marketplace**) or, with several accounts, your role does not include it: ask an administrator.

:::warning A connected phone acts for you
A phone uses the account that connected it: it can answer permission requests and send work to your agents, and so act on this computer. Connect only your own phones, and [disconnect](#disconnect-a-phone) a lost one at once.
:::

## Turn it on

The **Mobile app** switch is **off by default**, and while it is off Timon contacts no relay and sends no notification about your agents.

1. Open **Settings → Devices & network → Mobile app**.
2. Turn on **Mobile app**.
3. Choose a **Connection**:

| Connection | How the phone reaches this computer | What you need | Choose it when |
|---|---|---|---|
| **Timon relay** | Through a relay run by Timon, which passes on encrypted messages | Nothing to install, no account to create | You want the simplest way. It is the one selected at first |
| **Tailscale** | Directly, on your private network, without a relay | [Tailscale](https://tailscale.com/) on the computer and on the phone, with the same account | You already use Tailscale, or want no relay at all |
| **My Cloudflare** | Through a relay of your own, which Timon sets up on your Cloudflare account | A free Cloudflare account | You want a relay of your own without running a server |

Only an **administrator** turns the switch on or off or changes the connection, signed in to this Timon's own interface: not from a [connected device](connected-devices.md), nor from another computer through [Machines](machines.md). Afterwards, each account whose role includes the **Mobile app** plugin connects its own phones, signed in to that interface too.

No port is opened to the internet, whichever connection you choose. With a relay, this computer makes the connection, outwards.

## Connect a phone

### With Timon relay or My Cloudflare

1. On the computer, under **Your phones**, choose **Connect a phone**. A QR code appears. It works **once** and expires after **5 minutes**.
2. In the app, tap **Scan the QR code**.
3. The phone shows **six digits**. Check the name of the phone on the computer, and type the digits there within 3 minutes. Three wrong attempts cancel the request.

The phone is connected and joins **Your phones**. If your phone shows no digits while the computer asks for them, cancel: another phone scanned the code.

Changing the relay means connecting the phones again, with a new QR code. Scanning again with a phone already listed adds a second line: disconnect the old one.

### With Tailscale

1. Turn Tailscale on, on the computer and on the phone, with the same account.
2. On the computer, under **Your phones**, choose **Connect a phone**. The first time, while the tab says **Not published on your Tailscale network yet**, an administrator then chooses **Make this machine reachable**: Timon publishes its address on your Tailscale network only, never on the internet.
3. A QR code appears.
4. In the app, tap **Scan the QR code**. There are no digits to type: the QR code alone connects the phone, so show it to nobody. **Hide** does not cancel it: it stays valid until the time shown.

The phone joins **Your phones** and, like any other device, also appears in **Settings → Devices & network → [Devices](connected-devices.md)**. If Tailscale is missing, signed out or refuses to publish, see [Make this machine reachable](connected-devices.md#make-this-machine-reachable).

### Set up your own Cloudflare relay

An administrator prepares the relay once, in three steps, without a terminal:

1. **Create a Cloudflare key.** The button opens Cloudflare's page with the right permissions already selected. Change nothing, create the key and copy it.
2. **Paste the key** in Timon, and check the account shown.
3. **Set up the relay.** Timon creates it on your account; the connection you had stays in use until you choose this step. The address of the relay usually takes 1 to 5 minutes to answer, sometimes up to 30: you can close the page, access turns on by itself.

You can choose another connection and come back to **My Cloudflare** later without these steps.

Then connect the phone with the QR code and the six digits, as above. Timon uses the key for this setup only and does not keep it: you can delete it in Cloudflare afterwards.

The sources of that relay are in Timon's repository, under `plugins/mobile-app/relay-worker/`. It accepts this computer only.

If Timon asks for an administrator's consent to reach Cloudflare or the new relay, choose **Allow** in the message: Timon shows what is asked before anything changes.

Later, **Set up the relay again**, under **Connection**, brings these steps back.

### Without a QR code: the server address

If you already open Timon at an HTTPS address ([Remote access](../installation/remote-access.md)), tap **Use the server address** in the app, enter that address without a path, and sign in with your Timon email and password. The address must be reachable from the phone, so keep Tailscale on if it is a Tailscale address.

## What you can do from the phone

- **Conversations**: read them live, write, send photos and files, stop a turn, change the model or the permission mode, pin, archive or delete a conversation.
- **Requests**: answer questions, forms and permission requests.
- **Kanban**: follow the tasks, put a blocked one back in the queue, add and edit ideas.
- **Files**: open the files of an agent's project, read-only.
- **Voice calls** with an agent, when [voice conversations](settings.md#voice-conversation-gpt-live) work on the computer.
- **Plugins**: open the plugins that have a mobile view. **Plugins on your phone**, in the Mobile app tab, lists them and lets you choose which ones to show.
- **Updates**: update the Timon of the computer, if your account may.

Your account's permissions apply, as on the computer. Through a relay, the phone reaches a fixed list of actions only, a message holds about 6 MB of files, and it cannot open the secrets, the accounts or Timon's settings.

### Remote terminal

A terminal on the phone is **off by default**. To allow it, turn on **Remote terminal** next to that phone, in **Your phones**, on the computer. It also needs the built-in terminal to be on and your account to be allowed to open one ([Who can open a terminal](terminal.md#who-can-open-a-terminal)).

The commands run with the rights of the system account that runs Timon, even outside the project. Turning the switch off cuts the phone's access; a command already started may go on.

A phone connected with the Tailscale QR code has no terminal in the app. Sign in with the server address instead, or use a relay. For a phone signed in with the server address, keep the app open on it, and compare the number shown next to it on the computer (**No. 123456**) with the one in the app's settings: allow the terminal only if they are the same.

### Notifications on your phone

Turn on the alerts in the **app's** settings, and allow notifications when the phone asks. The phone then appears under **Notifications** in the Mobile app tab, with the result of the last one sent, a **Test** button and a **Remove** button, which stops notifying that phone. Disconnecting a phone from this tab stops its notifications too, except for a phone registered by an older version of Timon: use **Remove** for that one. Revoking the phone in [Devices](connected-devices.md) alone does not stop them: use **Remove** if you already did. While the switch is off, nothing about your agents is sent.

Timon notifies the phone when an agent **asks you a question** and when it **finishes a reply** in a conversation of yours or a scheduled one. The work Timon starts by itself, such as its checks or a task that wakes an agent up, sends no reply notification unless you wrote in that conversation. The notification never holds the text of the conversation. The other cards of the [notification centre](notifications.md), permission requests included, are not sent to the app.

These notifications are separate from the [push notifications](notifications.md#push-notifications) of the web interface, which you turn on in each browser.

### What this version does not do

**Dictation on the computer** is not available from the phone: the app says so and offers the dictation of the phone, which works as usual. [Dictation in Timon itself](voice-dictation.md) is unchanged.

## Disconnect a phone

- **On the computer**: **Settings → Devices & network → Mobile app → Your phones → Disconnect**. You see the phones of your account; an administrator also sees the others', except phones signed in with the server address, which only their own account sees. To use the phone again, scan a new QR code.
- **On the phone**: **Sign out**, in the app's settings.
- **A phone signed in with the server address**: use **Sign out** on that phone.

**Turning the Mobile app switch off** closes the relay: the phones that use it can no longer reach the computer, but stay paired and come back when you turn it on again. It does **not** cut a phone connected through Tailscale or the server address, which talks to Timon directly: disconnect it, or sign it out on the phone.

A phone that has not used the relay for 30 days leaves **Your phones** by itself; to use it again, scan a new QR code. The time when the switch or the computer was off does not count. Its line in [Devices](connected-devices.md) stays until it expires there: revoke it if the phone is no longer yours.

## When the phone does not connect

Check first that the computer is on, awake and online, that Timon runs on it, and that the **Mobile app** switch is on. Then look for the message:

**On the computer**, in the Mobile app tab:

| Message | What it means | What to do |
|---|---|---|
| The relay is not answering | The computer cannot reach the relay: network down, computer just woken up, or relay stopped | Check the computer's connection. Timon keeps trying on its own; **Try again** skips the wait |
| Bringing the relay online, This is taking longer than usual | The Cloudflare relay you just set up is not visible everywhere yet | Wait, up to 30 minutes. You can close the page. After that, **Set up the relay again** |
| Timon cannot find the relay address | This computer has no network or its DNS does not answer; or the address of the relay is brand new | Check the computer's connection first. A brand-new address can take up to 30 minutes |
| Timon needs an administrator's consent to reach this relay | Timon refuses a plugin the addresses nobody allowed | An administrator chooses **Allow**, in the message |
| Connect a phone from this computer itself | You opened this Timon from another machine or a connected device | Open this Timon's own interface: on the computer that runs it, at its Tailscale address or through an SSH tunnel |
| Another machine is using the same identity | Two computers hold a copy of the same Timon folder, and only one may use the relay | Turn **Mobile app** off on the other one, then **Try again** |
| This relay does not accept this machine | Your own relay was set up for another identity | Under **Connection**, open **Set up the relay again** |
| Timon can no longer read the key that protects this machine's identity | The secrets vault can no longer open the key that identifies this computer. Nothing was erased | **Try again** first. If nothing changes, an administrator chooses **Start over**: it creates a new identity and disconnects the phones paired through a relay, which scan a new QR code. Set up **My Cloudflare** again if you use it |
| Time is up, or wrong digits three times | The QR code or the digits expired, or the request was cancelled | Show a new QR code |
| The phone did not finish connecting | The phone lost its connection before the end, and its access was removed | Keep the app open and show a new QR code |
| Paired through a relay that is not in use, next to a phone | The connection was changed after that phone was connected | Disconnect the phone and scan a new QR code, or go back to the former connection |
| Twenty phones are already connected | That is the limit of a relay connection | Disconnect one |
| Cloudflare refused this key | The key is incomplete, expired or lacks a permission | Create a new one from Timon's button, without changing its permissions. The other messages about Cloudflare say what to do |
| Timon could not keep this machine's key in its vault | The secrets vault is off or cannot be opened, so this computer has no identity yet | Make **Settings → Security & data → Vault** work again, then choose **Try again**. A relay already in use starts again by itself within a minute; if you were setting up **My Cloudflare**, finish its steps |
| The relay's address now leads to a private network | The name of the relay now gives an address of a local network, which Timon refuses | Check the DNS of this computer's network: a filter may be answering in place of the relay |
| The relay refused this machine | The relay could not verify this computer | Under **Connection**, open **Set up the relay again** |

**On the phone**, in the app:

| Message | What it means | What to do |
|---|---|---|
| Your computer isn't responding | The computer is off or asleep, Timon is stopped, the switch is off, or this phone was disconnected | Check these four points on the computer. If the phone was disconnected, or after **Start over**, **Sign out** in the app, then scan a new QR code |
| This QR code has expired or was already used | A QR code works once, for 5 minutes | Show a new one |
| This isn't a Timon QR code | The camera read another code | Scan the one of the Mobile app tab |
| Timon can't be reached. Turn on Tailscale on this phone | Tailscale is off on the phone, or signed in to another account | Turn it on, with the computer's account |
| Update the app | The app and Timon are too far apart | Update both |

Some versions of the app still call the Mobile app tab **Phone**, and its plugin **Remote phone**: they mean **Settings → Devices & network → Mobile app**.

**If you used the Remote phone plugin**, this tab replaces it and nothing carries over: turn the switch on, choose the connection, then **Sign out** on each phone and scan a new QR code. Revoke the former phones in [Devices](connected-devices.md), and remove the old copy with `timon plugin remove timon-plugin-remote-phone`.

**No notification arrives**: use **Test**. If the test is accepted but nothing shows, allow the notifications of the app in the phone's settings. If the phone is not in the list, turn the alerts off then on again in the app.

## What the relay sees

Messages, files, the six digits and the phone's access to Timon are **encrypted end to end**, between the phone and the computer. The relay passes them on and cannot read them. This protocol has not been audited by a third party.

| | A relay | Tailscale |
|---|---|---|
| Your conversations and files | Encrypted: the relay cannot read them | No relay of Timon's; encrypted by Tailscale between your devices |
| What it does see | The IP addresses of the phone and of the computer, when they talk, how much they exchange, and technical identifiers | Nothing goes through a Timon relay |
| What it can do | Delay or cut the connection | - |

**Notifications take another road**, with every connection: Expo, then Apple or Google, which deliver them to the phone. They receive the kind of notification (a question, a reply), technical identifiers of the agent and the conversation and, if your phone knows several Timons, the name of this one. Never the text of a message. With the alerts off in the app, nothing goes there.

## What an agent can do

An agent can explain this page and take you to the right place. The rest is yours.

| An agent can | An agent cannot |
|---|---|
| Read this page with `docs_search` and `docs_read` | Turn the switch on or off, or change the connection |
| Propose to open the **Mobile app** tab, with `ui_navigate` (path `/settings`, parameter `section` set to `mobile-app`) | Open it without your click |
| Tell you which message means what, from the tables above | Read the state of this tab, or the list of your phones |
| Reach you on the phone by asking a question: with the alerts on, it sends a notification | Connect a phone, type the six digits, allow the remote terminal or disconnect a phone |

`ui_navigate` shows a card in the conversation, and nothing moves until you click **Go there** (see [Taking you to a page](agent-tools.md#taking-you-to-a-page)). Turning access on, pairing a phone and typing the digits are a person's gestures: Timon refuses them to an agent, on the command line too. The one exception is an agent you gave **Full access** to Timon's own windows, which can click whatever you can ([Let agents see and guide in Timon](computer-use.md#let-agents-see-and-guide-in-timon)).

Never send the QR code, its link, the six digits or a Cloudflare key to an agent: none of them needs it.
