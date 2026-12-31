/**
 * What a page is given to redraw itself: the current values of the sources it
 * was filled with, and the figures its agent sends.
 *
 * Nothing is read on a schedule here. The card asks while it is on screen, and
 * is told when a source moves (`data`); the daemon keeps each value for the
 * source's own interval, so asking again costs nothing.
 */
import type { Store, WidgetRow } from './store.js';
import type { Context } from './timon.js';

/** A source that has not answered by then is shown as it last was; the card asks again. */
const PATIENCE_MS = 2_500;
const ASK_AGAIN_SECONDS = 3;
/** A source that is gone or refused comes back by itself: the daemon says so. This is for the one time it could not. */
const IDLE_SECONDS = 60;
/** A plugin's last value is kept for the day it stops answering, not as a history. */
const KEEP_EVERY_MS = 60_000;

type Reading = Awaited<ReturnType<Context['timon']['data-sources']['read']>>;

export type Snapshot = {
  /** By source id: its value, when it was read, and whether it still answers. */
  sources: Record<string, Reading>;
  /** The figures of `PUT /widgets/:id/data`, `null` until there are some. */
  values: unknown;
  valuesAt: number | null;
};

const late = (ms: number): Promise<null> => new Promise((resolve) => { setTimeout(() => resolve(null), ms).unref(); });
/** Timon's own sources have no plugin to lose. */
const fromPlugin = (id: string): boolean => id.includes('/');

export function createLive(ctx: Context, store: Store) {
  const catalogue = ctx.timon['data-sources'];

  async function read(owner: string, id: string): Promise<{ reading: Reading; again: boolean }> {
    const answer = await Promise.race([catalogue.read(owner, id), late(PATIENCE_MS)]);
    const reading: Reading = answer ?? { status: 'waiting', title: null, at: null, value: null };
    if (!fromPlugin(id)) return { reading, again: answer === null };
    if (reading.status === 'denied') {
      store.forgetReading(owner, id);
    } else if (reading.at !== null) {
      store.keepReading(owner, id, { title: reading.title ?? id, value: reading.value, at: reading.at }, KEEP_EVERY_MS);
    } else {
      const last = store.lastReading(owner, id);
      if (last) return { reading: { ...reading, ...last }, again: answer === null };
    }
    return { reading, again: answer === null };
  }

  return {
    /** The values of one widget now, and in how many seconds to ask again (`null`: only when told). */
    async snapshot(owner: string, row: WidgetRow): Promise<{ data: Snapshot; refreshSeconds: number | null }> {
      const every = new Map(catalogue.list(owner).map((source) => [source.id, source.refreshSeconds]));
      const answers = await Promise.all(row.sources.map(async (id) => ({ id, ...await read(owner, id) })));
      const waits = answers.map(({ id, again }) => (again ? ASK_AGAIN_SECONDS : every.get(id) ?? IDLE_SECONDS));
      return {
        data: {
          sources: Object.fromEntries(answers.map(({ id, reading }) => [id, reading])),
          values: row.figures === null ? null : JSON.parse(row.figures) as unknown,
          valuesAt: row.figures_at,
        },
        refreshSeconds: waits.length ? Math.min(...waits) : null,
      };
    },
  };
}

export type Live = ReturnType<typeof createLive>;
