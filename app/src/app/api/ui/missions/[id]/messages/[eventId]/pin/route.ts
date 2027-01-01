import { proxyJson } from '@/lib/ui/proxy';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Pins a message for the signed-in person, for them only. No body. */
export async function POST(_req: Request, props: { params: Promise<{ id: string; eventId: string }> }): Promise<Response> {
  const { id, eventId } = await props.params;
  return proxyJson('POST', `/api/missions/${encodeURIComponent(id)}/messages/${encodeURIComponent(eventId)}/pin`, {});
}
