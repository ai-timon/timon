# Floo

Registers [Floo](https://getfloo.com)'s remote MCP server as a built-in tool
provider in Timon. Floo lets you build and run production web apps with your
agent: hosting, Postgres, auth, scheduled jobs and storage, managed through
MCP. Once this plugin is installed, Timon's agents can call Floo's 40 tools
to create, deploy and operate apps on Floo.

This package is standalone: it uses only the public plugin SDK (`apiVersion`
23) and imports nothing from Timon's daemon or app. It is not preinstalled.

## Install

```sh
timon plugin add ./plugins/floo
```

The package includes its compiled `lib/` files; installing it builds nothing.
User documentation: `public-docs/docs/usage/floo.md`.

## Setup

Set the plugin's **Floo API key** setting (the key you keep in the
`FLOO_KEY` environment variable elsewhere) in the plugin settings. On load,
and again whenever you call `POST /register` on the plugin's routes, the
plugin declares the server through `ctx.mcpServers.put`:

| Field | Value |
|---|---|
| Server id | `floo` |
| Transport | `http` (Streamable HTTP) |
| URL | `https://api.getfloo.com/mcp` |
| Header | `Authorization: Bearer <your Floo API key>` |

The daemon's MCP relay hands the header on, so the key never reaches an
agent. `GET /status` on the plugin's routes reports whether the server is
registered and whether a key is configured, never the key itself.

Floo also supports OAuth: if you prefer it, skip this plugin and add the
same URL by hand on Timon's /mcp page, then sign in there.

## What it uses from the SDK

| Piece | API | Permission |
|---|---|---|
| The `floo` MCP server declaration (remote Streamable HTTP, bearer header) | `ctx.mcpServers.put` | `mcp-servers:write` |
| Registration state for the `/status` route | `ctx.mcpServers.get` | `mcp-servers:read` |
| The Floo API key, stored as a secret plugin setting | `ctx.settings.get` | `settings` |

No new npm dependency, no outbound call from the plugin itself: Timon's
daemon connects to Floo, through its relay, when an agent uses the tools.

Floo offers a 7-day free trial. Floo's own guide to this server:
https://getfloo.com/docs/guides/mcp
