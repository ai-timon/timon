/**
 * System area `browser-recordings`: the sealed store of the flows a person recorded in the
 * built-in browser. It stays with the browser, which also writes to it when a recording ends on
 * its own, so the recordings outlive the package that shows them. Which agent may turn one into
 * a skill stays the daemon's to say: it is checked again at every turn of that mission.
 */
import type { z } from 'zod';
import type { ApiErrorBody } from '../src/contract/api-error.js';
import type { BrowserRecordingMetadata, RecordedStep } from '../src/contract/browser-recordings.js';
import type { ProjectEventOrigin } from '../src/contract/origin.js';
import type { BrowserProfile } from './shared.js';

export type BrowserRecordingOrigin = ProjectEventOrigin;

export type BrowserRecordingOp = {
  op: 'mask';
  step: number;
} | {
  op: 'unmask';
  step: number;
} | {
  op: 'param';
  step: number;
  name: string;
} | { op: 'drop'; step: number; } | { op: 'rename'; step: number; name: string; } | { op: 'rename'; title: string; };

export type StoppedBrowserRecording = {
  recording: BrowserRecordingMetadata;
  /** The desktop had nothing left: the daemon had already saved this recording. */
  alreadySaved?: true;
};

/** What `timon.browser-recordings` holds. */
export interface SystemBrowserRecordings {
  BrowserRecordingPatch: z.ZodType<{
    ops: ({
      op: 'mask';
      step: number;
    } | {
      op: 'unmask';
      step: number;
    } | {
      op: 'param';
      step: number;
      name: string;
    } | { op: 'drop'; step: number; } | { op: 'rename'; step: number; name: string; } | { op: 'rename'; title: string; })[];
  }>;
  /** `conversionBackendRefusal` for the backend agent `agent` runs on (its config; the default when it names none). */
  conversionAgentRefusal: (agent: string) => string | null;
  deleteBrowserRecording: (meta: BrowserRecordingMetadata, origin: BrowserRecordingOrigin, reason?: 'deleted' | 'retention') => void;
  /** After its conversion mission ended, a recording keeps no step. */
  dropStepsOfLearnMission: (missionId: string) => void;
  /** A new recording starts: an earlier collection is no longer what a Stop refers to. */
  forgetCollectedBrowserRecording: (profileId: string) => void;
  getBrowserRecording: (id: unknown) => BrowserRecordingMetadata | undefined;
  /** Why this recording cannot be learned now, or null. */
  learnRefusal: (meta: BrowserRecordingMetadata) => ApiErrorBody | null;
  listBrowserRecordings: (filter: {
    ownerUserId: string;
    profileId?: string;
  }) => BrowserRecordingMetadata[];
  markBrowserRecordingLearning: (meta: BrowserRecordingMetadata, missionId: string, now?: number) => BrowserRecordingMetadata;
  noteCollectedBrowserRecording: (meta: BrowserRecordingMetadata) => void;
  patchBrowserRecording: (meta: BrowserRecordingMetadata, ops: readonly BrowserRecordingOp[], origin: BrowserRecordingOrigin, now?: number) => {
    recording: BrowserRecordingMetadata;
    steps: RecordedStep[];
  };
  publishBrowserRecordingLearned: (meta: BrowserRecordingMetadata, origin: BrowserRecordingOrigin) => void;
  /** A recording began on a profile: there is no recording row yet, only the profile. */
  publishBrowserRecordingStarted: (profile: BrowserProfile, origin: BrowserRecordingOrigin) => void;
  /**
   * Drafts (reviewed or not) older than the retention go; a learned recording loses its steps once its mission is
   * over, or at the latest after the retention.
   */
  purgeBrowserRecordings: (retentionDays: number, now?: number) => {
    deleted: number;
    dropped: number;
  };
  /** The raw steps, `null` once dropped. */
  readBrowserRecordingSteps: (meta: BrowserRecordingMetadata) => RecordedStep[] | null;
  /** The spawn failed: the recording goes back to what it was. */
  revertBrowserRecordingLearning: (previous: BrowserRecordingMetadata) => void;
  /** Seals what the desktop returned at stop. */
  saveBrowserRecording: (profile: BrowserProfile, raw: unknown, origin: BrowserRecordingOrigin, now?: number) => BrowserRecordingMetadata;
  /** The user's Stop: what the desktop hands back is sealed. */
  stopBrowserRecording: (profile: BrowserProfile, stop: () => Promise<unknown>, origin: BrowserRecordingOrigin) => Promise<StoppedBrowserRecording>;
}
