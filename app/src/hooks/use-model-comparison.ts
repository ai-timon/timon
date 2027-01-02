'use client';

/**
 * The comparisons of the conversation on screen, and one of them followed live.
 * Their state comes from the daemon alone (`readComparison`), so a reload or
 * another device shows the same thing; the stream only adds the words while
 * they are written.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { holdWhileVisible } from '@/lib/hidden-stream';
import { useAfterConversation } from '@/lib/load-priority';
import {
  answerText, comparisonStreamUrl, isOpen, pendingComparisons, readComparison, type Comparison,
} from '@/lib/model-comparison';
import { applyStreamDelta, endsStreamingBubble, routeStreamDelta } from '@/lib/stream-delta';

const REFRESH_MS = 2_000;
/** Words arrive by the dozen per second, for three answers at once. */
const PAINT_MS = 80;
/** `EventSource.CLOSED`: the browser gave up, and will not come back alone. */
const CLOSED = 2;
/** One and the same list on every render: the thread follows its end again whenever the list changes. */
const NONE: readonly Comparison[] = [];

/**
 * The comparisons of `missionId` still waiting for a choice, and how to add the
 * one just started. `kept`: the ones the thread holds an answer of. They leave
 * as the answer shows, and for good: editing it out of the
 * thread does not bring a choice already made back.
 */
export function usePendingComparisons(
  missionId: string | null, kept: ReadonlySet<string>,
): [readonly Comparison[], (started: Comparison) => void] {
  const [held, setHeld] = useState<{ missionId: string | null; list: readonly Comparison[] }>({ missionId: null, list: [] });
  const ready = useAfterConversation();
  const add = useCallback((found: readonly Comparison[], owner: string) => setHeld((previous) => {
    const before = previous.missionId === owner ? previous.list : [];
    const groups = new Set(before.map(({ group }) => group));
    return {
      missionId: owner,
      list: [...before, ...found.filter(({ group }) => !groups.has(group))].sort((a, b) => a.started_at - b.started_at),
    };
  }), []);
  useEffect(() => {
    if (!missionId || !ready) return;
    let current = true;
    // Silent: a daemon older than the route has no comparison to show.
    pendingComparisons(missionId).then((found) => { if (current) add(found, missionId); }, () => {});
    return () => { current = false; };
  }, [missionId, ready, add]);
  const addOne = useCallback((started: Comparison) => add([started], started.mission_id), [add]);
  // Before the browser paints: the cards are never seen beside the exchange that replaces them.
  useLayoutEffect(() => {
    setHeld((now) => (now.list.some(({ group }) => kept.has(group))
      ? { ...now, list: now.list.filter(({ group }) => !kept.has(group)) } : now));
  }, [held, kept]);
  return [held.missionId === missionId ? held.list : NONE, addOne];
}

/** The rows of one answer and the words of its message under way; `over` once its turn ended. */
type Journal = { rows: { type: string; payload: unknown }[]; seen: Set<string>; draft: string; over: boolean };

export function useLiveComparison(initial: Comparison): {
  comparison: Comparison;
  /** When `comparison` was read: its durations run from there. */
  readAt: number;
  /** What the stream brought so far, by mission. */
  live: Readonly<Record<string, string>>;
  refresh: () => Promise<void>;
} {
  const { mission_id: origin, group } = initial;
  const [view, setView] = useState(() => ({ comparison: initial, readAt: Date.now() }));
  const [live, setLive] = useState<Readonly<Record<string, string>>>({});
  const journals = useRef(new Map<string, Journal>());
  const open = view.comparison.candidates.some(isOpen);

  const refresh = useCallback(async () => {
    // A failed read keeps what is shown: the next one is two seconds away.
    const comparison = await readComparison(origin, group).catch(() => null);
    if (comparison) setView({ comparison, readAt: Date.now() });
  }, [origin, group]);

  useEffect(() => {
    if (!open) return;
    let source: EventSource | null = null;
    let painting: ReturnType<typeof setTimeout> | null = null;
    const paintNow = () => {
      painting = null;
      setLive(Object.fromEntries([...journals.current].map(([id, { rows, draft }]) =>
        [id, [answerText(rows), draft].filter(Boolean).join('\n\n')])));
    };
    const paint = () => { painting ??= setTimeout(paintNow, PAINT_MS); };
    const journalOf = (missionId: string): Journal => {
      const journal = journals.current.get(missionId) ?? { rows: [], seen: new Set<string>(), draft: '', over: false };
      journals.current.set(missionId, journal);
      return journal;
    };
    const onEvent = (e: MessageEvent<string>) => {
      const { missionId, type, timestamp, payload } = JSON.parse(e.data) as { missionId: string; type: string; timestamp: number; payload: unknown };
      const journal = journalOf(missionId);
      // A stream that reopens replays the mission from its start.
      const key = `${type}@${timestamp}`;
      if (journal.seen.has(key)) return;
      journal.seen.add(key);
      journal.rows.push({ type, payload });
      // A draft still there when the turn ends is a message that was cut: no row will ever carry its words.
      journal.over = type === 'result';
      if (endsStreamingBubble(type) && !journal.over) journal.draft = '';
      paint();
    };
    const onDelta = (e: MessageEvent<string>) => {
      const frame = JSON.parse(e.data) as { missionId: string };
      const action = routeStreamDelta(frame, frame.missionId);
      if (action.kind !== 'push') return;
      const journal = journalOf(frame.missionId);
      // A turn played again starts its message over.
      journal.draft = applyStreamDelta(journal.over ? '' : journal.draft, action);
      journal.over = false;
      paint();
    };
    const ended = () => void refresh();
    const connect = () => {
      source?.close();
      source = new EventSource(comparisonStreamUrl(origin, group));
      source.addEventListener('event', onEvent);
      source.addEventListener('event_delta', onDelta);
      source.addEventListener('turn_complete', ended);
      source.addEventListener('mission_complete', ended);
      hold?.opened();
    };
    let hold: ReturnType<typeof holdWhileVisible> | null = null;
    connect();
    hold = holdWhileVisible({
      release: () => {
        if (!source) return 'none';
        source.close();
        source = null;
        return 'released';
      },
      resume: connect,
    });
    const poll = setInterval(() => {
      if (document.hidden) return;
      if (source?.readyState === CLOSED) connect();
      void refresh();
    }, REFRESH_MS);
    return () => {
      clearInterval(poll);
      if (painting) {
        // The last words of an answer that was cut exist nowhere else.
        clearTimeout(painting);
        paintNow();
      }
      hold?.dispose();
      source?.close();
    };
  }, [open, origin, group, refresh]);

  return { ...view, live, refresh };
}
