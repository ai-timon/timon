import { proxyJson } from '@/lib/ui/proxy';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Takes the signed-in person's pin off a message. No body. */
export async function POST(_req: Request, props: { params: Promise<{ id: string; eventId: string }> }): Promise<Response> {
  const { id, eventId } = await props.params;
  return proxyJson('POST', `/api/missions/${encodeURIComponent(id)}/messages/${encodeURIComponent(eventId)}/unpin`, {});
}
