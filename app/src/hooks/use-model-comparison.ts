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
  answerText, comparisonStreamUrl, isOpen, keptWork, readComparison, readComparisons, type Comparison, type KeptWork,
} from '@/lib/model-comparison';
import { permissionAfter, permissionOf, type PermissionView } from '@/lib/permission-card';
import { applyStreamDelta, endsStreamingBubble, routeStreamDelta } from '@/lib/stream-delta';

const REFRESH_MS = 2_000;
/** Words arrive by the dozen per second, for three answers at once. */
const PAINT_MS = 80;
/** `EventSource.CLOSED`: the browser gave up, and will not come back alone. */
const CLOSED = 2;
/** One and the same list on every render: the thread follows its end again whenever the list changes. */
const NONE: readonly Comparison[] = [];

export type Comparisons = {
  /** The ones still waiting for a choice, or whose copies were thrown away. */
  pending: readonly Comparison[];
  /** The one just started, or its latest state. */
  show: (comparison: Comparison) => void;
  /** What each kept result brought in the project, by comparison. */
  works: ReadonlyMap<string, KeptWork>;
  /** Called before the exchange shows: the daemon no longer knows the files once their copy is gone. */
  rememberWork: (group: string, work: KeptWork) => void;
};

/**
 * The comparisons of `missionId`. `kept`: the ones the thread holds an answer of. They leave
 * as the answer shows, and for good: editing it out of the
 * thread does not bring a choice already made back.
 */
export function useComparisons(missionId: string | null, kept: ReadonlySet<string>): Comparisons {
  const [held, setHeld] = useState<{ missionId: string | null; list: readonly Comparison[] }>({ missionId: null, list: [] });
  const [works, setWorks] = useState<ReadonlyMap<string, KeptWork>>(new Map());
  const ready = useAfterConversation();
  const rememberWork = useCallback((group: string, work: KeptWork) => setWorks((now) => new Map(now).set(group, work)), []);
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
    readComparisons(missionId).then((found) => {
      if (!current) return;
      add(found.filter((one) => one.kept === null), missionId);
      const arrived = found.flatMap((one) => {
        const work = keptWork(one, one.kept, null);
        return work ? [[one.group, work] as const] : [];
      });
      // What this page already knows says more: the files themselves.
      if (arrived.length > 0) setWorks((now) => new Map([...arrived, ...now]));
    }, () => {});
    return () => { current = false; };
  }, [missionId, ready, add]);
  const show = useCallback((comparison: Comparison) => {
    const { group, mission_id } = comparison;
    setHeld((now) => (now.missionId === mission_id ? { ...now, list: now.list.filter((one) => one.group !== group) } : now));
    add([comparison], mission_id);
  }, [add]);
  // Before the browser paints: the cards are never seen beside the exchange that replaces them.
  useLayoutEffect(() => {
    setHeld((now) => (now.list.some(({ group }) => kept.has(group))
      ? { ...now, list: now.list.filter(({ group }) => !kept.has(group)) } : now));
  }, [held, kept]);
  return { pending: held.missionId === missionId ? held.list : NONE, show, works, rememberWork };
}

/** What the stream brought of one model. */
export type Live = {
  text: string;
  /** It did something, if only without a word. */
  began: boolean;
  /** What it waits for the person to allow, the oldest first. */
  asks: readonly PermissionView[];
};

/** The rows of one answer and the words of its message under way; `over` once its turn ended. */
type Journal = { rows: { type: string; payload: unknown }[]; seen: Set<string>; draft: string; over: boolean; asks: PermissionView[] };

export function useLiveComparison(initial: Comparison): {
  comparison: Comparison;
  /** When `comparison` was read: its durations run from there. */
  readAt: number;
  /** What the stream brought so far, by mission. */
  live: Readonly<Record<string, Live>>;
  refresh: () => Promise<void>;
} {
  const { mission_id: origin, group } = initial;
  const atWork = initial.mode === 'work';
  const [view, setView] = useState(() => ({ comparison: initial, readAt: Date.now() }));
  const [live, setLive] = useState<Readonly<Record<string, Live>>>({});
  const journals = useRef(new Map<string, Journal>());
  const open = view.comparison.candidates.some(isOpen);

  const refresh = useCallback(async () => {
    // A failed read keeps what is shown: the next one is two seconds away.
    const comparison = await readComparison(origin, group).catch(() => null);
    if (comparison) setView({ comparison, readAt: Date.now() });
  }, [origin, group]);
  const openIds = useRef<string[]>([]);
  openIds.current = view.comparison.candidates.filter(isOpen).map(({ mission_id }) => mission_id);

  useEffect(() => {
    if (!open) return;
    let source: EventSource | null = null;
    let painting: ReturnType<typeof setTimeout> | null = null;
    const paintNow = () => {
      painting = null;
      setLive(Object.fromEntries([...journals.current].map(([id, { rows, draft, asks }]) => [id, {
        text: [answerText(rows), draft].filter(Boolean).join('\n\n'),
        began: draft !== '' || rows.some(({ type }) => type === 'assistant'),
        asks: asks.filter(({ state }) => state === 'pending'),
      }])));
    };
    const paint = () => { painting ??= setTimeout(paintNow, PAINT_MS); };
    const journalOf = (missionId: string): Journal => {
      const journal = journals.current.get(missionId) ?? { rows: [], seen: new Set<string>(), draft: '', over: false, asks: [] };
      journals.current.set(missionId, journal);
      return journal;
    };
    const onEvent = (e: MessageEvent<string>) => {
      const { missionId, type, timestamp, payload } = JSON.parse(e.data) as { missionId: string; type: string; timestamp: number; payload: unknown };
      const journal = journalOf(missionId);
      if (type.startsWith('permission_')) {
        // Two commands may be asked for in the same instant: a card is known by its id, not its time.
        const asked = type === 'permission_request' ? permissionOf(payload) : null;
        if (asked && !journal.asks.some(({ request_id }) => request_id === asked.request_id)) journal.asks.push(asked);
        // The end of a card is replayed after its opening: it leaves as it did.
        journal.asks = journal.asks.map((ask) => permissionAfter(ask, type, payload));
        paint();
        return;
      }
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
      // A model that ended while nothing listened is no longer in the stream.
      if (atWork) source.addEventListener('open', ended);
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
      const lost = source?.readyState === CLOSED;
      if (lost) connect();
      // Reading models at work has git compare every copy: only when one may have
      // ended, its last event being there before the daemon says so.
      if (!atWork || lost || openIds.current.some((id) => journals.current.get(id)?.over)) void refresh();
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
  }, [open, atWork, origin, group, refresh]);

  return { ...view, live, refresh };
}
