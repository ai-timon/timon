/**
 * The voices the chain may speak with, chosen like the engines: the one the
 * settings name when it can speak here, else the others in registration
 * order, said so. The product registers the desktop's local voice, then the
 * system's; any other voice (a provider's) registers the same way.
 */
import type { LiveSpeaker } from './chain';
import type { Locality } from './registry';

export type LiveSpeakerEntry = {
  id: string;
  /** Read by a person: an interface string already translated. */
  label: string;
  locality: Locality;
  /** A speaker ready to talk, or null when this voice cannot speak here. `voiceName` narrows it to one voice or speaker. */
  create(opts: { voiceName: string }): LiveSpeaker | null;
  /** Whether `create` would give a voice now, without starting anything; absent: yes. */
  available?(opts: { voiceName: string }): boolean;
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

function ordered(id: string, candidates: readonly LiveSpeakerEntry[]): { wanted: LiveSpeakerEntry | undefined; order: LiveSpeakerEntry[] } {
  const wanted = candidates.find((e) => e.id === id);
  return { wanted, order: wanted ? [wanted, ...candidates.filter((e) => e !== wanted)] : [...candidates] };
}

/** The voice a call would speak with now, for display: nothing is opened to tell. */
export function expectedLiveSpeaker(preferred: string, voiceName: string, candidates: readonly LiveSpeakerEntry[] = entries): LiveSpeakerEntry | null {
  return ordered(preferred.trim(), candidates).order.find((e) => e.available?.({ voiceName }) ?? true) ?? null;
}

/** The voice a call speaks with: `preferred` (an id, empty for none) first, then the others in order. */
export function chooseLiveSpeaker(preferred: string, voiceName: string, candidates: readonly LiveSpeakerEntry[] = entries): SpeakerChoice {
  const id = preferred.trim();
  const { wanted, order } = ordered(id, candidates);
  const unknown = id && !wanted ? id : null;
  const skipped: SpeakerChoice['skipped'] = [];
  for (const entry of order) {
    const speaker = entry.create({ voiceName });
    if (speaker) return { entry, speaker, skipped, unknown };
    skipped.push({ id: entry.id, label: entry.label });
  }
  return { entry: null, speaker: null, skipped, unknown };
}
