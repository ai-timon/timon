import { useSyncExternalStore } from 'react';

import { readDirectories } from '@/lib/directory-pick';
import { machineLocalStorage } from '@/lib/machines/machine-storage';

/**
 * Preferences of the audio panel and its pop-ups, kept on this computer like
 * push-to-talk. Voices and fonts differ from one machine to the next, so they
 * do not belong in the daemon's settings. No secret lives here.
 */

const KEY = 'timon.audio.preferences.v1';

export const FONT_CHOICES = ['theme', 'system', 'serif'] as const;
export type FontChoice = typeof FONT_CHOICES[number];

export const FONT_STACKS: Record<FontChoice, string | undefined> = {
  theme: undefined,
  system: 'system-ui, sans-serif',
  serif: 'Georgia, "Times New Roman", serif',
};

export const BOUNDS = {
  rate: [0.5, 2],
  volume: [0, 1],
  fontSize: [12, 18],
  width: [320, 720],
  height: [360, 900],
} as const;

export type AudioPreferences = {
  /** `SpeechSynthesisVoice.voiceURI`; null = the system's choice. */
  voiceURI: string | null;
  rate: number;
  volume: number;
  font: FontChoice;
  fontSize: number;
  /** Pop-up size in pixels, further clamped to the screen when painted. */
  width: number;
  height: number;
};

export const DEFAULT_PREFERENCES: AudioPreferences = {
  voiceURI: null,
  rate: 1,
  volume: 1,
  font: 'theme',
  fontSize: 13,
  width: 420,
  height: 560,
};

function bounded(value: unknown, key: keyof typeof BOUNDS): number {
  const [min, max] = BOUNDS[key];
  return typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : DEFAULT_PREFERENCES[key];
}

function sanitize(value: unknown): AudioPreferences {
  const v = (value && typeof value === 'object' ? value : {}) as Partial<Record<keyof AudioPreferences, unknown>>;
  return {
    voiceURI: typeof v.voiceURI === 'string' && v.voiceURI ? v.voiceURI : null,
    rate: bounded(v.rate, 'rate'),
    volume: bounded(v.volume, 'volume'),
    font: FONT_CHOICES.includes(v.font as FontChoice) ? v.font as FontChoice : DEFAULT_PREFERENCES.font,
    fontSize: bounded(v.fontSize, 'fontSize'),
    width: bounded(v.width, 'width'),
    height: bounded(v.height, 'height'),
  };
}

function storage(): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    return machineLocalStorage();
  } catch {
    return null;
  }
}

export function loadPreferences(store: Storage | null = storage()): AudioPreferences {
  try {
    const raw = store?.getItem(KEY);
    return raw ? sanitize(JSON.parse(raw)) : DEFAULT_PREFERENCES;
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

let current: AudioPreferences | null = null;
const listeners = new Set<() => void>();

export function savePreferences(next: AudioPreferences, store: Storage | null = storage()): void {
  const clean = sanitize(next);
  current = clean;
  try {
    const isDefault = (Object.keys(DEFAULT_PREFERENCES) as Array<keyof AudioPreferences>)
      .every((key) => clean[key] === DEFAULT_PREFERENCES[key]);
    if (isDefault) store?.removeItem(KEY);
    else store?.setItem(KEY, JSON.stringify(clean));
  } catch {
    // Quota or disabled storage: the choice holds until the reload.
  }
  for (const listener of [...listeners]) listener();
}

export function currentPreferences(): AudioPreferences {
  if (typeof window === 'undefined') return DEFAULT_PREFERENCES;
  current ??= loadPreferences();
  return current;
}

export function usePreferences(): AudioPreferences {
  return useSyncExternalStore(
    (listener) => { listeners.add(listener); return () => { listeners.delete(listener); }; },
    currentPreferences,
    () => DEFAULT_PREFERENCES,
  );
}

/** The inline style of a pop-up: the chosen size, never larger than the screen. */
export function popupStyle(preferences: AudioPreferences) {
  return {
    width: `min(${preferences.width}px, 95vw)`,
    maxWidth: '95vw',
    maxHeight: `min(${preferences.height}px, 90vh)`,
    fontFamily: FONT_STACKS[preferences.font],
    fontSize: preferences.fontSize,
  };
}

/** Voice, rate and volume of the system's speech synthesis. */
export function applyVoice(
  utterance: SpeechSynthesisUtterance,
  voices: readonly SpeechSynthesisVoice[],
  preferences: AudioPreferences = currentPreferences(),
): void {
  const voice = preferences.voiceURI ? voices.find((v) => v.voiceURI === preferences.voiceURI) : undefined;
  if (voice) {
    utterance.voice = voice;
    utterance.lang = voice.lang;
  }
  utterance.rate = preferences.rate;
  utterance.volume = preferences.volume;
}

export type FolderStatus = 'ok' | 'unavailable' | 'unknown';

/** Whether the daemon can list the folder. A read: it grants and moves nothing. */
export async function checkFolder(path: string, fetcher: typeof fetch = fetch): Promise<FolderStatus> {
  const read = await readDirectories(path, fetcher);
  if (read.ok) return 'ok';
  return read.error === 'not_found' || read.error === 'not_a_directory' || read.error === 'unreadable' ? 'unavailable' : 'unknown';
}
