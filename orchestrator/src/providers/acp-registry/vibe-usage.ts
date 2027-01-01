/**
 * The plan usage of Mistral Vibe, asked of Vibe itself.
 *
 * Mistral publishes no endpoint for what is left on a plan, and Timon holds none of Vibe's keys. Vibe
 * answers its own `/usage` command over ACP, without calling a model: a short session of the installed
 * program asks it, and the sentences it answers are read here. The parser is strict on purpose: a
 * wording it does not know is an error, never a figure.
 */

import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { accountUsage } from '../../backends/account-usage.js';
import { acpTransportOver, type AcpConversation } from '../../backends/acp/conversation-transport.js';
import { announcesSessionClose, RPC_AUTH_REQUIRED } from '../../backends/acp/driver.js';
import { AcpRpcError, AcpTransportError, type AcpRecord } from '../../backends/acp/transport.js';
import type { AccountUsage, UsageProbeOptions, UsageWindow } from '../../backends/types.js';
import { isUsageNotSignedInError, UsageNotSignedInError } from '../../backends/usage-error.js';
import { createSingleFlight } from '../../single-flight.js';

/* ── What `/usage` answers ──────────────────────────────────────────────── */

const SIGN_IN = 'Sign in to Mistral to see your Vibe plan usage.';

/** Accounts with no plan figures at all: no gauge, which is not an empty gauge. */
const NO_PLAN_USAGE: ReadonlySet<string> = new Set([
  'No Vibe plan usage to show. It needs a Vibe plan and a Mistral model.',
  'Your API key is billed per use, so there is no Vibe plan usage to show.',
  'Codestral keys have no Vibe plan usage to show.',
]);
const ONLY_MISTRAL_MODELS = 'Vibe plan usage only counts Mistral models. ';

const READ_FAILURES: ReadonlyMap<string, string> = new Map([
  ['Couldn\'t read your Vibe plan usage. Try again later.', 'Mistral Vibe could not read your plan usage: try again later'],
  ['Couldn\'t read your Vibe plan usage. Try again in a moment.', 'Mistral Vibe could not read your plan usage: try again in a moment'],
  ['Couldn\'t read your Team plan usage. Your admin can see it.', 'Mistral Vibe cannot read this Team plan\'s usage: its admin can see it'],
]);

const PAUSED = ' Vibe Code is paused until it resets.';
const PAY_AS_YOU_GO = ' Pay-as-you-go is on: usage past 100% is billed.';

const MONTH_LINE = /^Vibe plan: (\d{1,4})% used(?:, resets on (\d{1,2}) ([A-Z][a-z]{2}) (\d{4}))?\.(.*)$/;
const WEEK_LINE = /^- Week: (\d{1,4})% used(?:, resets (?:Mon|Tue|Wed|Thu|Fri|Sat|Sun) (\d{1,2}) ([A-Z][a-z]{2}) (\d{2}):(\d{2}))?\.(.*)$/;
const WEEK_NOT_STARTED = '- Week: starts with your next request.';
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const unrecognised = (): Error => new Error('Mistral Vibe gave a /usage answer Timon does not recognise');

/** The month's reset is a UTC date with no time: its midnight, or the next one once that has passed. */
function monthReset(day: number, monthName: string, year: number, now: number): string {
  const month = MONTHS.indexOf(monthName);
  const midnight = new Date(Date.UTC(year, month, day));
  if (month < 0 || midnight.getUTCMonth() !== month || midnight.getUTCDate() !== day) throw unrecognised();
  return (midnight.getTime() > now ? midnight : new Date(Date.UTC(year, month, day + 1))).toISOString();
}

/** The week's reset is a local time with no year: the year that puts it nearest to now. */
function weekReset(day: number, monthName: string, hour: number, minute: number, now: number): string {
  const month = MONTHS.indexOf(monthName);
  if (month < 0 || hour > 23 || minute > 59) throw unrecognised();
  const thisYear = new Date(now).getFullYear();
  const [nearest] = [thisYear - 1, thisYear, thisYear + 1]
    .map((year) => new Date(year, month, day, hour, minute))
    // A day the month does not have in that year rolls over into another one.
    .filter((date) => date.getMonth() === month && date.getDate() === day)
    .sort((a, b) => Math.abs(a.getTime() - now) - Math.abs(b.getTime() - now));
  if (!nearest) throw unrecognised();
  return nearest.toISOString();
}

/** Vibe goes past 100% only for a window it then calls paused or billed: full, for a gauge. */
function utilization(percent: number, pastFull: boolean): number {
  if (percent > 100 && !pastFull) throw unrecognised();
  return Math.min(percent, 100);
}

/**
 * The gauge Vibe's `/usage` answer describes, or null when the account has no plan figures.
 * Throws `UsageNotSignedInError` when Vibe asks for a sign-in, and an error for a failed reading or
 * any wording it does not know. No message carries the answer itself.
 */
