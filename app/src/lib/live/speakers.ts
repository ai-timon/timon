/**
 * The voices the chain may speak with, chosen like the engines: the one the
 * settings name when it can speak here, else the others in registration
 * order, said so. The product registers the system's voices; any other voice
 * (a local synthesis, a provider's) registers the same way.
 */
import type { LiveSpeaker } from './chain';
import type { Locality } from './registry';

export type LiveSpeakerEntry = {
  id: string;
  /** Read by a person: an interface string already translated. */
  label: string;
  locality: Locality;
  /** A speaker ready to talk, or null when this voice cannot speak here. `voiceName` narrows a system voice. */
  create(opts: { voiceName: string }): LiveSpeaker | null;
};

export type SpeakerChoice = {
  entry: LiveSpeakerEntry | null;
  speaker: LiveSpeaker | null;
  /** The voices passed over before the one chosen. */
  skipped: Array<{ id: string; label: string }>;
  /** The id the settings name, when no voice has it. */
  unknown: string | null;
};

const entries: LiveSpeakerEntry[] = [];

/** Registers a voice; the returned function takes it back. A second one with the same id replaces the first. */
export function registerLiveSpeaker(entry: LiveSpeakerEntry): () => void {
  const at = entries.findIndex((e) => e.id === entry.id);
  if (at >= 0) entries.splice(at, 1, entry);
  else entries.push(entry);
  return () => {
    const i = entries.indexOf(entry);
    if (i >= 0) entries.splice(i, 1);
  };
}

export function liveSpeakers(): readonly LiveSpeakerEntry[] {
  return [...entries];
}

/** The voice a call speaks with: `preferred` (an id, empty for none) first, then the others in order. */
export function chooseLiveSpeaker(preferred: string, voiceName: string, candidates: readonly LiveSpeakerEntry[] = entries): SpeakerChoice {
  const id = preferred.trim();
  const wanted = candidates.find((e) => e.id === id);
  const unknown = id && !wanted ? id : null;
  const order = wanted ? [wanted, ...candidates.filter((e) => e !== wanted)] : [...candidates];
  const skipped: SpeakerChoice['skipped'] = [];
  for (const entry of order) {
    const speaker = entry.create({ voiceName });
    if (speaker) return { entry, speaker, skipped, unknown };
    skipped.push({ id: entry.id, label: entry.label });
  }
  return { entry: null, speaker: null, skipped, unknown };
}
