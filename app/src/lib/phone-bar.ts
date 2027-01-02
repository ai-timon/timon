'use client';

/**
 * The single bar of a phone. It has no room for the menu bar, the agents row
 * and the island tabs stacked on each other: the top bar becomes one line,
 * the same on every page — the logotype, the agent on screen, the bell, the
 * menu — and, under it, the name of what is on screen: the title of the
 * conversation, or the column or card a swipe turned to. What it no longer
 * shows moves to the sheet the agent and the title open, or to the menu; the
 * other agents are behind a button in the corner of the thumb.
 *
 * The pieces live far apart in the tree (the top bar, the island workspace, the
 * composer, a plugin's widget), hence this module store. Each piece says what
 * is on screen (`usePhoneConversation`, `usePhoneTabs`); the top bar decides
 * whether it shows the single bar and then opens HOSTS, elements the pieces
 * paint themselves into. No host: every piece stays where it has always been,
 * which is what a tablet, a computer and Edit Layout get.
 */

import { createContext, useId, useLayoutEffect, useSyncExternalStore } from 'react';

export type PhoneConversation = {
  agent: string;
  label: string;
  project: string | null;
  title: string;
  /** `false`: the person hides the titles of the conversations (chat appearance). */
  titleShown?: boolean;
};
/**
 * The tabs of the islands, all in one row on a phone. `position`: where the
 * shown one stands, when a swipe turns to its neighbours; `null` otherwise.
 */
export type PhoneTabs = { count: number; shown: string; position: number | null };

/**
 * `agents`: the single bar, for the agents of the chat card on screen; the
 * bar shows its own while there is none (`card`).
 * `corner`: over the page, for the button of the agents while no composer has
 * it (`corner` of the snapshot).
 * `items`: the end of the single bar, before the menu button.
 * `menu`: under the header of the phone's menu.
 * `tools`, `pins`, `tabs`: the sheet the bar opens. `pins`, for the buttons of
 * the lists of a conversation, is apart from `tools`: pieces sharing a host
 * stand in the order they were mounted, which changes from one visit to the next.
 */
export type PhoneBarHost = 'agents' | 'corner' | 'items' | 'menu' | 'tools' | 'pins' | 'tabs';

/** What is open, one at a time: under the bar, the tools and tabs; around the button of the agents, their wheel. */
export type PhonePanelName = 'sheet' | 'wheel';

export type PhoneBarSnapshot = {
  conversation: PhoneConversation | null;
  tabs: PhoneTabs | null;
  /** The column of the chat on screen in the place of its conversation, by its name. */
  column: string | null;
  /** A chat card is on screen and paints its own agents on the bar. */
  card: boolean;
  /** The place the composer on screen keeps for the button of the agents. */
  corner: HTMLElement | null;
  open: PhonePanelName | null;
  hosts: Readonly<Record<PhoneBarHost, HTMLElement | null>>;
};

const EMPTY: PhoneBarSnapshot = {
  conversation: null,
  tabs: null,
  column: null,
  card: false,
  corner: null,
  open: null,
  hosts: { agents: null, corner: null, items: null, menu: null, tools: null, pins: null, tabs: null },
};

let snapshot = EMPTY;
const listeners = new Set<() => void>();
// Several can be mounted at once (a page's chat and a card): the last one shown speaks.
const conversations = new Map<string, PhoneConversation>();
const tabRows = new Map<string, PhoneTabs>();
const columns = new Map<string, string>();
const cards = new Set<string>();
const corners = new Map<string, HTMLElement>();

function publish(next: Partial<PhoneBarSnapshot>): void {
  snapshot = { ...snapshot, ...next };
  for (const listener of [...listeners]) listener();
}

const last = <T,>(map: Map<string, T>): T | null => [...map.values()].at(-1) ?? null;

