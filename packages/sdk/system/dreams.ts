import type { DreamProposalRow } from './rows.js';
import type { DbViewer } from './shared.js';

/** What `timon.dreams` holds. */
export interface SystemDreams {
  /** What this caller may review, by default the queue: pending, and snoozed ones that are due. */
  list: (viewer: DbViewer | null, status?: string) => {
    dreams: DreamProposalRow[];
    active: number;
  };
  /** `null` when this caller sees no such dream. */
  decide: (viewer: DbViewer | null, id: number, status: 'accepted' | 'rejected' | 'snoozed', snoozeUntil: number | null) => DreamProposalRow | null;
  /**
   * ON/OFF toggle of dreaming, persistent and read EVERY night (runtime, without restart) — e.g. disable it during
   * holidays so as not to pile up leads to handle.
   */
  isDreamEnabled: () => boolean;
  setDreamEnabled: (enabled: boolean) => void;
  /** Raw read of the file (for the UI editor). */
  readDreamInstructionsRaw: () => string;
  /** Write (from the UI editor). */
  writeDreamInstructions: (text: string) => void;
  /** Triggers an immediate pass (test / backfill via endpoint). */
  runDreamNow: () => Promise<{
    improve: number;
    opportunity: number;
  }>;
  /** Backfill / manual trigger (debug endpoint). force=true = score everything. */
  runScoringNow: (force?: boolean) => Promise<{
    scored: number;
    skipped: number;
  }>;
  /** The two nightly passes, until the package unloads, and the template of the instructions they read. */
  startNightly: () => void;
}
