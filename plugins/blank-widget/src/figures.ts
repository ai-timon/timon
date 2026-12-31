/**
 * The figures a card posts into its page, which has no network of its own.
 *
 * Read from the daemon while the card is on screen, and only then: at once, at
 * the interval the daemon gives, and when it says a source moved. A card in a
 * hidden tab or scrolled away asks for nothing, and reads again the moment it
 * is back.
 */
import { useEffect, useState, type RefObject } from 'react';
import { callApi, type BlankWidget } from './widgets.js';

export type Reading = {
  status: 'live' | 'waiting' | 'failing' | 'off' | 'denied';
  title: string | null;
  /** When `value` was read, in milliseconds; `null` while there is none. */
  at: number | null;
  value: unknown;
};
/** What `timon.onData` hands to the page, as the daemon answers it. */
export type Figures = { sources: Record<string, Reading>; values: unknown; valuesAt: number | null };
/** `unreachable`: the daemon did not answer last time, and the figures are the ones before. */
export type FiguresState = { figures: Figures | null; unreachable: boolean };

/** A daemon that does not answer is asked again after this. */
const RETRY_SECONDS = 10;
/** Values an agent sends are announced: this is for the announcement a dropped stream lost. */
const VALUES_SECONDS = 60;
const NOTHING: FiguresState = { figures: null, unreachable: false };

/** The payload of `data`: a source that moved, or a widget whose agent sent new values. */
type Moved = { source?: unknown; widget?: unknown };
const listeners = new Set<(moved: Moved) => void>();

/** The daemon's `data` signal, handed to the cards on screen. */
export function figuresMoved(payload: unknown): void {
  const moved: Moved = payload && typeof payload === 'object' ? payload : {};
  for (const listener of [...listeners]) listener(moved);
}

function readAnswer(body: unknown): { figures: Figures; waitSeconds: number | null } | null {
  const { data, refreshSeconds } = (body ?? {}) as { data?: Partial<Figures>; refreshSeconds?: unknown };
  if (!data || typeof data.sources !== 'object' || data.sources === null) return null;
  const figures: Figures = { sources: data.sources, values: data.values ?? null, valuesAt: data.valuesAt ?? null };
  const idle = figures.valuesAt === null ? null : VALUES_SECONDS;
  return { figures, waitSeconds: typeof refreshSeconds === 'number' ? Math.max(2, refreshSeconds) : idle };
}

/** Whether `ref` is on screen, in a window that is. */
export function useOnScreen(ref: RefObject<HTMLElement | null>): boolean {
  const [inView, setInView] = useState(typeof IntersectionObserver !== 'function');
  const [shown, setShown] = useState(() => !document.hidden);
  useEffect(() => {
    const onVisible = () => setShown(!document.hidden);
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, []);
  useEffect(() => {
    const element = ref.current;
    if (!element || typeof IntersectionObserver !== 'function') return;
    const observer = new IntersectionObserver((entries) => setInView(entries.at(-1)?.isIntersecting ?? false));
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);
  return inView && shown;
}

/**
 * The figures of one page, the last ones kept while the card is away. The
 * caller mounts it again for a new page, which may read other sources.
 */
export function useFigures({ id, sources }: Pick<BlankWidget, 'id' | 'sources'>, active: boolean): FiguresState {
  const [state, setState] = useState(NOTHING);
  const bound = sources.join(' ');
  useEffect(() => {
    if (!active) return;
    let stopped = false;
    let running = false;
    let again = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const read = async (): Promise<void> => {
      if (running) { again = true; return; }
      running = true;
      clearTimeout(timer);
      const outcome = await callApi('GET', `widgets/${encodeURIComponent(id)}/data`);
      running = false;
      if (stopped) return;
      const answer = outcome.ok ? readAnswer(outcome.value) : null;
      // A widget that is gone or was emptied leaves the screen by itself: only an outage is said, and asked again.
      const refused = !outcome.ok && outcome.status >= 400 && outcome.status < 500 && outcome.status !== 429;
      if (answer) setState({ figures: answer.figures, unreachable: false });
      else if (!refused) setState((last) => ({ ...last, unreachable: true }));
      if (again) {
        again = false;
        void read();
        return;
      }
      const wait = answer ? answer.waitSeconds : refused ? null : RETRY_SECONDS;
      if (wait !== null) timer = setTimeout(() => { void read(); }, wait * 1000);
    };
    const heard = ({ source, widget }: Moved): void => {
      if (widget === id || (typeof source === 'string' && bound.split(' ').includes(source))) void read();
    };
    listeners.add(heard);
    void read();
    return () => {
      stopped = true;
      clearTimeout(timer);
      listeners.delete(heard);
    };
  }, [id, bound, active]);
  return state;
}
