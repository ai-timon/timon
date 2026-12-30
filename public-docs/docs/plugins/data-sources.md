---
title: Live data for blank widgets
sidebar_position: 12.7
---

A [blank widget](../usage/blank-widget.md) shows a page an agent wrote, fed with live figures. Timon provides its own: missions, Kanban tasks, tokens per day, provider quotas. Your plugin can add others, from an HTTP API, an MCP server, a database or anything else it can read: the statistics of a video channel, the sales of a shop, the temperature of a room.

An agent finds your source in the same list as Timon's and draws a page for it. From then on, no agent runs: Timon asks your plugin for the value while the widget is on screen and hands it to the page. Requires **API 44** and the **`data-sources:provide`** permission.

```json
{
  "timon": {
    "apiVersion": 44,
    "permissions": ["data-sources:provide", "settings", "http:outbound"],
    "http": { "hosts": [{ "host": "api.example.com", "why": "Reads the shop's sales." }] }
  }
}
```

`data-sources:provide` only lets you offer figures. Reaching the network or a secret takes its own permission, as for any plugin ([Permissions](permissions.md), [Secrets](secrets.md)).

## Register a source

Call `ctx.dataSources.register` from `apply`:

```js
const handle = ctx.dataSources.register({
  id: 'sales',
  title: 'Shop sales',
  description: 'Sales of the current day: `orders`, `revenue` in euros, `currency`.',
  sample: { orders: 12, revenue: 480.5, currency: 'EUR' },
  schema: salesSchema,
  refreshSeconds: 120,
  async read({ ownerUserId, signal }) {
    const response = await ctx.fetch('https://api.example.com/sales/today', {
      signal,
      headers: { authorization: `Bearer ${ctx.settings.get('apiKey')}` },
    })
    if (!response.ok) throw new Error(`the shop answered ${response.status}`)
    return response.json()
  },
})
```

| Field | Rule |
| --- | --- |
| `id` | Lowercase letters, digits and `-`, 1 to 40, starting with a letter. A widget names it `<plugin id>/<id>`. |
| `title` | One line, up to 80 characters. The card shows it when the source stops answering. |
| `description` | Up to 1,000 characters, for the agent that writes the page: what each field holds, and its unit. |
| `sample` | A **made-up** value of the same shape, up to 4 KiB, that passes `schema`. Agents see it before anyone's figures. |
| `schema` | An object with `parse(value)`, such as a Zod schema. It returns the value to show, or throws to refuse it. |
| `refreshSeconds` | 10 to 3,600, 60 by default. Take the interval the service can bear: it applies to each account. |
| `read` | Returns the current value: JSON, up to 64 KiB and 10 levels deep. |

A plugin registers up to 16 sources. An invalid definition, or an `id` already taken, throws.

## What `read` must do

- **Answer for one account.** `ownerUserId` is the account whose widget shows the figure. Return what this person may see and nothing else. `read` runs outside any request, so `ctx.user()` is `undefined`: `ownerUserId` is the only identity you have.
- **Throw when you do not know.** Never return a zero, an old value or a guess in place of a figure you could not read. Timon keeps the last good value and says how old it is.
- **Stop with `signal`.** It is aborted after 15 seconds and when your plugin unloads.
- **Keep secrets out of the value.** The page of a widget is written by an agent. Values of the vault are masked before they leave, but a key you hold elsewhere is yours to protect.

Timon calls `read` only while a widget that uses the source is on screen, one call at a time per account, and shares the value between that account's widgets.

## Say that a value changed

When the service pushes to you (a [webhook](webhooks.md), a socket), do not wait for the interval:

```js
handle.changed(ownerUserId) // this account's widgets
handle.changed()            // every account's
```

The value is read again at once by the widgets on screen. Calls are grouped: at most one read every 2 seconds.

`handle.dispose()` withdraws the source. Timon does it when your plugin unloads.

## What the person sees

| State | When | On the card |
| --- | --- | --- |
| `live` | The last read succeeded | **Live** |
| `waiting` | The first value is on its way | **Getting the first values…** |
| `failing` | `read` threw, timed out, or `schema` refused the value | The title of the source, and the age of the last value |
| `off` | Your plugin is off or was removed | The same, with the reason |
| `denied` | The account may not use your plugin | The title of the source, and no value |

The message of an error goes to the daemon's log, never to the card or to the agent. Write it for the person who runs Timon, without a secret in it.

An account sees your sources when it may use your plugin. Losing that access takes the values off its widgets.

## In the page

The page has no network. It receives every value through `timon.onData`:

```html
<strong id="orders">–</strong> orders
<script>
  timon.onData(function (data) {
    var sales = data.sources['acme-shop/sales'];
    document.getElementById('orders').textContent = sales.value ? sales.value.orders : '–';
  });
</script>
```

The function is called at once with the last values, then each time they are read again. Each source is `{ status, title, at, value }`; `at` is when the value was read, in milliseconds, and `value` is `null` until there is one.

The [`plugin-data-source` example](examples.md#data-source) reads the statistics of a YouTube channel this way, with its test.
