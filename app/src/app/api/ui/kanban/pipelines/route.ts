/**
 * Same-origin proxy to the Kanban pipelines of the signed-in account
 * (`plugins-bundled/kanban/kanban-pipeline-routes.ts`). Authentication: the
 * session cookie names the reader, as for every `/api/ui` route; the daemon
 * judges the rights (`kanban:read` to list, `kanban-pipelines:manage` to
 * create) and answers 401 without a session. The proxy never adds the daemon
 * token. Not the legacy workflow templates of `/api/ui/pipelines`.
 */
import { proxyJson } from '@/lib/ui/proxy';
import { readKanbanPipelineBody } from '@/lib/kanban-pipelines-body';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** A project slug as the daemon reads one; anything else is not forwarded. */
const PROJECT = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/;

/** `?project=<slug>`: the daemon then says which pipelines cannot run there. */
export async function GET(req?: Request): Promise<Response> {
  const project = req ? new URL(req.url).searchParams.get('project') : null;
  const query = project && PROJECT.test(project) ? `?project=${encodeURIComponent(project)}` : '';
  return proxyJson('GET', `/api/kanban/pipelines${query}`);
}

export async function POST(req: Request): Promise<Response> {
  const read = await readKanbanPipelineBody(req);
  if (!read.ok) return read.response;
  return proxyJson('POST', '/api/kanban/pipelines', read.body);
}
