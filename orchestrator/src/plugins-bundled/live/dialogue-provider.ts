/**
 * Which provider and model hold Timon Live's dialogue: the ones the settings
 * name when they can run, else Timon's default provider, said so. No provider
 * is privileged by name; each is checked the same way (it can answer with no
 * tool at all, and its CLI is installed).
 */
import { DialogueUnavailable } from './dialogue.js';

export type DialogueProvider = {
  backend: string;
  /** Undefined: the provider's own default model. */
  model: string | undefined;
  /** Why the provider the settings name was passed over, for a person to read. */
  note: string | null;
};

export type ProviderChoice = {
  /** The provider the settings name; empty for Timon's default. */
  preferred: string;
  /** The model the settings name; empty for the provider's default. */
  model: string;
  /** Timon's default provider, or null when none is active. */
  defaultBackend: () => string | null;
  /** Null when the provider can hold the dialogue, else why not. */
  refusal: (backend: string) => string | null;
};

/**
 * The thinking level the settings name for the dialogue, or none (the model's
 * own). A plain word only: it reaches a CLI argument.
 */
export function readDialogueEffort(raw: string): string | undefined {
  const level = raw.trim().toLowerCase();
  return /^[a-z]{1,20}$/.test(level) ? level : undefined;
}

export function chooseDialogueProvider(choice: ProviderChoice): DialogueProvider {
  const preferred = choice.preferred.trim();
  const model = choice.model.trim() || undefined;
  let note: string | null = null;
  if (preferred) {
    const why = choice.refusal(preferred);
    if (why === null) return { backend: preferred, model, note: null };
    note = `${preferred}: ${why}`;
  }
  const fallback = choice.defaultBackend();
  if (!fallback) throw new DialogueUnavailable(note ?? 'no backend is active');
  const why = choice.refusal(fallback);
  if (why !== null) throw new DialogueUnavailable(note ? `${note}; ${fallback}: ${why}` : `${fallback}: ${why}`);
  // The model named goes with the provider named: on another provider it would mean nothing.
  return { backend: fallback, model: preferred ? undefined : model, note };
}
