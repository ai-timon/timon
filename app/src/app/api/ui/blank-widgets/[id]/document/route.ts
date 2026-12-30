import { proxyUiDocument } from '@/lib/ui/proxy';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * The page an agent put in a blank widget, for the card's sandboxed iframe.
 * Session cookie only, under the same isolation headers as a conversation
 * document. A route of its own rather than the plugins' proxy: that one keeps
 * the window's policy, where the page's inline scripts would not run.
 */
export async function GET(_req: Request, props: { params: Promise<{ id: string }> }): Promise<Response> {
  const params = await props.params;
  return proxyUiDocument(`/api/plugins/blank-widget/widgets/${encodeURIComponent(params.id)}/document`);
}
