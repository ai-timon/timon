import { proxyJson } from '@/lib/ui/proxy';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * The backends that can answer in a comparison, and the ones already made from this conversation.
 * `?work=1` also says whether the models can do the work here, which has git read the project.
 */
export async function GET(req: Request, props: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await props.params;
  const work = new URL(req.url).searchParams.get('work') === '1' ? '?work=1' : '';
  return proxyJson('GET', `/api/missions/${encodeURIComponent(id)}/compare${work}`);
}

/** Sends one request to two or three models. Body: { message, models: [{ backend, model }], mode? }. */
export async function POST(req: Request, props: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await props.params;
  const body = await req.json().catch(() => ({}));
  return proxyJson('POST', `/api/missions/${encodeURIComponent(id)}/compare`, body);
}
