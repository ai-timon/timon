# Blank widget

Official Timon package: an empty card a person adds to their cockpit, and an
agent fills with a self-contained HTML page when asked.

It ships with Timon and can be removed like any plugin. Its widgets are kept in
its own database: they come back with it.

- `src/index.ts`, `src/routes.ts`, `src/store.ts`: the widgets, under
  `/api/plugins/blank-widget`, and who may read or write one.
- `lib/migrations/`: the database. Written by hand, unlike the rest of `lib/`.
- `src/client.tsx`, `src/card.tsx`: the card. The page is shown by the app's own
  sandboxed frame (`SandboxedDocument`), the one of `ui_render`.

The agents' side is `orchestrator/bin/mcp-tools-blank-widgets.mjs`
(`widgets_blank_get`, `widgets_blank_write`).

It is built on the system API (`ctx.timon`), which only packages signed by Timon
receive: do not start a plugin of yours from it, see `examples/`.

`npm run build` writes `lib/`, which is committed. `npm run typecheck` checks
the sources.
