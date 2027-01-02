import { proxyJson } from '@/lib/ui/proxy';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** One comparison: each model, its state, and the mission that holds its answer. */
export async function GET(_req: Request, props: { params: Promise<{ id: string; group: string }> }): Promise<Response> {
  const { id, group } = await props.params;
  return proxyJson('GET', `/api/missions/${encodeURIComponent(id)}/compare/${encodeURIComponent(group)}`);
}
