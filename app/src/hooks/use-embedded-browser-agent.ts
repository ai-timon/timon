'use client';

import { usePathname } from 'next/navigation';
import { useEmbeddedChatAgent } from '@/lib/browser-panel-bus';
import { useIslandBus } from '@/lib/island-bus';

/**
 * The agent whose browser opens away from the chat page: the one the person is talking to in a card
 * of the cockpit. `null` on the chat page, which names its agent in its address, on a page without a
 * conversation, and under a layout with no island workspace to show the browser in.
 */
export function useEmbeddedBrowserAgent(): string | null {
  const pathname = usePathname();
  const { present } = useIslandBus();
  const agent = useEmbeddedChatAgent();
  return pathname !== '/chat' && present ? agent : null;
}
