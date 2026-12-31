/**
 * The account's blank widgets, as this page knows them: one list for every
 * card, read from the daemon and read again each time it says one changed (an
 * agent filled it, another window renamed it). Nothing is kept in the browser.
 */

export type BlankWidget = {
  id: string;
  title: string;
  /** The agent that filled it; `null` while it is blank. */
  author: string | null;
  /** Goes up with each content: the page is loaded again when it does. */
  revision: number;
  /** When the content was written, in milliseconds; `null` while it is blank. */
  updatedAt: number | null;
  /** The live data sources its page reads, by id. */
  sources: readonly string[];
};

/** `ctx.api`: a call to this package's own routes. */
export type Api = (path: string, init?: RequestInit) => Promise<Response>;
/** What a gesture gives back: done, or the daemon's answer to put into words. */
export type Outcome<T = null> = { ok: true; value: T } | { ok: false; status: number; body: unknown };

/** A daemon that is starting answers soon; a refusal (404, 403) is not asked again. */
const RETRY_MS = 10_000;

const ID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

let api: Api | null = null;
let widgets: readonly BlankWidget[] = [];
let latest = 0;
let retry: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

export const currentWidgets = (): readonly BlankWidget[] => widgets;

export function subscribeWidgets(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function publish(next: readonly BlankWidget[]): void {
  widgets = next;
  for (const listener of [...listeners]) listener();
}

/** One widget of an answer, or null: the id names a card and an address, so its shape is checked. */
export function readWidget(raw: unknown): BlankWidget | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { id, title, author, revision, updatedAt, sources } = raw as Record<string, unknown>;
  if (typeof id !== 'string' || !ID.test(id) || typeof title !== 'string' || typeof revision !== 'number') return null;
  return {
    id,
    title,
    author: typeof author === 'string' ? author : null,
    revision,
    updatedAt: typeof updatedAt === 'number' ? updatedAt : null,
    sources: Array.isArray(sources) ? sources.filter((source): source is string => typeof source === 'string') : [],
  };
}

/** Reads the list again. A daemon that did not answer leaves the cards as they are. */
export async function reloadWidgets(): Promise<void> {
  if (!api) return;
  const read = ++latest;
  clearTimeout(retry);
  let status = 0;
  let body: unknown = null;
  try {
    const response = await api('widgets', { cache: 'no-store' });
    status = response.status;
    body = await response.json().catch(() => null);
  } catch { /* the network: tried again below */ }
  if (read !== latest) return;
  const list = status === 200 ? (body as { widgets?: unknown } | null)?.widgets : null;
  if (Array.isArray(list)) {
    publish(list.map(readWidget).filter((widget): widget is BlankWidget => widget !== null));
  } else if (status === 0 || status >= 500) {
    retry = setTimeout(() => { void reloadWidgets(); }, RETRY_MS);
  }
}

/** Starts reading for one mount of the package; the returned function stops, and forgets what was read. */
export function connectWidgets(call: Api): () => void {
  api = call;
  void reloadWidgets();
  return () => {
    if (api !== call) return;
    api = null;
    forgetWidgets();
  };
}

/** Another person signed in on this page: the previous one's cards leave at once. */
export function forgetWidgets(): void {
  latest += 1;
  clearTimeout(retry);
  publish([]);
}

/** One call to the package's routes; `value` is the answer's body. */
export async function callApi(method: string, path: string, body?: unknown): Promise<Outcome<unknown>> {
  if (!api) return { ok: false, status: 0, body: null };
  try {
    const response = await api(path, {
      method,
      ...(method === 'GET' ? { cache: 'no-store' } : {}),
      ...(body === undefined ? {} : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
    });
    const answer: unknown = await response.json().catch(() => null);
    return response.ok ? { ok: true, value: answer } : { ok: false, status: response.status, body: answer };
  } catch {
    return { ok: false, status: 0, body: null };
  }
}

async function send(method: string, path: string, body?: unknown): Promise<Outcome<BlankWidget | null>> {
  const outcome = await callApi(method, path, body);
  return outcome.ok ? { ok: true, value: readWidget((outcome.value as { widget?: unknown } | null)?.widget) } : outcome;
}

const path = (id: string): string => `widgets/${encodeURIComponent(id)}`;

/** The daemon's own answer is painted at once: the `changed` signal that follows finds nothing left to do. */
function keep(outcome: Outcome<BlankWidget | null>): void {
  if (!outcome.ok || !outcome.value) return;
  const changed = outcome.value;
  latest += 1;
  publish(widgets.some(({ id }) => id === changed.id)
    ? widgets.map((widget) => (widget.id === changed.id ? changed : widget))
    : [...widgets, changed]);
}

export async function createWidget(title: string): Promise<Outcome<BlankWidget | null>> {
  const outcome = await send('POST', 'widgets', { title });
  keep(outcome);
  return outcome;
}

export async function renameWidget(id: string, title: string): Promise<Outcome<BlankWidget | null>> {
  const outcome = await send('PATCH', path(id), { title });
  keep(outcome);
  return outcome;
}

export async function emptyWidget(id: string): Promise<Outcome<BlankWidget | null>> {
  const outcome = await send('POST', `${path(id)}/empty`, {});
  keep(outcome);
  return outcome;
}

/** `onGone` runs while the card is still registered: the place it holds can be given to another one. */
export async function deleteWidget(id: string, onGone?: () => void): Promise<Outcome<BlankWidget | null>> {
  const outcome = await send('DELETE', path(id));
  // Already gone (another window deleted it) is what was asked for.
  if (outcome.ok || outcome.status === 404) {
    onGone?.();
    latest += 1;
    publish(widgets.filter((widget) => widget.id !== id));
    return { ok: true, value: null };
  }
  return outcome;
}
