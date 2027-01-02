import { proxyJson } from '@/lib/ui/proxy';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** One answer joins the conversation, which goes on with its model. Body: { mission_id }. */
export async function POST(req: Request, props: { params: Promise<{ id: string; group: string }> }): Promise<Response> {
  const { id, group } = await props.params;
  const body = await req.json().catch(() => ({}));
  return proxyJson('POST', `/api/missions/${encodeURIComponent(id)}/compare/${encodeURIComponent(group)}/keep`, body);
}
