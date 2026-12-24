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
import { createElement, type ComponentProps, type ComponentType } from 'react';
import { useChatRail } from '@/components/chat/chat-rails';
import { NavLink } from '@/components/nav-link';
import type { WidgetProps } from '@/components/widget-host/widget-props';
import {
  isNavSurfaceAllowed, isPageSurfaceAllowed, isPluginSurfaceAllowed, isWidgetSurfaceAllowed, isZoneVisible, moduleOptions, onCapabilities,
  type Capabilities,
} from '@/lib/capabilities';
import { useAfterConversation } from '@/lib/load-priority';
import { nameNavPage } from '@/lib/nav-labels';
import type { ClientContext } from './loader';
import type { WidgetOptions } from './slots';

export { announceBrowserAnnotationsPosted } from '@/lib/browser-panel-bus';
export { annotationElementLabel, newestBrowserAnnotation, updateBrowserAnnotationState } from '@/lib/browser-annotations';
export { annotationPageLabel } from '@/lib/annotation-card';
export { readAnnotationAttachment } from '@/lib/annotation-attachment';
export { createProjectStatusStore, postProjectAction } from '@/lib/project-status-store';
export { default as Link } from 'next/link';
export { useSearchParams } from 'next/navigation';
export { toast } from 'sonner';
export { FileContextMenu, type FileMenuItem } from '@/components/chat/file-context-menu';
export { Badge } from '@/components/ui/badge';
export { Textarea } from '@/components/ui/textarea';
export { useAgentLabels } from '@/lib/agent-label';
export { apiErrorMessage, responseErrorMessage } from '@/lib/api-error';
export { sharedGet } from '@/lib/shared-read';
export { copyToClipboard } from '@/lib/clipboard';
export { activateIslandTab, islandTabOf, useIslandBus } from '@/lib/island-bus';
export { ISLAND_ICON_TERMINAL } from '@/lib/island-tab-icons';
export type { DropRegion, IslandParams } from '@/lib/island-tree';
export { settingsPath } from '@/lib/settings-path';
export { detectTerminalPlatform, type TerminalKeyEvent, type TerminalPlatform } from '@/lib/terminal-keys';
export {
  TERMINAL_SHOWN_EVENT, fetchTerminalStatus, onTerminalOpen, openTerminalWindow, scopeFromKey, scopeKey,
  type TerminalOpenRequest, type TerminalScope, type TerminalSession, type TerminalStatus, type TerminalUnavailableReason,
} from '@/lib/terminal-web';
export { useColorScheme } from '@/components/theme-provider';
export { machineScopedStorage } from '@/lib/machines/machine-storage';
export { mdToSafeHtml } from '@/lib/markdown';
export { useSettingsNavigation } from '@/lib/settings-navigation';
export type { ProjectSignalProblem } from '@/components/project-signal/project-signal';
export type { ClientContext } from './loader';
export type { WidgetProps } from '@/components/widget-host/widget-props';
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

/** Keeps a surface up while the capabilities allow it. Shown until they are known, as everywhere in the app. */
function whileAllowed(allowed: (caps: Capabilities | null) => boolean, show: () => () => void): () => void {
  let hide: (() => void) | null = null;
  const leave = onCapabilities((caps) => {
    if (!allowed(caps)) { hide?.(); hide = null; } else if (!hide) hide = show();
  });
  return () => { leave(); hide?.(); hide = null; };
}

/**
 * Keeps a surface up while the installation shows its zone (`ui.hidden` in the
 * configuration), and takes it down when a new read hides it.
 */
export function whileZoneVisible(zone: string, show: () => () => void): () => void {
  return whileAllowed((caps) => isZoneVisible(caps, zone), show);
}

/**
 * Keeps surfaces up while the configuration turns on `option` of the package,
 * read under the id it had as a module. Held back until that is known.
 */
export function whileModuleOption(ctx: ClientContext, module: string, option: string, surfaces: (held: ClientContext) => void): void {
  ctx.effect(() => whileAllowed((caps) => moduleOptions(caps, module)[option] === true, () => {
    const leaves: Array<() => void> = [];
    surfaces({ ...ctx, effect: (setup) => { const leave = setup(); if (leave) leaves.push(leave); } });
    return () => { for (const leave of leaves.splice(0).reverse()) leave(); };
  }));
}

/** A page of the product and its entry in the side menu. */
export type ProductPage = {
  /** Its path. The order, the pins and the hidden entries of a person's menu refer to it. */
  route: string;
  Component: ComponentType;
  /** Absent: a page reached from elsewhere, without an entry. */
  nav?: { label: () => string; icon: ComponentProps<typeof NavLink>['icon']; order: number; zone: string };
};

/**
 * Registers a page that used to be a module's, under the path it had, with the
 * checks a module's page and menu entry go through (`plugins-client/page.tsx`,
 * `plugins-client/nav.tsx`).
 */
export function registerProductPage(ctx: ClientContext, page: ProductPage): void {
  const { route, Component, nav } = page;
  ctx.effect(() => whileAllowed(
    (caps) => isPageSurfaceAllowed(caps, route) || isPluginSurfaceAllowed(caps, ctx.id),
    () => ctx.slots.register({ slot: 'page', key: route }, Component),
  ));
  if (!nav) return;
  const { label, icon, order, zone } = nav;
  ctx.effect(() => nameNavPage(route, label));
  const Entry = () => createElement(NavLink, { href: route, label: label(), icon });
  ctx.effect(() => whileAllowed(
    (caps) => isZoneVisible(caps, zone) && isNavSurfaceAllowed(caps, route, ctx.id),
    () => ctx.slots.register({ slot: 'nav.item', key: route, order }, Entry),
  ));
}

/** Registers a cockpit card that used to be a module's: hidden with its zone, and from the roles without it. */
export function registerCockpitCard(ctx: ClientContext, card: { key: string; zone: string; widget: WidgetOptions; Component: ComponentType<WidgetProps> }): void {
  ctx.effect(() => whileAllowed(
    (caps) => isZoneVisible(caps, card.zone) && isWidgetSurfaceAllowed(caps, ctx.id, card.key),
    // A card with `frame: 'none'` receives `WidgetProps`; the slot types components without props.
    () => ctx.slots.register({ slot: 'cockpit.widget', key: card.key, widget: card.widget }, card.Component as ComponentType),
  ));
}
