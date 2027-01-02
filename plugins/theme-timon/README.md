# Timon theme

Built-in Timon plugin, written on the public plugin contract only: the brand
palette in dark and light, as a `theme` plugin (`docs/PLUGINS.md`).

Built in and enabled by default (`orchestrator/builtin-plugins.json`). It is
the theme of every account made from version 0.1.7 on; an account that
existed before keeps the theme it had. Pick it in Settings → Interface → Appearance.

- Dark: the website's night (`#16131a`), peach champagne primary, warm ivory text.
- Light: a beige canvas and frame with white cards, menus, dialogs and fields, a
  copper apricot primary, obsidian text. `--field`, `--panel` and `--sheet` are
  what turn the tinted boxes, fields and large windows of the app; a theme that
  leaves them unset keeps the app's own tints.
- The bands stacked above the message field have named fills, `--tray-tab`,
  `--tray-1` and `--tray-2`; a theme that leaves them unset gets fills derived
  from its own page colour. A theme that sets them does so in both schemes.
- Two very light glows on the page background.

Being a package, it reloads hot: change `lib/client.js` and the open windows
repaint without a rebuild. The app keeps a copy of the tokens for the first
paint (`app/src/plugins-client/theme-timon-floor.ts`); a test keeps it equal.
