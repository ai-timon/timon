/**
 * Same-origin proxy to `@timon/live` (`/api/live/*`). The session cookie goes
 * through as for every proxied route; the daemon checks the person behind it.
 * Only plain path segments are relayed: no dot segment, no encoded slash.
 */
import { proxyJson } from '@/lib/ui/proxy';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const SEGMENT = /^[A-Za-z0-9_-]{1,80}$/;

type Params = { params: Promise<{ path: string[] }> };

async function relay(method: string, req: Request, { params }: Params): Promise<Response> {
  const { path } = await params;
  if (path.length === 0 || path.length > 6 || !path.every((segment) => SEGMENT.test(segment))) {
    return Response.json({ error: 'not found', code: 'not_found' }, { status: 404 });
  }
  const body = method === 'POST' ? await req.json().catch(() => ({})) : undefined;
  return proxyJson(method, `/api/live/${path.join('/')}`, body);
}

export const GET = (req: Request, ctx: Params) => relay('GET', req, ctx);
export const POST = (req: Request, ctx: Params) => relay('POST', req, ctx);
export const DELETE = (req: Request, ctx: Params) => relay('DELETE', req, ctx);
