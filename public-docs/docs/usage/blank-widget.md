---
title: Blank widgets
sidebar_position: 3.6
---

A **blank widget** is an empty card of your cockpit that an agent fills when you ask: live figures on your agents' work, a morning report, a trip plan. There is no plugin to build or enable, and the page stays on the card after the conversation ends.

## Add one

1. Open **Customize interface** in the top bar, then **Add widget**, and place **Blank widget** where you want it.
2. Give it a name, for example *Morning report*, and click **Add widget** on the card. The name is how the agent finds it.
3. Ask any of your agents to fill it. The empty card shows a request you can copy, such as *Fill my “Morning report” widget with live figures on my tasks and token usage.*

You can have several blank widgets, each with its own page, up to 50 per account.

## Live figures

A page can show figures that update by themselves, without a reload, without an agent and without spending a token. Ask for them in your request; the agent picks from this list:

| Source | What it holds |
| --- | --- |
| **Missions** | The missions at work and open now, and how many started and failed today |
| **Kanban tasks** | Tasks waiting, in progress, blocked and done today, with the latest titles |
| **Tokens per day** | Tokens of the last 30 days, by day and by provider, for the missions still in your history |
| **Provider quotas** | How much of each subscription window is used, and when it resets |
| Your plugins' sources | Whatever a plugin you installed provides, for example the statistics of a video channel ([Live data for blank widgets](../plugins/data-sources.md)) |

The figures are yours: a widget shows only what your account can see in Timon. They are read while the card is on screen, when something changes and every few seconds to a minute depending on the source.

The card shows the page and nothing else. Its menu (the arrow in its header, or a right click on the header) says **Live** while the sources answer; hover over it for the time of the last value. When a source stops, because its service fails, its plugin is off or you lost access to it, a warning sign appears in the header: hover over it, or select it, to see which source it is and the age of the last value the page still shows.

For a figure no source provides, an agent can send its own values, and send new ones later without writing the page again. Ask for that in a [trigger](triggers.md) or a routine to have it done regularly, by the same agent. The menu then says how old these values are.

## Change the page

Ask the same agent whenever you want another page; it can start from the one it wrote. The menu of the card says which agent that is, and when it wrote the page. A page without live figures is a snapshot.

A page belongs to the agent that wrote it. Another agent cannot replace it until you empty the card.

## Rename, empty or delete

Open the menu of the card, with the arrow in its header or a right click on the header, and choose **Rename or edit**. It is the same in a stack of tabs, an island or a popup.

| Action | What it does |
| --- | --- |
| **Name** | Renames the card. Only you can: an agent never changes the name. |
| **Empty** | Deletes the page. The card stays, and any agent can fill it. |
| **Delete for good** | Deletes the card and its page. The card that adds a widget takes its place. |

Deleting a widget from its own menu only takes it off the cockpit: the page is kept, and the card waits in the **Add widget** window under its name.

## Safety

A page runs in the same isolated frame as [HTML cards in the chat](html-cards.md#safety): it has no network access and cannot reach Timon's interface, your files or your session. It cannot run a command, send a message in your name or ask for an answer. Live figures are handed to it by Timon, one way.

Only you see your blank widgets. An agent can read and fill them only while it works for your account, and it cannot add, empty or delete one. On an install with several accounts, a member needs access to the **Blank widget** plugin.

## For agents and prompt writers

| Tool | What it does |
| --- | --- |
| `widgets_blank_get` | Without `id`, lists the user's blank widgets: `id`, `title`, `status` (`blank` or `filled`), `author`, `updatedAt`, `writable`, the `sources` it shows and `valuesAt`. With `id`, reads one, with its `html` when this agent wrote it. With `sources: true`, lists the live sources: `id`, what each field means, and a made-up sample. |
| `widgets_blank_write` | Fills the widget `id` with a whole HTML page: `html` (up to 512 KiB) or `path`, the absolute path of an `.html` file inside the mission's working folder. `sources` names the live sources the page shows, up to 8. `values`, an object of up to 64 KiB, sends figures of the agent's own; alone, it replaces them and leaves the page as it is. |

The page is self-contained: inline `<style>` and `<script>`, pictures as `data:` URLs. Cards are often 300 pixels wide, so use fluid widths and leave the page background unset to match the theme. A page that scrolls gets Timon's thin scrollbar unless it styles its own.

Draw the figures from `timon.onData`, never write them into the page:

```html
<strong id="waiting">–</strong> tasks waiting
<script>
  timon.onData(function (data) {
    var tasks = data.sources.tasks;   // { status, title, at, value }
    document.getElementById('waiting').textContent = tasks.value ? tasks.value.pending : '–';
    // data.values and data.valuesAt: what the agent sent with `values`
  });
</script>
```

The function is called at once with the last figures, then each time they are read again. `value` is `null` until there is one: show that there is no figure yet, not a zero.

| Refusal | Meaning |
| --- | --- |
| `held_by_another_agent` | Another agent filled this widget. The user empties it from the card first. |
| `document_too_large` | The page is over 512 KiB. |
| `unknown_source` | One of `sources` is not in the list for this account. |
| `not_filled` | `values` alone needs a page first. |
| `not_found` | This account has no such widget, or `path` names no readable file. |
