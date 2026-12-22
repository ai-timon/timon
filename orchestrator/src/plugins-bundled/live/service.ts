/**
 * The Live service: the ledger, the executor that does the work, and the
 * voice engines a call may use. Routes and tests drive it; it owns the only
 * path from a reserved job to a started one.
 */
import type { JobRow, LiveError, LiveLedger } from './ledger.js';
import type { LiveExecutor } from './executor.js';

export type Locality = 'local' | 'remote' | 'unknown';

/** The parts of a voice engine Timon knows the locality of. A part not
 *  listed is `unknown`, which strict local mode refuses like a remote one. */
export const ENGINE_PARTS: Readonly<Record<string, Locality>> = {
  simulation: 'local',
  'gpt-live': 'remote',
  // One speech model at the provider hears and speaks.
  'chatgpt-voice': 'remote',
  // The desktop app's sherpa dictation and Piper synthesis run on this machine.
  'sherpa-local': 'local',
  piper: 'local',
  // The desktop app's neural voice, whichever model it runs.
  'desktop-voice': 'local',
  // A dictation plugin that declared its audio stays in the page or goes to the daemon.
  'dictation-window': 'local',
  'dictation-daemon': 'local',
  'dictation-remote': 'remote',
  // The browser's recognition sends audio to its vendor.
  'web-speech': 'remote',
  // The browser's voices may be the system's or an online service: Timon cannot tell.
  'browser-voice': 'unknown',
  // The dialogue runs on whatever provider the daemon is set to: unknown until it says.
  'timon-dialogue': 'unknown',
};

export type EngineChoice = { id: string; parts?: { stt?: string; dialogue?: string; tts?: string } };

/** Every part an engine is made of, with where it runs. */
export function engineParts(engine: EngineChoice): Array<{ part: string; locality: Locality }> {
  const names = engine.id === 'chain'
    ? [engine.parts?.stt, engine.parts?.dialogue, engine.parts?.tts].map((p) => p ?? 'missing')
    : [engine.id];
  return names.map((part) => ({ part, locality: ENGINE_PARTS[part] ?? 'unknown' }));
}

/** What keeps a call from being "everything on this machine": the engine's
 *  parts that are not local, and the executor if it is not. */
export function strictLocalBlockers(engine: EngineChoice, executor: Pick<LiveExecutor, 'id' | 'local'>): string[] {
  const blockers = engineParts(engine).filter((p) => p.locality !== 'local').map((p) => p.part);
  if (!executor.local) blockers.push(`executor:${executor.id}`);
  return blockers;
}

export class LiveService {
  constructor(readonly ledger: LiveLedger, readonly executor: LiveExecutor) {}

  private readonly report = (id: string, result: Parameters<LiveLedger['recordResult']>[1]): void => { this.ledger.recordResult(id, result); };

  /** Hands a reserved job to the executor, once. */
  async dispatch(jobId: string): Promise<void> {
    const job = this.ledger.claim(jobId);
    if (!job) return;
    try {
      const receipt = await this.executor.start(job, this.report);
      this.ledger.started(job.id, receipt);
    } catch {
      this.ledger.uncertain(job.id);
    }
  }

  dispatchAll(jobs: readonly JobRow[]): void {
    for (const job of jobs) void this.dispatch(job.id);
  }

  /** At startup: settle what a stop left half-done, then hand over the jobs
   *  that were reserved and never taken. */
  recover(): { recovered: number; uncertain: number } {
    const counts = this.ledger.reconcile((job) => this.executor.find(job), (job) => this.executor.alive(job));
    for (const job of this.ledger.runningJobs()) this.executor.follow?.(job, this.report);
    this.dispatchAll(this.ledger.reservedJobs());
    return counts;
  }
}

export type { LiveError };
