import { proxyMedia } from '@/lib/ui/proxy';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** An image an agent opened while it worked, read from the stored result of its call. */
export async function GET(req: Request, props: { params: Promise<{ id: string; event: string; block: string; index: string }> }): Promise<Response> {
  const { id, event, block, index } = await props.params;
  const download = new URL(req.url).searchParams.get('download') === '1' ? '?download=1' : '';
  const path = [id, 'tool-images', event, block, index].map(encodeURIComponent).join('/');
  return proxyMedia(`/api/missions/${path}${download}`, req);
}
