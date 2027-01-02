'use client';

/**
 * What the lists of a conversation share, in the island its button opens
 * (`lib/conversation-panels.ts`) as in a widget: which conversation they list,
 * and the way back to one of its messages.
 */

import { useContext, type ReactElement } from 'react';

import { useChatRail } from '@/components/chat/chat-rails';
import { IslandContentContext } from '@/components/islands/island-content';
import { StatePanel } from '@/components/kit/display';
import { chatIslandContent, CHAT_ISLAND_TYPE } from '@/lib/chat-island-params';
import { activateIslandTab, islandTabOf, openInIsland, showConversationIsland, useIslandBus } from '@/lib/island-bus';
import { useAfterConversation } from '@/lib/load-priority';
import { askMessageReveal } from '@/lib/message-reveal';

export type PanelConversation = {
  missionId: string | null;
  /** Once the conversation on screen is painted: when to read a list. */
  later: boolean;
  /** No chat here to list anything of. `null`: it may still be on its way. */
  none: boolean | null;
  /** Goes back to a message, or to an `image` of its turn, its chat opened again with `agent` when it was closed. */
  show(agent: string, missionId: string, eventId: number, image?: string): void;
};

export function usePanelConversation(): PanelConversation {
  // Only the island of a chat that has an island of its own names a
  // conversation: everywhere else, it is the one of the page.
  const asked = useContext(IslandContentContext)?.params.missionId;
  const named = typeof asked === 'string' ? asked : null;
  const page = useChatRail();
  const bus = useIslandBus();
  const later = useAfterConversation();
  return {
    missionId: named ?? page?.currentMissionId ?? null,
    later,
    none: named || page ? false : later || null,
    show(agent, missionId, eventId, image) {
      askMessageReveal(missionId, eventId, image);
      if (!named) { showConversationIsland(); return; }
      const chat = islandTabOf(bus, CHAT_ISLAND_TYPE, (chatParams) => chatParams.missionId === missionId);
      if (chat) activateIslandTab(chat.id);
      else openInIsland(chatIslandContent(agent, missionId), { edge: bus.narrow ? 'center' : 'left' });
    },
  };
}

/** One line instead of the list. */
export function PanelNote({ text, action }: { text: string; action?: ReactElement }): ReactElement {
  return <StatePanel variant="empty-compact" title={text} action={action} className="px-3 py-2" />;
}
