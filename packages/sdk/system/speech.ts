export type TtsSource = 'external' | 'container' | 'none';

/** What `timon.speech` holds. */
export interface SystemSpeech {
  /** Read now: the URL is a setting, the stack a file on disk. */
  service: () => {
    repoRoot: string;
    composeFile: string;
    containers: boolean;
    /** Why this daemon may not use containers, when a rule says so. */
    suppressed: string | null;
    source: TtsSource;
    url: string | null;
  };
}
