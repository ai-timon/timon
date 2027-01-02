import type { PluginContext } from '@timon-ai/sdk';
import * as z from 'zod/mini';
import { readJobs } from './jobs.js';
import { serveMcp, type Tool } from './mcp.js';
import type { Ref } from './work.js';
import { provideMissionGroups } from './workstreams/groups.js';
import { registerWorkstreamRoutes } from './workstreams/routes.js';
import { createWorkstreamService } from './workstreams/service.js';
import { WORKSTREAM_INSTRUCTIONS, workstreamTools } from './workstreams/tools.js';

export const name = 'jobs';
const server = 'timon-jobs';
const workstreamServer = 'timon-workstreams';
const pattern = /^(mission|task):[A-Za-z0-9_-]{1,255}$/;
const idSchema = z.string().check(z.regex(pattern));
const empty = z.strictObject({});
const toolInput = z.optional(z.strictObject({ id: z.optional(idSchema) }));
function reference(value: string): Ref {
  return { kind: value.startsWith('task:') ? 'task' : 'mission', id: value.slice(value.indexOf(':') + 1) };
}

function jobStatus(ctx: PluginContext): Tool {
  return {
    definition: {
      name: 'job_status',
      description: 'List current and recent jobs across projects, or check one request by mission:<id> or task:<id>. Returns progress, blockers and decisions waiting for a person.',
      inputSchema: { type: 'object', properties: { id: { type: 'string', pattern: pattern.source } }, additionalProperties: false },
      annotations: { readOnlyHint: true },
    },
    call(args) {
      const input = toolInput.safeParse(args);
      if (!input.success) return;
      const ref = input.data?.id;
      return readJobs(ctx, ref ? reference(ref) : undefined).then(result => ({
        isError: !result, content: [{ type: 'text', text: result ? JSON.stringify(result) : 'Job not found.' }],
      }));
    },
  };
}

export async function apply(ctx: PluginContext) {
  const router = ctx.router();
  // Also refuse anonymous requests before the first account is set up.
  router.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    if (!ctx.user()) {
      res.status(401).json({ code: 'unauthorized', error: 'Sign in to view jobs.' });
      return;
    }
    try {
      ctx.assertPermission('missions:read');
      ctx.assertPermission('kanban:read');
    } catch {
      res.status(403).json({ code: 'forbidden', error: 'You need access to missions and tasks.' });
      return;
    }
    next();
  });

  router.get(['/jobs', '/jobs/:id'], async (req, res) => {
    const params = z.strictObject({ id: z.optional(idSchema) }).safeParse(req.params);
    if (!params.success || !empty.safeParse(req.query).success) {
      res.status(400).json({ code: 'invalid_request', error: 'Use mission:<id> or task:<id>.' });
      return;
    }
    const result = await readJobs(ctx, params.data.id ? reference(params.data.id) : undefined, true);
    if (!result) res.status(404).json({ code: 'not_found', error: 'Job not found.' });
    else res.json(result);
  });

  serveMcp(router, '/mcp', server, [jobStatus(ctx)]);

  const groups = provideMissionGroups(ctx, request => workstreams.placeMission(request));
  const workstreams = createWorkstreamService(ctx, account => groups.changed(account));
  registerWorkstreamRoutes(router, workstreams);
  // A server of its own: an agent given the read-only `timon_jobs` must not
  // gain tools that write because the plugin was updated.
  serveMcp(router, '/mcp/workstreams', workstreamServer, workstreamTools(workstreams), WORKSTREAM_INSTRUCTIONS);

  await ctx.mcpServers.put(server, { name: 'timon_jobs', transport: { type: 'plugin', path: '/mcp' } });
  ctx.effect(() => async () => { await ctx.mcpServers.rm(server); });
  await ctx.mcpServers.put(workstreamServer, { name: 'timon_workstreams', transport: { type: 'plugin', path: '/mcp/workstreams' } });
  ctx.effect(() => async () => { await ctx.mcpServers.rm(workstreamServer); });
}
