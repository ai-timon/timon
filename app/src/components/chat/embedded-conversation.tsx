'use client';

import { Suspense, useEffect, useId, useState } from 'react';
import dynamic from 'next/dynamic';
import { hideEmbeddedConversation, showEmbeddedConversation, touchEmbeddedConversation } from '@/lib/browser-panel-bus';

const ChatClient = dynamic(() => import('@/app/chat/chat-client').then((m) => m.ChatClient), { ssr: false });

/**
 * The whole chat of one agent inside another page (a card of the cockpit). It says which
 * conversation it shows and when the person uses it, so the built-in browser opens for this agent
 * and follows this conversation, as it does beside the chat page.
 */
export function EmbeddedConversation({ agent }: { agent: string }) {
  const key = useId();
  const [missionId, setMissionId] = useState<string | null>(null);
  useEffect(() => { showEmbeddedConversation(key, { agent, missionId }); }, [key, agent, missionId]);
  useEffect(() => () => hideEmbeddedConversation(key), [key]);
  const touch = () => touchEmbeddedConversation(key);
  return (
    <div className="contents" onPointerDownCapture={touch} onFocusCapture={touch}>
      <Suspense fallback={null}>
        <ChatClient forcedAgent={agent} compact chromeComplet onMissionChange={setMissionId} />
      </Suspense>
    </div>
  );
}
