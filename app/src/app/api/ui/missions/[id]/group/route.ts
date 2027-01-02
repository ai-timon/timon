import { proxyJson } from '@/lib/ui/proxy';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Puts a mission in a group, or takes it out (`{ group, remove? }`): the daemon
 *  takes it from a signed-in person only, and validates the body. */
export async function POST(req: Request, props: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await props.params;
  const body: unknown = await req.json().catch(() => ({}));
  return proxyJson('POST', `/api/missions/${encodeURIComponent(id)}/group`, body);
}
