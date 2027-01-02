---
title: Floo
sidebar_position: 12.6
---

The **Floo** plugin gives Timon's agents the tools of [Floo](https://getfloo.com), the platform where agents build and run production web apps: hosting, Postgres, auth, scheduled jobs and storage, all managed through Floo's MCP server. With it, an agent in Timon can create an app on Floo, deploy it, give it a database and sign-in, schedule its jobs and read its logs, the same way it would use any other tool provider in Timon.

Floo offers a 7-day free trial.

## Connect Floo

1. Install the plugin: it does not ship with Timon. From a checkout of this repository, run `timon plugin add ./plugins/floo`, then enable **Floo** from the **Plugins** page.
2. Get a Floo API key from your Floo account (the key other tools keep in the `FLOO_KEY` environment variable).
3. In the plugin's settings, set **Floo API key**. The plugin then registers the Floo MCP server with Timon:

   | Field | Value |
   |---|---|
   | Server | `floo` |
   | Transport | Streamable HTTP |
   | Address | `https://api.getfloo.com/mcp` |
   | Authentication | `Authorization: Bearer <your Floo API key>` |

4. Ask an agent to do something on Floo, for example to create and deploy a small web app. The agent reaches Floo's 40 tools through Timon's MCP relay, which adds the key: the key itself is never shown to the agent, and it never appears in a message or a log.

To change the key, set the new one in the plugin settings; the registration refreshes the next time Timon loads the plugin.

## Prefer OAuth?

Floo's MCP server also accepts OAuth. Instead of this plugin, add `https://api.getfloo.com/mcp` by hand as a remote server on the **/mcp** page and sign in there. Do not do both: one `floo` server is enough.

## What agents can do with it

Everything Floo exposes over MCP: create and deploy apps, provision Postgres, configure sign-in for people and agents, set environment variables and secrets, schedule jobs, store files and read logs. Floo's own guide to the server is at [getfloo.com/docs/guides/mcp](https://getfloo.com/docs/guides/mcp).