export function subscribePhoneBar(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export const phoneBarSnapshot = (): PhoneBarSnapshot => snapshot;
const serverSnapshot = (): PhoneBarSnapshot => EMPTY;

export function usePhoneBar(): PhoneBarSnapshot {
  return useSyncExternalStore(subscribePhoneBar, phoneBarSnapshot, serverSnapshot);
}

/** The element to paint into, `null` while the piece keeps its usual place. */
export function usePhoneBarHost(name: PhoneBarHost): HTMLElement | null {
  return useSyncExternalStore(subscribePhoneBar, () => snapshot.hosts[name], () => null);
}

/** A `ref` for the element that hosts `name`. One constant function per host, or React would detach it at every render. */
export const phoneBarHostRef: Readonly<Record<PhoneBarHost, (el: HTMLElement | null) => void>> = {
  agents: (el) => setHost('agents', el),
  corner: (el) => setHost('corner', el),
  items: (el) => setHost('items', el),
  menu: (el) => setHost('menu', el),
  tools: (el) => setHost('tools', el),
  pins: (el) => setHost('pins', el),
  tabs: (el) => setHost('tabs', el),
};

function setHost(name: PhoneBarHost, el: HTMLElement | null): void {
  if (snapshot.hosts[name] !== el) publish({ hosts: { ...snapshot.hosts, [name]: el } });
}

/**
 * True around the top bar's widgets while they wait in the menu of a phone: the
 * agents at hand, which the single bar shows itself, then paint nothing.
 */
export const PhoneMenuContext = createContext(false);

export function setPhonePanel(open: PhonePanelName | null): void {
  if (snapshot.open !== open) publish({ open });
}

/**
 * Says which conversation is on screen, `null` when this one is not (another
 * tab covers it, a wide screen). Before the paint: the bar would otherwise
 * show its old rows for a frame.
 */
export function usePhoneConversation(value: PhoneConversation | null): void {
  const key = useId();
  const shown = value !== null;
  const { agent = '', label = '', project = null, title = '', titleShown = true } = value ?? {};
  useLayoutEffect(() => {
    if (!shown) return;
    conversations.set(key, { agent, label, project, title, titleShown });
    publish({ conversation: last(conversations) });
  }, [key, shown, agent, label, project, title, titleShown]);
  useLayoutEffect(() => {
    if (!shown) return;
    return () => {
      conversations.delete(key);
      publish({ conversation: last(conversations) });
    };
  }, [key, shown]);
}

/** Says which island tabs the workspace piles up, `null` while it shows its islands. */
export function usePhoneTabs(value: PhoneTabs | null): void {
  const key = useId();
  const piled = value !== null;
  const { count = 0, shown = '', position = null } = value ?? {};
  useLayoutEffect(() => {
    if (!piled) return;
    tabRows.set(key, { count, shown, position });
    publish({ tabs: last(tabRows) });
  }, [key, piled, count, shown, position]);
  useLayoutEffect(() => {
    if (!piled) return;
    return () => {
      tabRows.delete(key);
      publish({ tabs: last(tabRows) });
    };
  }, [key, piled]);
}

/** Names the column of the chat on screen, `null` while the conversation itself is. */
export function usePhoneColumn(name: string | null): void {
  const key = useId();
  useLayoutEffect(() => {
    if (name === null) return;
    columns.set(key, name);
    publish({ column: last(columns) });
    return () => {
      columns.delete(key);
      publish({ column: last(columns) });
    };
  }, [key, name]);
}

/** Says that a chat card paints its agents on the bar, which then keeps its own back. */
export function usePhoneCard(onScreen: boolean): void {
  const key = useId();
  useLayoutEffect(() => {
    if (!onScreen) return;
    cards.add(key);
    publish({ card: true });
    return () => {
      cards.delete(key);
      publish({ card: cards.size > 0 });
    };
  }, [key, onScreen]);
}

/** Gives the button of the agents its place in the composer on screen; `null` for one that is not. */
export function usePhoneCorner(el: HTMLElement | null): void {
  const key = useId();
  useLayoutEffect(() => {
    if (!el) return;
    corners.set(key, el);
    publish({ corner: last(corners) });
    return () => {
      corners.delete(key);
      publish({ corner: last(corners) });
    };
  }, [key, el]);
}

export function resetPhoneBarForTests(): void {
  corners.clear();
  conversations.clear();
  tabRows.clear();
  columns.clear();
  cards.clear();
  snapshot = EMPTY;
}
