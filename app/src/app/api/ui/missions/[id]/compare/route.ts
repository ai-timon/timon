import { proxyJson } from '@/lib/ui/proxy';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** The backends that can answer in a comparison, and the ones already made from this conversation. */
export async function GET(_req: Request, props: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await props.params;
  return proxyJson('GET', `/api/missions/${encodeURIComponent(id)}/compare`);
}

/** Sends one request to two or three models. Body: { message, models: [{ backend, model }] }. */
export async function POST(req: Request, props: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await props.params;
  const body = await req.json().catch(() => ({}));
  return proxyJson('POST', `/api/missions/${encodeURIComponent(id)}/compare`, body);
}
