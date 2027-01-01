import { proxyJson } from '@/lib/ui/proxy';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** The days of a month with a mission at work (`GET /api/missions/days`). Only
 *  the fields the daemon knows are relayed; it validates them (400 on a bad one). */
export async function GET(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const qs = new URLSearchParams();
  for (const key of ['month', 'tz', 'agent', 'project']) {
    const value = url.searchParams.get(key);
    if (value !== null) qs.set(key, value);
  }
  return proxyJson('GET', `/api/missions/days?${qs}`);
}
