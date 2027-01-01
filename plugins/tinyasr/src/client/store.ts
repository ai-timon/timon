/** What the daemon says of the models, shared by the engine and its panel, and the language this machine dictates in. */
import { machineLocalStorage, type ClientContext } from '@timon/system';
import type { Language } from '../assets.js';
import type { ModelState } from '../models.js';

export type { Language, ModelState };

export type Snapshot = {
  /** Whether this account may download and remove. */
  editable: boolean;
  models: readonly ModelState[];
};

const POLL_MS = 700;
const LANGUAGE_KEY = 'timon.dictation.tinyasr';

export const isLanguage = (value: unknown): value is Language => value === 'en' || value === 'fr';

export function createStore(api: ClientContext['api']) {
  let snapshot: Snapshot | null = null;
  let failed = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  /** An answer older than a later request's is dropped: a click must not be undone by the poll before it. */
  let asked = 0;
  const listeners = new Set<() => void>();
  const notify = () => { for (const listener of [...listeners]) listener(); };

  async function request(path: string, method: 'GET' | 'POST' | 'DELETE'): Promise<Snapshot | null> {
    const turn = asked += 1;
    clearTimeout(timer);
    let next: Snapshot | null = null;
    try {
      const response = await api(path, { method, cache: 'no-store' });
      if (response.ok) next = await response.json() as Snapshot;
    } catch {
      // Said by `failed`: the panel shows it, and the engine answers `unavailable`.
    }
    if (turn !== asked) return next;
    failed = next === null;
    if (next) snapshot = next;
    // Only while someone looks at it.
    if (listeners.size > 0 && snapshot?.models.some((model) => model.status === 'downloading')) {
      timer = setTimeout(() => { void refresh(); }, POLL_MS);
    }
    notify();
    return next;
  }

  const refresh = (): Promise<Snapshot | null> => request('models', 'GET');

  return {
    snapshot: (): Snapshot | null => snapshot,
    failed: (): boolean => failed,
    refresh,
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      void refresh();
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0) clearTimeout(timer);
      };
    },
    add: (language: Language) => request(`models/${language}`, 'POST'),
    remove: (language: Language) => request(`models/${language}`, 'DELETE'),

    async read(name: string): Promise<ArrayBuffer> {
      const response = await api(`files/${name}`, { cache: 'no-store' });
      if (!response.ok) throw new Error(`the daemon answered ${response.status}`);
      return response.arrayBuffer();
    },

    /** The language chosen in the panel; null: the one of the interface. */
    language(): Language | null {
      try {
        const value = machineLocalStorage()?.getItem(LANGUAGE_KEY);
        return isLanguage(value) ? value : null;
      } catch {
        return null;
      }
    },
    setLanguage(language: Language): void {
      try { machineLocalStorage()?.setItem(LANGUAGE_KEY, language); } catch { /* a locked storage: the interface's language stays */ }
      notify();
    },
  };
}

export type Store = ReturnType<typeof createStore>;

/**
 * The language a dictation runs in, `surface` being the interface's: the one
 * chosen, else the interface's when TinyASR knows it, else one that is
 * downloaded.
 */
export function effectiveLanguage(store: Pick<Store, 'language' | 'snapshot'>, surface: string | null): Language {
  const chosen = store.language();
  if (chosen) return chosen;
  const code = surface?.toLowerCase().split(/[-_]/)[0];
  if (isLanguage(code)) return code;
  return store.snapshot()?.models.find((model) => model.status === 'ready')?.language ?? 'en';
}
