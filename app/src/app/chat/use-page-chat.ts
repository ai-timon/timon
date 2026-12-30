'use client';

/**
 * What the chat page's conversation is opened on, read in the route's island.
 *
 * In a split view, the page's panel keeps a conversation of another agent
 * picked in its rail (TIM-0140): kept in the route tab's params with the view
 * it was picked on, it is what the panel shows when the view comes back, and
 * what its tab is titled after (`routeChatOfUrl`, read by the workspace too).
 * The view keeps its agent, so its tab in the top bar and its workspace stay
 * the same. That holds while another panel shows the view's agent: without
 * one (the page alone, or beside a browser popup only), the page still turns
 * into the other agent's chat (TODO #460), or the view would name an agent
 * that is nowhere on it, and opening that agent would lead to the other one.
 */

import { useMemo, useRef } from 'react';
import { useIslandRouteTab } from '@/components/islands/island-workspace';
import { agentChatShown, routeChatOfUrl, routeChatParams } from '@/lib/chat-island-params';
import { routeParams } from '@/lib/island-tree';

export type PageChat = {
  /** The page's address, its mission replaced by the one the panel keeps. */
  chatParams: URLSearchParams;
  /** `ChatClient.keepInView`; absent while nothing can be kept. */
  keepInView?: (missionId: string, owner: string) => boolean;
};

export function usePageChat(params: URLSearchParams): PageChat {
  const routeTab = useIslandRouteTab();
  const view = params.get('agent') ?? '';
  const keptMission = routeTab ? routeChatOfUrl(routeTab.tree, params)?.missionId ?? null : null;
  const chatParams = useMemo(() => {
    if (!keptMission || params.get('mission') === keptMission) return params;
    const next = new URLSearchParams(params.toString());
    next.set('mission', keptMission);
    next.delete('fresh');
    return next;
  }, [params, keptMission]);
  const treeRef = useRef(routeTab?.tree ?? null);
  treeRef.current = routeTab?.tree ?? null;
  const setRoute = routeTab?.setParams ?? null;
  const keepInView = useMemo(() => {
    if (!setRoute) return undefined;
    return (missionId: string, owner: string): boolean => {
      const tree = treeRef.current;
      const next = routeChatParams(view, { agent: owner, missionId });
      const kept = next.view !== undefined && !!tree && agentChatShown(tree, view);
      // The tree is the project's, shared by its agents' views: no longer
      // keeping anything, the page forgets what it kept for THIS view only.
      if (kept) setRoute(next);
      else if (tree && routeParams(tree).view === view) setRoute({});
      return kept;
    };
  }, [setRoute, view]);
  return { chatParams, keepInView };
}
