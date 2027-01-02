import { proxyJson } from '@/lib/ui/proxy';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** What one conversation started, one row per work (`GET /api/missions/:id/works`). */
export async function GET(req: Request, props: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await props.params;
  const url = new URL(req.url);
  const qs = new URLSearchParams();
  for (const key of ['limit', 'before']) {
    const value = url.searchParams.get(key);
    if (value !== null) qs.set(key, value);
  }
  return proxyJson('GET', `/api/missions/${encodeURIComponent(id)}/works?${qs}`);
}
