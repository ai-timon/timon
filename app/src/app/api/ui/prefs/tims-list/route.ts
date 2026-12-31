import { proxyJson } from '@/lib/ui/proxy';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** The signed-in account's order of the TIMs list and the TIMs it took off it. Session cookie only, like every proxy route. */
export async function GET(): Promise<Response> {
  return proxyJson('GET', '/api/prefs/tims-list');
}

/** Body: { order: string[], hidden: string[] } — the whole arrangement, validated by the daemon. */
export async function PUT(req: Request): Promise<Response> {
  const body = await req.json().catch(() => ({}));
  return proxyJson('PUT', '/api/prefs/tims-list', body);
}