export function parseVibeUsage(text: string, now: number): AccountUsage | null {
  const answer = text.trim();
  if (answer === SIGN_IN) throw new UsageNotSignedInError('Mistral Vibe is not signed in');
  if (NO_PLAN_USAGE.has(answer) || answer.startsWith(ONLY_MISTRAL_MODELS)) return null;
  const failure = READ_FAILURES.get(answer);
  if (failure) throw new Error(failure);

  const [first = '', second, ...more] = answer.split(/\r?\n/);
  const month = MONTH_LINE.exec(first);
  if (!month || more.length > 0) throw unrecognised();
  const [, used, day, monthName, year, after = ''] = month;
  if (after !== '' && after !== PAUSED && after !== PAY_AS_YOU_GO) throw unrecognised();
  const windows: Record<string, UsageWindow> = {
    monthly: {
      utilization: utilization(Number(used), after !== ''),
      resets_at: day ? monthReset(Number(day), monthName!, Number(year), now) : null,
    },
  };

  if (second === WEEK_NOT_STARTED) {
    windows.seven_day = { utilization: 0, resets_at: null };
  } else if (second !== undefined) {
    const week = WEEK_LINE.exec(second);
    if (!week) throw unrecognised();
    const [, weekUsed, weekDay, weekMonth, hour, minute, weekAfter = ''] = week;
    if (weekAfter !== '' && weekAfter !== PAUSED) throw unrecognised();
    windows.seven_day = {
      utilization: utilization(Number(weekUsed), weekAfter === PAUSED || after === PAY_AS_YOU_GO),
      resets_at: weekDay ? weekReset(Number(weekDay), weekMonth!, Number(hour), Number(minute), now) : null,
    };
  }
  // Vibe still serves a billed account past a full window: dated, that window would keep the backend
  // aside until its reset (`usageVerdict`).
  if (after === PAY_AS_YOU_GO) {
    for (const window of Object.values(windows)) if (window.utilization >= 100) window.resets_at = null;
  }
  return accountUsage(windows);
}

/* ── The session that asks ──────────────────────────────────────────────── */

/** Whole probe, start to kill: Vibe is a frozen Python program, slow to start cold. */
const PROBE_TIMEOUT_MS = 30_000;
const REQUEST_TIMEOUT_MS = 25_000;
/** The commands are announced right after `session/new` answers. */
const ANNOUNCE_TIMEOUT_MS = 5_000;
const CLOSE_TIMEOUT_MS = 2_000;
/** The longest known answer is under 250 characters. */
const MAX_ANSWER_CHARS = 2_000;

/** The deadline of the daemon's process, behind the probe's own. */
export const VIBE_USAGE_CONVERSATION_MS = PROBE_TIMEOUT_MS + 10_000;

const record = (value: unknown): AcpRecord | null =>
  (value !== null && typeof value === 'object' && !Array.isArray(value) ? value as AcpRecord : null);

/**
 * Whether the announced commands hold Vibe's own `/usage`. The description is checked too: before the
 * command existed, a skill of the person's named `usage` would be announced under the same name.
 */
function listsUsage(commands: unknown): boolean {
  return Array.isArray(commands) && commands.some((command) => {
    const row = record(command);
    return row?.name === 'usage' && /plan usage/i.test(String(row.description));
  });
}

export type VibeUsageOptions = {
  /** Opens the installed program in ACP mode, through the daemon. */
  open(): Promise<AcpConversation>;
  now?: () => number;
  timeoutMs?: number;
  announceMs?: number;
};

/** What a failed exchange tells the person: never the agent's own text. */
function explain(error: unknown): Error {
  if (error instanceof AcpRpcError) {
    return error.code === RPC_AUTH_REQUIRED
      ? new UsageNotSignedInError('Mistral Vibe is not signed in')
      : new Error(`Mistral Vibe refused the usage request (code ${error.code})`);
  }
  if (error instanceof AcpTransportError) {
    if (error.kind === 'timeout') return new Error('Mistral Vibe did not answer in time');
    if (error.kind === 'exited') return new Error('Mistral Vibe stopped before it reported its usage');
    return new Error('Mistral Vibe did not speak the Agent Client Protocol');
  }
  return error instanceof Error ? error : new Error('Mistral Vibe could not report its usage');
}

