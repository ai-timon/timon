/**
 * What the Agents graph writes on a node: one caption under it, and at most
 * two letters inside it. The full name and the project stay in the tooltip.
 */
import { graphemes } from './intl';

export type LabelNode = {
  id: string;
  kind: string;
  isMain?: boolean;
  project?: string | null;
  pole?: { name: string } | null;
  /** On the grouping node of a project nobody leads. */
  projectGroup?: { name: string } | null;
  /** The display name the user gave the agent, when it has one. */
  displayName?: string | null;
};

export const CAPTION_MAX = 18;

/** Cut between graphemes: a display name may end on an emoji or an accent. */
export function truncate(s: string, max = CAPTION_MAX): string {
  if (max <= 0) return '';
  const chars = graphemes(s);
  return chars.length > max ? chars.slice(0, max - 1).join('').trimEnd() + '…' : s;
}

/** A project's orchestrator: the name says nothing its project does not. */
export function leadsItsProject(d: LabelNode): boolean {
  return !d.isMain && !!d.project && d.kind === 'orchestrator';
}

/** Caption under the node: the pole's name for a pole, the name the user
 *  gave the agent when it has one, the project for its orchestrator, the
 *  agent's identifier otherwise. */
export function nodeCaption(d: LabelNode): string {
  if (d.pole) return truncate(d.pole.name);
  if (d.projectGroup) return truncate(d.projectGroup.name);
  if (d.displayName) return truncate(d.displayName);
  if (leadsItsProject(d)) return truncate(d.project!);
  return truncate(d.id);
}

/** The agent's whole name, for a tooltip or a screen reader: never the project standing in for it. */
export function nodeName(d: LabelNode): string {
  return d.pole?.name ?? d.projectGroup?.name ?? d.displayName ?? d.id;
}

/** Two letters for a node without a picture: `web-shop` → `WS`,
 *  `_main.perso` → `MP`, `timon` → `TI`. */
export function initials(name: string): string {
  // Letters and digits only, read by grapheme: a display name may hold
  // punctuation and emoji (`Ada (v2) 🚀` → `AV`), and an accent typed as a
  // separate mark belongs to its letter. NFC gives both spellings of a name
  // the same initials.
  const words = name.normalize('NFC').split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean).map(graphemes);
  if (!words.length) return '?';
  if (words.length === 1) return words[0]!.slice(0, 2).join('').toUpperCase();
  return (words[0]![0]! + words[1]![0]!).toUpperCase();
}

/** Letters inside a node without a picture: its caption's initials. */
export function nodeInitials(d: LabelNode): string {
  if (d.pole) return initials(d.pole.name);
  if (d.projectGroup) return initials(d.projectGroup.name);
  return initials(d.displayName || (leadsItsProject(d) ? d.project! : d.id));
}
