import { proxyJson, proxySse } from '@/lib/ui/proxy';
import { mergeSse } from '@/lib/ui/merge-sse';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * The answers still being written, on one connection. A browser opens six to
 * Timon at most, all tabs together: one stream per model would leave the page
 * none for anything else. Each upstream is a mission's own stream, which the
 * daemon authorises; every frame names its mission.
 */
export async function GET(request: Request, props: { params: Promise<{ id: string; group: string }> }): Promise<Response> {
  const { id, group } = await props.params;
  const comparison = await proxyJson('GET', `/api/missions/${encodeURIComponent(id)}/compare/${encodeURIComponent(group)}`);
  if (!comparison.ok) return comparison;
  const { candidates } = await comparison.json() as { candidates: { mission_id: string; state: string }[] };
  const open = candidates.filter(({ state }) => state === 'waiting' || state === 'writing');
  // 204: the one answer after which an EventSource does not come back.
  if (open.length === 0) return new Response(null, { status: 204 });
  return mergeSse(await Promise.all(
    open.map(({ mission_id }) => proxySse(`/api/missions/${encodeURIComponent(mission_id)}/stream`, request)),
  ));
}
