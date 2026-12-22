/**
 * The voice engines Timon Live may use, and the rule that picks one for a
 * call. No engine is privileged by name: the product registers its chain
 * (dictation, dialogue model, synthesis) and its simulation; any other live
 * mode (a provider's native voice, a competitor's) registers the same way and
 * is chosen by the same rule.
 *
 * The rule: the engine the settings prefer when it can run, else the others
 * in registration order; with "local only", an engine with any part that may
 * leave this machine is skipped, and said so. Nothing is assumed available:
 * each engine answers for itself, within a deadline.
 */
import type { LiveEngine } from './engine';

export type Locality = 'local' | 'remote' | 'unknown';

/** What the server records of an engine, and checks in strict local mode. */
export type EngineDeclaration = { id: string; parts?: { stt?: string; dialogue?: string; tts?: string } };

export type EngineAvailability = { ok: true } | { ok: false; reason: string };

export type LiveEngineEntry = {
  id: string;
  /** Read by a person: an interface string already translated. */
  label: string;
  /** Where its parts run, as far as the window can tell. */
  locality(): Locality;
  declaration(): EngineDeclaration;
  availability(): Promise<EngineAvailability>;
  create(): LiveEngine;
};

export type EngineRule = {
  /** An engine id, or `auto` for registration order. */
  preferred: string;
  localOnly: boolean;
};

export type EngineChoice = {
  entry: LiveEngineEntry | null;
  /** The engines passed over before the one chosen, and why. */
  skipped: Array<{ id: string; label: string; reason: string }>;
};

/** An engine that does not say within this whether it can run cannot, for this call. */
export const AVAILABILITY_DEADLINE_MS = 4_000;

const entries: LiveEngineEntry[] = [];

/** Registers an engine; the returned function takes it back. A second one with the same id replaces the first. */
export function registerLiveEngine(entry: LiveEngineEntry): () => void {
  const at = entries.findIndex((e) => e.id === entry.id);
  if (at >= 0) entries.splice(at, 1, entry);
  else entries.push(entry);
  return () => {
    const i = entries.indexOf(entry);
    if (i >= 0) entries.splice(i, 1);
  };
}

export function liveEngines(): readonly LiveEngineEntry[] {
  return [...entries];
}

async function within(entry: LiveEngineEntry, ms: number): Promise<EngineAvailability> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<EngineAvailability>((resolve) => { timer = setTimeout(() => resolve({ ok: false, reason: 'no-answer' }), ms); });
  try {
    return await Promise.race([entry.availability().catch((): EngineAvailability => ({ ok: false, reason: 'failed' })), late]);
  } finally {
    clearTimeout(timer);
  }
}

/** The engine a call opens with under `rule`, among `candidates` (the registered ones by default). */
export async function chooseLiveEngine(
  rule: EngineRule,
  candidates: readonly LiveEngineEntry[] = entries,
  deadlineMs = AVAILABILITY_DEADLINE_MS,
): Promise<EngineChoice> {
  const preferred = candidates.find((e) => e.id === rule.preferred);
  const order = preferred ? [preferred, ...candidates.filter((e) => e !== preferred)] : [...candidates];
  const skipped: EngineChoice['skipped'] = [];
  for (const entry of order) {
    if (rule.localOnly && entry.locality() !== 'local') {
      skipped.push({ id: entry.id, label: entry.label, reason: 'not-local' });
      continue;
    }
    const availability = await within(entry, deadlineMs);
    if (availability.ok) return { entry, skipped };
    skipped.push({ id: entry.id, label: entry.label, reason: availability.reason });
  }
  return { entry: null, skipped };
}

/** For tests: an empty registry. */
export function resetLiveEnginesForTests(): void {
  entries.splice(0, entries.length);
}
