import { proxyJson } from '@/lib/ui/proxy';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** What the missions are for, as plugins keep it (`GET /api/missions/groups`).
 *  Only the fields the daemon knows are relayed; it validates them (400 on a bad one). */
export async function GET(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const qs = new URLSearchParams();
  for (const key of ['ids', 'all']) {
    const value = url.searchParams.get(key);
    if (value !== null) qs.set(key, value);
  }
  return proxyJson('GET', `/api/missions/groups?${qs}`);
}
