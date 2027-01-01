# YouTube channel statistics (template)

A starting point for a plugin that feeds the blank widgets of the cockpit with
live figures from outside Timon, through `ctx.dataSources` (API 44). Read
`lib/index.js` (about 60 lines), copy the folder, change the manifest `id`, the
host and the settings, then adapt `readChannel`. There is no build.

1. Install it: `timon plugin add ./examples/plugin-data-source` from the
   repository root, in developer mode. The install sheet asks to open
   `www.googleapis.com` to this plugin alone.
2. In the plugin's settings, enter the channel ID and a YouTube Data API key.
3. Ask an agent: *Fill my "Channel" widget with my YouTube statistics.* It finds
   `example-data-source/channel` in the list of sources, next to Timon's own.

The page then follows by itself: Timon calls `read` while the widget is on
screen, checks the value with `schema` and hands it to the page. No agent runs
and no token is spent.

- **The key stays in the plugin.** The page and the agent only get what `read`
  returns.
- **A failure keeps the last value.** Throw when the service does not answer:
  the card names the source and gives the age of the figure it still shows. The
  message of the error goes to the daemon's log, never to the page, so it may
  help whoever runs Timon, but it must not carry a secret.
- **`sample` is made up.** Agents read it to write the page. Never put a real
  figure there.
- **A service that pushes** (a webhook, a socket) calls `changed()` on the handle
  `register` returns, and the value is read again without waiting.

`data-source.test.mjs` runs the whole plugin against a made-up answer, without
network or key.
