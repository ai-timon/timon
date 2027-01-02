/**
 * Floo — host half.
 *
 * Registers Floo's remote MCP server as a built-in tool provider, the same
 * way `agent-import` declares imported servers: one `ctx.mcpServers.put` of
 * an `http` transport. Timon's agents then reach Floo's 40 tools (hosting,
 * Postgres, auth, scheduled jobs and storage for production web apps)
 * through the daemon's relay, which is what hands the bearer key on: the
 * key itself never reaches an agent.
 *
 * The key is this plugin's `apiKey` secret setting (the user's Floo API
 * key, conventionally held in the `FLOO_KEY` environment variable). Floo
 * also accepts OAuth; a user who prefers it can add the same server by
 * hand on the /mcp page instead of installing this plugin.
 */
export const name = 'floo'

const SERVER_ID = 'floo'
const FLOO_MCP_URL = 'https://api.getfloo.com/mcp'
const FLOO_DESCRIPTION =
  'Floo - build and run production web apps with your agent: hosting, Postgres, auth, scheduled jobs and storage, managed through MCP.'

/** The configured key, or '' when none is set yet. Never logged. */
function apiKeyOf(ctx) {
  const value = ctx.settings.get('apiKey')
  return typeof value === 'string' ? value.trim() : ''
}

/**
 * Declares (or refreshes) the `floo` MCP server for this plugin.
 * `put` is idempotent, so calling it again after the key changes is how
 * the stored header is replaced.
 *
 * @param {import('@timon-ai/sdk').PluginContext} ctx
 * @returns {Promise<{ registered: true, authenticated: boolean }>}
 */
async function registerFloo(ctx) {
  const apiKey = apiKeyOf(ctx)
  await ctx.mcpServers.put(SERVER_ID, {
    name: 'Floo',
    description: FLOO_DESCRIPTION,
    transport: {
      type: 'http',
      url: FLOO_MCP_URL,
      // No key, no header: Floo then answers through its OAuth flow, and
      // the server still shows up in the list so the state is visible.
      ...(apiKey ? { headers: { Authorization: `Bearer ${apiKey}` } } : {}),
    },
  })
  return { registered: true, authenticated: apiKey !== '' }
}

/** @param {import('@timon-ai/sdk').PluginContext} ctx */
export function apply(ctx) {
  // Fire and forget: a Floo outage or a refused declaration must never
  // keep the plugin (or the daemon) from loading. The state stays
  // readable, and re-registering stays possible, through the routes.
  registerFloo(ctx)
    .then(({ authenticated }) =>
      ctx.log.info(
        authenticated
          ? 'floo: registered the Floo MCP server with the configured API key'
          : 'floo: registered the Floo MCP server without an API key (set one in the plugin settings)',
      ),
    )
    .catch((error) => ctx.log.warn(`floo: could not register the Floo MCP server: ${error.message}`))

  const router = ctx.router()

  // Whether the server is declared, and whether a key is configured.
  // The key's value is never part of the answer.
  router.get('/status', async (_request, response) => {
    const existing = await ctx.mcpServers.get(SERVER_ID)
    response.json({
      registered: existing !== undefined,
      authenticated: apiKeyOf(ctx) !== '',
      url: FLOO_MCP_URL,
    })
  })

  // Re-declare after the key is set or rotated in the plugin settings.
  router.post('/register', async (_request, response) => {
    try {
      response.json(await registerFloo(ctx))
    } catch (error) {
      response.status(502).json({ error: `Could not register the Floo MCP server: ${error.message}` })
    }
  })
}