/** One session: the text Vibe answers to `/usage`. The process and its folder are gone on return. */
async function askUsage(opts: VibeUsageOptions): Promise<string> {
  /** By session: the announcement may be read before the reply that names the session is acted on. */
  const announced = new Map<string, boolean>();
  let heard = (): void => undefined;
  let asked: string | null = null;
  let answer = '';
  let overflow = false;
  const onSessionUpdate = (params: AcpRecord): void => {
    const update = record(params.update);
    if (typeof params.sessionId !== 'string' || !update) return;
    if (update.sessionUpdate === 'available_commands_update') {
      if (announced.size < 8) announced.set(params.sessionId, listsUsage(update.availableCommands));
      heard();
    } else if (update.sessionUpdate === 'agent_message_chunk' && params.sessionId === asked) {
      const text = record(update.content)?.text;
      if (typeof text !== 'string' || overflow) return;
      overflow = answer.length + text.length > MAX_ANSWER_CHARS;
      if (!overflow) answer += text;
    }
  };

  let channel: ReturnType<typeof acpTransportOver>;
  try {
    channel = acpTransportOver(await opts.open(), { requestTimeoutMs: REQUEST_TIMEOUT_MS, onSessionUpdate });
  } catch {
    throw new Error('Mistral Vibe could not be started');
  }
  const { transport } = channel;
  const scratch = await mkdtemp(join(tmpdir(), 'timon-vibe-usage-')).catch(() => null);
  let sessionId: string | null = null;
  let canClose = false;
  let over = false;
  let deadline: NodeJS.Timeout | undefined;
  const timedOut = new Promise<never>((_, reject) => {
    deadline = setTimeout(() => reject(new AcpTransportError('timeout', 'probe')), opts.timeoutMs ?? PROBE_TIMEOUT_MS);
  });
  timedOut.catch(() => undefined);

  const offersUsage = async (session: string): Promise<boolean> => {
    let late: NodeJS.Timeout | undefined;
    try {
      return await Promise.race([
        new Promise<boolean>((resolve) => {
          heard = () => { const found = announced.get(session); if (found !== undefined) resolve(found); };
          heard();
        }),
        new Promise<boolean>((resolve) => { late = setTimeout(() => resolve(false), opts.announceMs ?? ANNOUNCE_TIMEOUT_MS); }),
      ]);
    } finally {
      clearTimeout(late);
    }
  };

  try {
    const run = (async (): Promise<string> => {
      canClose = announcesSessionClose(await transport.initialize());
      sessionId = (await transport.newSession({ cwd: scratch ?? channel.cwd, mcpServers: [] })).sessionId;
      // An older Vibe would take `/usage` for a prompt, and spend the plan on it.
      if (!await offersUsage(sessionId)) {
        throw new Error('Mistral Vibe does not offer its /usage command: update it to 3.2.5 or later');
      }
      if (over) throw new AcpTransportError('timeout', 'probe');
      asked = sessionId;
      const { stopReason } = await transport.prompt(sessionId, [{ type: 'text', text: '/usage' }], REQUEST_TIMEOUT_MS);
      if (overflow) throw new Error('Mistral Vibe gave a /usage answer of an unexpected size');
      if (stopReason !== 'end_turn') throw new Error('Mistral Vibe did not finish its /usage answer');
      return answer;
    })();
    // A losing `run` must not surface as an unhandled rejection.
    run.catch(() => undefined);
    return await Promise.race([run, timedOut]);
  } catch (error) {
    throw explain(error);
  } finally {
    over = true;
    clearTimeout(deadline);
    if (sessionId !== null && canClose && transport.alive) {
      await transport.closeSession(sessionId, CLOSE_TIMEOUT_MS).catch(() => undefined);
    }
    await channel.stop().catch(() => undefined);
    // After the process: Windows refuses to remove the working folder of a running one.
    if (scratch) await rm(scratch, { recursive: true, force: true }).catch(() => undefined);
  }
}

/* ── The cache ──────────────────────────────────────────────────────────── */

/** A plan moves slowly and each reading starts Vibe: one every 15 minutes at most. */
const CACHE_TTL_MS = 15 * 60_000;
/** A failure is asked again sooner, but never at the gauge's polling rate. */
const ERROR_TTL_MS = 60_000;

/**
 * The reader of the account's gauge, with its cache and the one probe that may run at a time.
 * `force` (a person's ↻) skips the cache, a cached failure included. `notBefore` (a re-check of an
 * account that hit its limit then) only drops a reading taken earlier.
 */
export function createVibeUsage(opts: VibeUsageOptions): (options?: UsageProbeOptions) => Promise<AccountUsage | null> {
  const now = opts.now ?? Date.now;
  let cache: { at: number; usage: AccountUsage | null } | { at: number; error: unknown } | null = null;
  const single = createSingleFlight<AccountUsage | null>();

  return async (options = {}) => {
    if (options.force !== true && cache) {
      if ('usage' in cache) {
        const outdated = options.notBefore !== undefined && cache.at < options.notBefore;
        if (!outdated && now() - cache.at < CACHE_TTL_MS) return cache.usage;
      } else {
        // Signed out changes only when the person signs in, and then presses ↻.
        const ttl = isUsageNotSignedInError(cache.error) ? CACHE_TTL_MS : ERROR_TTL_MS;
        if (now() - cache.at < ttl) throw cache.error;
      }
    }
    return single(async () => {
      // Dated from its start: a limit hit while Vibe was answering is newer than what it said.
      const at = now();
      try {
        const usage = parseVibeUsage(await askUsage(opts), at);
        cache = { at, usage };
        return usage;
      } catch (error) {
        cache = { at: now(), error };
        throw error;
      }
    });
  };
}
