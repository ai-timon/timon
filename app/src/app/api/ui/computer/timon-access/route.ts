/**
 * How far agents may see and act in Timon's own windows, for Settings › Security.
 *
 * Auth: the `timon_session` cookie only (`proxyJson`). The daemon lets a person read it and only a superadmin's
 * session change it; the daemon token never travels here, and would be refused if it did.
 */
import { proxyJson } from '@/lib/ui/proxy';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const DAEMON_PATH = '/api/computer/timon-access';

export async function GET(): Promise<Response> {
  return proxyJson('GET', DAEMON_PATH);
}

export async function PUT(request: Request): Promise<Response> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'invalid-body' }, { status: 400 });
  }
  return proxyJson('PUT', DAEMON_PATH, body);
}
