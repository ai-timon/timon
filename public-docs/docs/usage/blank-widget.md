---
title: Blank widgets
sidebar_position: 3.6
---

A **blank widget** is an empty card of your cockpit that an agent fills when you ask: a morning report, a table of figures, a trip plan. There is no plugin to build or enable, and the page stays on the card after the conversation ends.

## Add one

1. Open **Customize interface** in the top bar, then **Add widget**, and place **Blank widget** where you want it.
2. Give it a name, for example *Morning report*, and click **Add widget** on the card. The name is how the agent finds it.
3. Ask any of your agents to fill it. The empty card shows a request you can copy, such as *Fill my “Morning report” widget with a summary of my tasks for this week.*

You can have several blank widgets, each with its own page, up to 50 per account.

## Update it

The page is a snapshot: nothing refreshes it on its own. The bottom of the card shows which agent wrote it and when. Ask the same agent again whenever you want a new version; it can start from the page it wrote. To have it done regularly, put the request in a [trigger](triggers.md).

A page belongs to the agent that wrote it. Another agent cannot replace it until you empty the card.

## Rename, empty or delete

Click the pencil at the bottom of the card. When the card is a tab of a stack, use **Edit this widget** in the widget's menu instead.

| Action | What it does |
| --- | --- |
| **Name** | Renames the card. Only you can: an agent never changes the name. |
| **Empty** | Deletes the page. The card stays, and any agent can fill it. |
| **Delete for good** | Deletes the card and its page. The card that adds a widget takes its place. |

Deleting a widget from its own menu only takes it off the cockpit: the page is kept, and the card waits in the **Add widget** window under its name.

## Safety

A page runs in the same isolated frame as [HTML cards in the chat](html-cards.md#safety): it has no network access and cannot reach Timon's interface, your files or your session. It cannot run a command, send a message in your name or ask for an answer.

Only you see your blank widgets. An agent can read and fill them only while it works for your account, and it cannot add, empty or delete one. On an install with several accounts, a member needs access to the **Blank widget** plugin.

## For agents and prompt writers

| Tool | What it does |
| --- | --- |
| `widgets_blank_get` | Without `id`, lists the user's blank widgets: `id`, `title`, `status` (`blank` or `filled`), `author`, `updatedAt` and `writable`. With `id`, reads one, with its `html` when this agent wrote it. |
| `widgets_blank_write` | Fills the widget `id` with a whole HTML page: `html` (up to 512 KiB) or `path`, the absolute path of an `.html` file inside the mission's working folder. |

The page is self-contained: inline `<style>` and `<script>`, pictures as `data:` URLs. Cards are often 300 pixels wide, so use fluid widths and leave the page background unset to match the theme.

| Refusal | Meaning |
| --- | --- |
| `held_by_another_agent` | Another agent filled this widget. The user empties it from the card first. |
| `document_too_large` | The page is over 512 KiB. |
| `not_found` | This account has no such widget, or `path` names no readable file. |
