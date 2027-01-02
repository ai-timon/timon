/**
 * What is typed in Settings and not saved yet, by setting key. Kept outside the
 * panel: in an island it goes away with the page on screen, and comes back on
 * the next one with what was being typed.
 *
 * Also carries the question asked before that is thrown away. The island's ×
 * belongs to the workspace, which knows nothing of the panel: it asks here, and
 * the panel on screen puts the question in front of the person.
 */
import { useSyncExternalStore } from 'react';

type Snapshot = {
  drafts: Readonly<Record<string, string>>;
  /** Closing was asked for with changes waiting; answers it. */
  answer: ((discard: boolean) => void) | null;
};

const EMPTY: Snapshot = { drafts: {}, answer: null };

let snapshot: Snapshot = EMPTY;
let panels = 0;
const listeners = new Set<() => void>();

function publish(next: Partial<Snapshot>): void {
  snapshot = { ...snapshot, ...next };
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function useSettingsDrafts(): Snapshot {
  return useSyncExternalStore(subscribe, () => snapshot, () => EMPTY);
}

export function settingsDrafts(): Readonly<Record<string, string>> {
  return snapshot.drafts;
}

export function hasSettingsDrafts(): boolean {
  return Object.keys(snapshot.drafts).length > 0;
}

/** `null` takes the draft back: the field shows the saved value again. */
export function setSettingsDraft(key: string, value: string | null): void {
  if (value === null) {
    if (!(key in snapshot.drafts)) return;
    const { [key]: _dropped, ...rest } = snapshot.drafts;
    publish({ drafts: rest });
  } else if (snapshot.drafts[key] !== value) {
    publish({ drafts: { ...snapshot.drafts, [key]: value } });
  }
}

export function clearSettingsDrafts(): void {
  if (hasSettingsDrafts()) publish({ drafts: {} });
}

/** The panel is on screen: it can ask. */
export function registerSettingsPanel(): () => void {
  panels += 1;
  let active = true;
  return () => {
    if (!active) return;
    active = false;
    panels -= 1;
    // Nobody is left to answer: what was typed stays.
    if (panels === 0) snapshot.answer?.(false);
  };
}

/**
 * Whether Settings may close. At once when nothing waits; otherwise the panel
 * asks, or `elsewhere` when none is on screen (an arrangement written over a
 * page that is not).
 */
export function askDiscardSettingsDrafts(elsewhere: () => Promise<boolean>): boolean | Promise<boolean> {
  if (!hasSettingsDrafts()) return true;
  if (panels === 0) return elsewhere();
  snapshot.answer?.(false);
  return new Promise((resolve) => {
    publish({
      answer: (discard) => {
        publish({ answer: null });
        resolve(discard);
      },
    });
  });
}
