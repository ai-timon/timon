import { proxyJson } from '@/lib/ui/proxy';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** The slash commands of the plugins the signed-in account may use, for the `/` menu. */
export async function GET(): Promise<Response> {
  return proxyJson('GET', '/api/chat/commands');
}
