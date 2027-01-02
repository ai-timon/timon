import { proxyJson } from '@/lib/ui/proxy';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** No work is kept: the models still at it stop, and their copies of the project are removed. */
export async function POST(_req: Request, props: { params: Promise<{ id: string; group: string }> }): Promise<Response> {
  const { id, group } = await props.params;
  return proxyJson('POST', `/api/missions/${encodeURIComponent(id)}/compare/${encodeURIComponent(group)}/discard`, {});
}
