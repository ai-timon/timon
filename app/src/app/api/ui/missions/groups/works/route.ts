import { proxyJson } from '@/lib/ui/proxy';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** What one group of missions holds: its conversations, then the works started for it elsewhere. */
export async function GET(req: Request): Promise<Response> {
  const group = new URL(req.url).searchParams.get('group');
  return proxyJson('GET', `/api/missions/groups/works?${new URLSearchParams(group === null ? {} : { group })}`);
}
