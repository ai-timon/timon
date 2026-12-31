/**
 * How the signed-in account arranged its TIMs list: the order it gave, and the
 * TIMs it took off the list. One store for the document, so the page, its
 * drawer and every card of the list show the same thing; kept by the daemon
 * (`/api/ui/prefs/tims-list`), so it follows the account from one browser to
 * the next.
 *
 * Same contract as the favourite models (`app/src/hooks/use-model-favorites.ts`):
 * a change shows at once, the whole arrangement goes out with `PUT`, and a
 * refusal puts back what was on screen. Reads and writes leave one after the
 * other, so an answer never describes a state older than the last write.
 */
import { useSyncExternalStore } from 'react';
import { onAccountChange } from '@timon/ui';
import { AGENTS_CHANGED_EVENT, toast } from '@timon/system';
import { t } from './strings.js';

export type TimsList = { order: readonly string[]; hidden: readonly string[] };
type State = TimsList & {
  /** A read succeeded: writing can no longer erase an arrangement we never saw. */
  ready: boolean;
  /** The first read was answered, even by a refusal: painted before, the list
   *  would show in its default order, then jump. */
  settled: boolean;
};

const ENDPOINT = '/api/ui/prefs/tims-list';
const INITIAL: State = { order: [], hidden: [], ready: false, settled: false };

let state: State = INITIAL;
/** Bumped by each change made here: a read that started before it is dropped. */
let version = 0;
/** Bumped when another account signs in: nothing queued for the previous one is sent. */
let epoch = 0;
let readQueued = false;
let queue: Promise<void> = Promise.resolve();
const listeners = new Set<() => void>();

function set(next: State): void {
  state = next;
  for (const listener of listeners) listener();
}

const names = (raw: unknown): string[] =>
  (Array.isArray(raw) ? raw.filter((name): name is string => typeof name === 'string') : []);

async function request(init?: RequestInit): Promise<TimsList | null> {
  try {
    const response = await fetch(ENDPOINT, { cache: 'no-store', ...init });
    if (!response.ok) return null;
    const body = (await response.json()) as { order?: unknown; hidden?: unknown } | null;
    return { order: names(body?.order), hidden: names(body?.hidden) };
  } catch {
    return null;
  }
}

function load(): void {
  if (readQueued) return;
  readQueued = true;
  const at = epoch;
  queue = queue.then(async () => {
    if (at !== epoch) return;
    readQueued = false;
    const startedAt = version;
    const stored = await request();
    if (at !== epoch || startedAt !== version) return;
    // A refused read leaves the list as it is on screen.
    if (stored) set({ ...stored, ready: true, settled: true });
    else if (!state.settled) set({ ...state, settled: true });
  });
}

/** Ignored until the stored arrangement has been read. */
function write(next: TimsList): void {
  if (!state.ready) return;
  const previous = state;
  version += 1;
  const mine = version;
  const at = epoch;
  set({ ...state, ...next });
  queue = queue.then(async () => {
    if (at !== epoch) return;
    const stored = await request({
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ order: next.order, hidden: next.hidden }),
    });
    if (at !== epoch) return;
    if (stored) {
      if (mine === version) set({ ...state, ...stored });
      return;
    }
    toast.error(t('bots.listSaveFailed'), { id: 'tims-list-save' });
    if (mine === version) set(previous); else load();
  });
}

/** Rewrites the order from the one on hand now: a caller may have awaited a team move since its render. */
export function reorderTims(change: (order: readonly string[]) => readonly string[]): void {
  const order = change(state.order);
  if (order.length === state.order.length && order.every((name, i) => name === state.order[i])) return;
  write({ order, hidden: state.hidden });
}

/** Takes a TIM off the list. The agent itself is not touched. */
export function hideTim(name: string): void {
  if (!state.hidden.includes(name)) write({ order: state.order, hidden: [...state.hidden, name] });
}

export function showTim(name: string): void {
  if (state.hidden.includes(name)) write({ order: state.order, hidden: state.hidden.filter((other) => other !== name) });
}

// For the life of the document, list on screen or not: a write still queued
// must not leave with the next account's cookie.
onAccountChange(() => {
  version += 1;
  epoch += 1;
  readQueued = false;
  set(INITIAL);
  if (listeners.size > 0) load();
});

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  if (listeners.size === 1) {
    // A rename moves the name in the stored arrangement; coming back to the
    // window picks up what the same account changed in another one.
    window.addEventListener(AGENTS_CHANGED_EVENT, load);
    window.addEventListener('focus', load);
    load();
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size > 0) return;
    window.removeEventListener(AGENTS_CHANGED_EVENT, load);
    window.removeEventListener('focus', load);
  };
}

const snapshot = (): State => state;
const serverSnapshot = (): State => INITIAL;

export function useTimsList(): State {
  return useSyncExternalStore(subscribe, snapshot, serverSnapshot);
}
