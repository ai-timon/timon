/**
 * `/btw`: a side question on the conversation, answered in a panel above the
 * message box while the agent keeps working. The daemon answers it from the
 * conversation and records nothing (`orchestrator/src/mission-aside.ts`), so
 * the exchanges live here: outside the components, to outlast a visit to
 * another conversation, and in memory only, gone when the page reloads.
 */
import { useSyncExternalStore } from 'react';
import { onAccountSwitch } from './account-change';
import { responseErrorMessage } from './api-error';
import { t } from './i18n';

export const BTW_COMMAND = 'btw';
/** The daemon's own bounds (`ASIDE_QUESTION_MAX_CHARS`, `ASIDE_HISTORY_MAX`). */
export const BTW_QUESTION_MAX = 4_000;
export const BTW_HISTORY_MAX = 20;

export type BtwExchange = {
  id: string;
  question: string;
  status: 'pending' | 'answered' | 'failed';
  answer: string;
  /** Why it failed, in the reader's words. */
  error: string | null;
};

export type BtwThread = {
  open: boolean;
  /** Grows each time the panel has something to show: a question, a reopening. */
  shown: number;
  /** The person asked for the panel itself: its field takes the focus, once. */
  focus: boolean;
  /** What is being written in the panel's field. */
  draft: string;
  exchanges: readonly BtwExchange[];
};

const EMPTY: BtwThread = { open: false, shown: 0, focus: false, draft: '', exchanges: [] };
const threads = new Map<string, BtwThread>();
const listeners = new Set<() => void>();
let seq = 0;

// A person's own words: the next account on this page does not get them.
onAccountSwitch(() => {
  threads.clear();
  for (const listener of [...listeners]) listener();
});

function change(missionId: string, patch: (thread: BtwThread) => Partial<BtwThread>): void {
  const thread = btwThread(missionId);
  threads.set(missionId, { ...thread, ...patch(thread) });
  for (const listener of [...listeners]) listener();
}

/**
 * The question of a `/btw` message: `''` for the command alone, null for any
 * other message. Whatever its case: a phone's keyboard writes `/Btw`.
 */
export function btwQuestion(text: string): string | null {
  const match = /^\s*\/btw(?:\s([\s\S]*))?$/i.exec(text);
  return match ? (match[1] ?? '').trim() : null;
}

export function btwThread(missionId: string | null): BtwThread {
  return (missionId && threads.get(missionId)) || EMPTY;
}

export function useBtwThread(missionId: string | null): BtwThread {
  const read = () => btwThread(missionId);
  return useSyncExternalStore(subscribe, read, () => EMPTY);
}

/** What a phone's summed-up stack counts of an open panel, null while it is
 *  closed. Apart from the thread: the page reads it, and must not render at
 *  each letter of a follow-up. */
export function useBtwSummary(missionId: string | null): { count: number; shown: number } | null {
  const read = () => {
    const { open, exchanges, shown } = btwThread(missionId);
    return open ? `${exchanges.length}:${shown}` : '';
  };
  const key = useSyncExternalStore(subscribe, read, () => '');
  if (!key) return null;
  const [count, shown] = key.split(':').map(Number);
  return { count: count!, shown: shown! };
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function btwPending(thread: BtwThread): boolean {
  return thread.exchanges.some((exchange) => exchange.status === 'pending');
}

export function openBtw(missionId: string): void {
  change(missionId, (thread) => ({ open: true, shown: thread.shown + 1, focus: true }));
}

/** Hides the panel. An answer still on its way is kept for the next opening. */
export function closeBtw(missionId: string): void {
  change(missionId, () => ({ open: false, focus: false }));
}

export function btwFocused(missionId: string): void {
  change(missionId, () => ({ focus: false }));
}

export function setBtwDraft(missionId: string, draft: string): void {
  change(missionId, () => ({ draft }));
}

/** Asks `question`, already trimmed and within `BTW_QUESTION_MAX`. False when an
 *  earlier one is still waiting for its answer: the daemon takes one at a time. */
export function askBtw(missionId: string, question: string): boolean {
  if (btwPending(btwThread(missionId))) return false;
  seq += 1;
  const exchange: BtwExchange = { id: `btw-${seq}`, question, status: 'pending', answer: '', error: null };
  change(missionId, (thread) => ({
    open: true, shown: thread.shown + 1, exchanges: [...thread.exchanges, exchange],
  }));
  void answer(missionId, exchange);
  return true;
}

/** Asks a failed question again, in its place. */
export function retryBtw(missionId: string, id: string): boolean {
  const thread = btwThread(missionId);
  const failed = thread.exchanges.find((exchange) => exchange.id === id && exchange.status === 'failed');
  if (!failed || btwPending(thread)) return false;
  settle(missionId, id, { status: 'pending', error: null });
  void answer(missionId, failed);
  return true;
}

function settle(missionId: string, id: string, patch: Partial<BtwExchange>): void {
  change(missionId, (thread) => ({
    exchanges: thread.exchanges.map((exchange) => (exchange.id === id ? { ...exchange, ...patch } : exchange)),
  }));
}

async function answer(missionId: string, { id, question }: BtwExchange): Promise<void> {
  const history = btwThread(missionId).exchanges
    .filter((exchange) => exchange.status === 'answered')
    .slice(-BTW_HISTORY_MAX)
    .map((exchange) => ({ question: exchange.question, answer: exchange.answer }));
  try {
    const res = await fetch(`/api/ui/missions/${encodeURIComponent(missionId)}/aside`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ question, ...(history.length ? { history } : {}) }),
    });
    if (!res.ok) {
      settle(missionId, id, { status: 'failed', error: await responseErrorMessage(res) });
      return;
    }
    const body = await res.json() as { answer?: unknown };
    if (typeof body.answer !== 'string') throw new Error('no answer in the response');
    settle(missionId, id, { status: 'answered', answer: body.answer });
  } catch {
    settle(missionId, id, { status: 'failed', error: t('btw.unreachable') });
  }
}

export function resetBtwForTest(): void {
  threads.clear();
}
