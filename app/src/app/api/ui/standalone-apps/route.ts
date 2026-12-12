import { proxyJson } from '@/lib/ui/proxy';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * The person's standalone apps and the plugins they may install as one
 * (`GET /api/standalone-apps`). The session cookie is relayed as is: the
 * daemon answers 401 without one, and refuses every token but a person's.
 * A daemon that does not answer is a 502 the window reads as "reconnecting",
 * never an error page.
 */
export async function GET(): Promise<Response> {
  try {
    return await proxyJson('GET', '/api/standalone-apps');
  } catch {
    return Response.json({ error: 'daemon_unreachable' }, { status: 502, headers: { 'cache-control': 'no-store' } });
  }
}
