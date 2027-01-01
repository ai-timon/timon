import type { ChildProcess } from 'node:child_process';
import type { Host } from './shared.js';

/** What `timon.host` holds. */
export interface SystemHost {
  /** The one the kernel runs on. */
  getHost: () => Host;
  /**
   * The executable name of one live process (`grepai.exe` on Windows, `grepai` elsewhere), `''` when no process
   * has that pid, null when that cannot be told.
   */
  processImage: (host: Pick<Host, 'platform' | 'exec'>, pid: number) => string | null;
  /** An environment for a program it starts: the system's variables, none of the daemon's own. */
  systemEnv: (source?: NodeJS.ProcessEnv, opts?: {
    platform?: NodeJS.Platform;
  }) => NodeJS.ProcessEnv;
  /** Ends a program started as a group, and what it started. */
  stopProcessGroup: (child: ChildProcess, signal: NodeJS.Signals, platform?: NodeJS.Platform) => void;
  /** A folder only the daemon's account reads. */
  ensurePrivateDir: (dir: string, platform?: NodeJS.Platform) => string;
  /** Where a package keeps its working files, under the Timon home. */
  homeFolder: (name: string) => string;
}
