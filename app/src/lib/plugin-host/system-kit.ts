'use client';

/**
 * `@timon/system`: what the browser half of a package signed by Timon may use
 * beyond `@timon/ui`, the counterpart of the daemon's system API
 * (`orchestrator/src/system-api/`). Not a contract: no snapshot, no promise
 * between versions. A package says which Timon it follows with
 * `requires: { "@timon/<module>": … }`.
 *
 * The daemon refuses a manifest that names it without the right. All browser
 * halves share one page, so this is a rule of admission, not a wall.
 *
 * Every name here is one more thing a package depends on: list, never re-export
 * a whole module. `system-kit.test.ts` pins them.
 */
import { createElement, type ComponentType } from 'react';
import { useChatRail } from '@/components/chat/chat-rails';
import { isZoneVisible, onCapabilities } from '@/lib/capabilities';
import { chatHref, chatIslandContent } from '@/lib/chat-island-params';
import { openInIsland } from '@/lib/island-bus';
import { useAfterConversation } from '@/lib/load-priority';
import { requestNavigation } from '@/lib/navigate-proposals';

export { announceBrowserAnnotationsPosted } from '@/lib/browser-panel-bus';
export { annotationElementLabel, newestBrowserAnnotation, updateBrowserAnnotationState } from '@/lib/browser-annotations';
export { replaceBrowserRecording } from '@/lib/browser-recording';
export { useAgentLabels } from '@/lib/agent-label';
export { annotationPageLabel } from '@/lib/annotation-card';
export { readAnnotationAttachment } from '@/lib/annotation-attachment';
export { createProjectStatusStore, postProjectAction } from '@/lib/project-status-store';
export { toast } from 'sonner';
export type { ProjectSignalProblem } from '@/components/project-signal/project-signal';
export type { ClientContext } from './loader';
export { sseOn } from '@/lib/sse-stream';

const SCOPE = 'data-timon-plugin';

/**
 * Lays down the styles `scripts/build-package.mjs` compiled for a package.
 *
 * First in `<head>`: at equal weight the app's own sheet wins, so a component
 * of `@timon/ui` painted inside the package keeps its look.
 */
export function installPackageStyles(pluginId: string, css: string): () => void {
  const style = document.createElement('style');
  style.setAttribute('data-timon-plugin-styles', pluginId);
  style.textContent = css;
  document.head.prepend(style);
  return () => { style.remove(); };
}

/** The component inside the scope its styles are written for. The wrapper has no box of its own. */
export function scopedToPackage<P extends object = Record<string, never>>(pluginId: string, Component: ComponentType<P>): ComponentType<P> {
  function Scoped(props: P) {
    return createElement('div', { [SCOPE]: pluginId, style: { display: 'contents' } }, createElement(Component, props));
  }
  return Scoped;
}

/**
 * The chat a rail card is mounted in; `null` outside a chat, and until the
 * conversation is shown: a card reads its route after the messages, never
 * before them. `slug` is the project, `null` for an agent without one.
 */
export function useChatProject(): { agentId: string; slug: string | null } | null {
  const chat = useChatRail();
  const later = useAfterConversation();
  return chat && later ? { agentId: chat.agentId, slug: chat.slug } : null;
}

/** A conversation in the chat: a floating island where the workspace can host one, the chat page otherwise. */
export function openChat(agent: string, missionId: string): void {
  if (!openInIsland(chatIslandContent(agent, missionId), { edge: 'float', pinned: true })) requestNavigation(chatHref(agent, missionId));
}

/**
 * Keeps a surface up while the installation shows its zone (`ui.hidden` in the
 * configuration), and takes it down when a new read hides it.
 */
export function whileZoneVisible(zone: string, show: () => () => void): () => void {
  let hide: (() => void) | null = show();
  const leave = onCapabilities((caps) => {
    const visible = isZoneVisible(caps, zone);
    if (visible && !hide) hide = show();
    else if (!visible && hide) { hide(); hide = null; }
  });
  return () => { leave(); hide?.(); hide = null; };
}
