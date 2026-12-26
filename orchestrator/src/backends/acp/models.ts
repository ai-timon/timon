/**
 * The models an ACP agent says it can run, asked of the agent itself.
 *
 * Which models opencode or Hermes offer depends on the account and on what the
 * user configured (opencode reaches every provider it holds a key for; Hermes
 * listed 83 on the tested install), so a list written in the product is right
 * for nobody. `session/new` returns it — opencode as a `model` config option,
 * Hermes as `models.availableModels` (`modelIdsFromSessionNew` reads both).
 * Each model keeps the name the agent shows for it ("K3.1 Pro" rather than
 * `kimi-code/k3.1-pro`) as its label, the slug standing in when there is none.
 *
 * Same bargain as the Copilot provider's probe, and the same wart:
 * opening a session leaves an EMPTY one in the agent's own history, in the
 * user's `opencode` / `hermes` / `agy` session list. No prompt is sent, so
 * nothing is spent, but the history is visible. Two measures keep it out of
 * the way: once everything is read, the probe deletes its session
 * (`session/delete`) when the agent announced it can (Kimi Code 2.10), or
 * closes it (`session/close`) when the agent offers only that; and it opens the
 * session in a disposable folder, removed afterwards, so an agent that can do
 * neither files it under a project that no longer exists rather than under one
 * the user would find it in. Best effort, within a short budget, never at the
 * cost of the models read. A long cache stays, since an agent that cannot
 * delete the session still keeps the entry.
 * The process is bounded in time and always stopped.
 *
 * The thinking levels are per model (opencode offers an `effort` option only
 * for a model that has variants, and its values differ from one to the next),
 * so after the list the probe selects each model of the throwaway session and
 * reads the options that come back. Best effort: an agent that cannot do that
 * (Hermes) or runs out of the time given to it yields models with no level,
 * never a failed probe.
 *
 * The process is the daemon's, opened for the provider (`ctx.provider.binary.converse`):
 * the program is one the manifest declared, its environment is the system whitelist
 * plus the profile's own, never the daemon's (the probe runs a third-party program,
 * and the daemon's environment holds the secrets of every connector), and it starts
 * in the daemon's home, not in a project the user would find the empty session in.
 *
 * A leaf, handed to providers as `runtime.acp.discoverModels`: it reaches no
 * process of its own, so a provider cannot use it to start a program the operator
 * did not authorize.
 */

import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AcpRpcError, AcpTransportError, type AcpRecord, type AcpTransport } from './transport.js';
import { acpTransportOver, type AcpConversation } from './conversation-transport.js';
import { RPC_AUTH_REQUIRED, announcesSessionClose, currentModel, newSessionAuthenticating, thoughtLevels } from './driver.js';
import type { DiscoveredModel } from '../types.js';
import { signInAdvice, type AcpSignIn } from './auth.js';
import { modelIdsFromSessionNew, modelNamesFromSessionNew } from '../model-ids.js';

/** Whole probe, start to kill. A cold Python agent (Hermes) is slow to import. */
const PROBE_TIMEOUT_MS = 30_000;
/** Each request; the whole probe stays under `PROBE_TIMEOUT_MS`. */
const REQUEST_TIMEOUT_MS = 25_000;
/** What the levels pass may take once the list is in hand: the list is worth
 *  more than the levels, so they never use up the probe's own deadline. */
const LEVELS_BUDGET_MS = 10_000;
/** What deleting (or closing) the probed session may take: a courtesy to the
 *  user's history, worth less than anything the probe read. */
const END_SESSION_BUDGET_MS = 3_000;

/**
 * A successful answer is reused this long. A probe leaves an empty session in
 * the user's history when the agent offers no way to delete it, and the
 * catalogue asks again every 30 minutes and at each boot: at 12 hours a machine
 * that stays up adds two a day, not forty-eight.
 */
const ANSWER_TTL_MS = 12 * 60 * 60 * 1000;

/** Most ids handed to the catalogue: a guard against an absurd list, not a
 *  menu size (an agent listed 83, and the picker has a search field). A cut is
 *  logged. Ids the profile itself names are never cut. */
export const MAX_DISCOVERED_MODELS = 1000;
const MAX_ID_CHARS = 200;

/** JSON-RPC "method not found". */
const RPC_METHOD_NOT_FOUND = -32601;

const answers = new Map<string, { models: DiscoveredModel[]; at: number }>();
const inflight = new Map<string, Promise<DiscoveredModel[]>>();

export type AcpProbeOptions = {
  /**
   * Opens the agent in ACP mode, through the daemon: `() => ctx.provider.binary.converse(name, args, { env })`.
   * Rejects when the program is not declared or not installed.
   */
  open(): Promise<AcpConversation>;
  /** The program, as the user knows it: the messages name it, and with `profileId` it is the cache key. */
  command: string;
  /** Profile id, the cache key. */
  profileId: string;
  /** The agent's sign-in advice, when its provider declared one. */
  signIn?: AcpSignIn;
  /** The auth method to try once on `auth_required` (`AcpAgentSpec.authenticateWith`). */
  authenticateWith?: string;
  /** Ids the answer must keep when it is cut (the profile's own models, plus
   *  the agent's current one). */
  keep?: readonly string[];
  now?: number;
  timeoutMs?: number;
  levelsBudgetMs?: number;
};

/** Ids usable as a model slug: non-empty, bounded, no control characters. */
function usable(id: unknown): id is string {
  return typeof id === 'string' && id.length > 0 && id.length <= MAX_ID_CHARS
    // eslint-disable-next-line no-control-regex
    && !/[\u0000-\u001f\u007f]/.test(id);
}

/** The agent's name for a model, trimmed, when it is fit for a menu (the same
 *  bounds as an id); otherwise none, and the picker shows the slug. */
function usableName(name: string | undefined): string | undefined {
  const trimmed = name?.trim();
  return usable(trimmed) ? trimmed : undefined;
}

/**
 * Deduplicated, sorted, and bounded to `max`. Sorted with a plain code-point
 * comparison: the list must not reorder itself with the machine's locale. When
 * the agent lists more than `max`, ids in `keep` survive first, the rest fill
 * up in that same order.
 */
export function selectModels(ids: readonly unknown[], keep: readonly string[] = [], max = MAX_DISCOVERED_MODELS): string[] {
  const all = [...new Set(ids.filter(usable))].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  if (all.length <= max) return all;
  console.warn(`[acp] the agent listed ${all.length} models; keeping ${max}`);
  const kept = new Set(keep.filter((id) => all.includes(id)).slice(0, max));
  const chosen = new Set(kept);
  for (const id of all) {
    if (chosen.size >= max) break;
    chosen.add(id);
  }
  return all.filter((id) => chosen.has(id));
}

/**
 * Models of the agent, with the thinking levels each declares, from the cache
 * when it is fresh. Rejects — with a
 * message a human can act on — when the binary is missing, the agent wants a
 * sign-in, refuses the session, or answers nothing in time. The catalogue then
 * keeps the profile's own list.
 */
export function discoverAcpModels(opts: AcpProbeOptions): Promise<DiscoveredModel[]> {
  const key = `${opts.profileId}\0${opts.command}`;
  const now = opts.now ?? Date.now();
  const cached = answers.get(key);
  if (cached && now - cached.at < ANSWER_TTL_MS) return Promise.resolve(cached.models);
  const running = inflight.get(key);
  if (running) return running;
  const started = probe(opts).then((models) => {
    answers.set(key, { models, at: now });
    return models;
  }).finally(() => { inflight.delete(key); });
  inflight.set(key, started);
  return started;
}

/** Forgets what was learned. For tests and for a user who just signed in. */
export function forgetAcpModels(): void {
  answers.clear();
}

/** What the user is told, whatever the transport said — never the agent's own
 *  text, which carries request ids and sometimes an account. */
function failure(opts: AcpProbeOptions, err: unknown, init: { authMethods?: unknown } | null): Error {
  const who = `\`${opts.command}\``;
  if (err instanceof AcpRpcError && err.code === RPC_AUTH_REQUIRED) {
    const advice = signInAdvice(opts.signIn, init?.authMethods);
    return new Error(`${who} needs you to sign in first${advice ? ` — ${advice}` : ''}`);
  }
  if (err instanceof AcpRpcError) return new Error(`${who} refused the session (code ${err.code})`);
  if (err instanceof AcpTransportError) {
    switch (err.kind) {
      case 'spawn': return new Error(`${who} could not be started: is it installed and on the PATH?`);
      case 'timeout': return new Error(`${who} did not answer in time`);
      case 'exited': return new Error(`${who} stopped before it listed its models`);
      default: return new Error(`${who} did not speak the Agent Client Protocol`);
    }
  }
  return err instanceof Error && err.message.startsWith(who) ? err : new Error(`${who} could not list its models`);
}

/** The value the session's thinking level holds, or null. */
function heldLevel(result: AcpRecord): string | null {
  if (!Array.isArray(result.configOptions)) return null;
  for (const o of result.configOptions) {
    if (o === null || typeof o !== 'object' || (o as AcpRecord).category !== 'thought_level') continue;
    const value = (o as AcpRecord).currentValue;
    return typeof value === 'string' ? value : null;
  }
  return null;
}

/** `request`, or `'late'` once `ms` have passed: an agent that never answers
 *  must not hold the pass past its budget. */
async function within<T>(request: Promise<T>, ms: number): Promise<T | 'late'> {
  let timer: NodeJS.Timeout | undefined;
  const late = new Promise<'late'>((resolve) => { timer = setTimeout(() => resolve('late'), ms); });
  request.catch(() => undefined);
  try {
    return await Promise.race([request, late]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * The levels of each model, by selecting it in the session. `levels` is filled
 * as the pass goes, so what was learned before a failure or the end of the
 * budget is kept. Skipped when the agent has no `model` config option to select
 * through (the Hermes shape): `session/set_model` answers nothing to read.
 *
 * A model change may keep the level the previous model ran, and list it among
 * the new model's levels even when that model refuses it (Kimi Code 2.10 does:
 * K2.8 Preview's `max` shows on K2.7 Code Highspeed, which only takes `on`).
 * So when the level held across the change is still the one selected, it is
 * selected again on the new model: a level of its own is a no-op, one it lacks
 * is refused and left out. That request changes nothing else, and only in this
 * throwaway session.
 */
async function collectLevels(
  transport: AcpTransport, sessionId: string, created: AcpRecord, slugs: readonly string[], levels: Map<string, string[]>,
  budgetMs: number,
): Promise<void> {
  const selectable = Array.isArray(created.configOptions)
    && created.configOptions.some((o) => o !== null && typeof o === 'object' && (o as AcpRecord).id === 'model');
  if (!selectable) return;
  const current = currentModel(created);
  let held = heldLevel(created);
  const stopAt = Date.now() + budgetMs;
  const pending = slugs.filter((slug) => slug !== current);
  for (const [index, slug] of pending.entries()) {
    if (stopAt - Date.now() <= 0) return;
    let found: ReturnType<typeof thoughtLevels>;
    try {
      const asked = Date.now();
      const reply = await within(transport.setConfigOption(sessionId, 'model', slug), stopAt - Date.now());
      if (reply === 'late') return;
      found = thoughtLevels(reply);
      const now = heldLevel(reply);
      const carried = found !== null && now !== null && now === held && found.levels.includes(now);
      held = now;
      // The check costs one request. It is made only when what is left of the
      // budget still covers it and one model switch for each model to come, at
      // the pace of this switch: the check never costs a later model its levels.
      // Skipped, the carried level is left out, since it may be refused.
      const room = stopAt - Date.now() > (Date.now() - asked) * (pending.length - index);
      if (found && carried && !room) {
        const own = found.levels.filter((level) => level !== now);
        found = own.length > 0 ? { id: found.id, levels: own } : null;
      } else if (found && carried) {
        try {
          const again = await within(transport.setConfigOption(sessionId, found.id, now), stopAt - Date.now());
          if (again === 'late') return;
          found = thoughtLevels(again) ?? found;
          held = heldLevel(again) ?? now;
        } catch (err) {
          if (!(err instanceof AcpRpcError) || err.code === RPC_METHOD_NOT_FOUND) return;
          const own = found.levels.filter((level) => level !== now);
          found = own.length > 0 ? { id: found.id, levels: own } : null;
        }
      }
    } catch (err) {
      // This model is refused: the next may not be. Anything else (agent gone,
      // no such method) ends the pass.
      if (!(err instanceof AcpRpcError) || err.code === RPC_METHOD_NOT_FOUND) return;
      continue;
    }
    if (found) levels.set(slug, found.levels);
  }
}

/** Whether `initialize` announced the session capability `name` (an object, per
 *  the protocol; `true` is taken as well). */
function announces(init: AcpRecord, name: 'delete' | 'close'): boolean {
  const caps = init.agentCapabilities;
  if (caps === null || typeof caps !== 'object') return false;
  const session = (caps as AcpRecord).sessionCapabilities;
  if (session === null || typeof session !== 'object') return false;
  const value = (session as AcpRecord)[name];
  return value === true || (value !== null && typeof value === 'object');
}

/**
 * Deletes the probed session, so it does not stay in the agent's own history, or
 * closes it when the agent offers only that; nothing when it offers neither.
 * Never throws: a refusal, a dead agent or no answer within the budget leaves the
 * session behind, as before, and costs the probe nothing.
 */
async function endSession(transport: AcpTransport, init: AcpRecord | null, sessionId: string | null): Promise<void> {
  if (!sessionId || !init) return;
  const end = announces(init, 'delete') ? transport.deleteSession(sessionId, END_SESSION_BUDGET_MS)
    : announcesSessionClose(init) ? transport.closeSession(sessionId, END_SESSION_BUDGET_MS)
      : null;
  if (!end) return;
  try {
    await within(end, END_SESSION_BUDGET_MS);
  } catch {
    // Best effort, see above.
  }
}

async function probe(opts: AcpProbeOptions): Promise<DiscoveredModel[]> {
  let channel: ReturnType<typeof acpTransportOver>;
  try {
    channel = acpTransportOver(await opts.open(), { requestTimeoutMs: REQUEST_TIMEOUT_MS });
  } catch {
    throw failure(opts, new AcpTransportError('spawn', 'spawn'), null);
  }
  const { transport } = channel;
  // A folder of its own, so the empty session is never filed under one the user knows.
  const scratch = await mkdtemp(join(tmpdir(), 'timon-acp-probe-')).catch(() => null);
  const seen: { init: AcpRecord | null; slugs: string[] | null; sessionId: string | null } = { init: null, slugs: null, sessionId: null };
  const levels = new Map<string, string[]>();
  let names = new Map<string, string>();
  const listed = (slugs: readonly string[]): DiscoveredModel[] => slugs.map((slug) => {
    const own = levels.get(slug);
    const label = usableName(names.get(slug));
    return { slug, ...(label ? { label } : {}), ...(own ? { supportedReasoningLevels: own } : {}) };
  });
  let deadline: NodeJS.Timeout | undefined;
  const timedOut = new Promise<never>((_, reject) => {
    deadline = setTimeout(() => reject(new AcpTransportError('timeout', 'probe')), opts.timeoutMs ?? PROBE_TIMEOUT_MS);
  });
  timedOut.catch(() => undefined);
  try {
    const run = (async (): Promise<DiscoveredModel[]> => {
      seen.init = await transport.initialize();
      const created = await newSessionAuthenticating(transport, seen.init, { cwd: scratch ?? channel.cwd, mcpServers: [] }, opts.authenticateWith);
      seen.sessionId = created.sessionId;
      const ids = modelIdsFromSessionNew(created.result);
      if (ids.length === 0) throw new Error(`\`${opts.command}\` returned no model`);
      names = modelNamesFromSessionNew(created.result);
      const current = currentModel(created.result);
      const slugs = selectModels(ids, [...(opts.keep ?? []), ...(current ? [current] : [])]);
      seen.slugs = slugs;
      const own = current ? thoughtLevels(created.result) : null;
      if (current && own) levels.set(current, own.levels);
      await collectLevels(transport, created.sessionId, created.result, slugs, levels, opts.levelsBudgetMs ?? LEVELS_BUDGET_MS);
      return listed(slugs);
    })();
    // A losing `run` must not surface as an unhandled rejection.
    run.catch(() => undefined);
    return await Promise.race([run, timedOut]);
  } catch (err) {
    // The list is in hand: a levels pass that died or hung costs the levels, not the models.
    if (seen.slugs) return listed(seen.slugs);
    throw failure(opts, err, seen.init);
  } finally {
    clearTimeout(deadline);
    // Once everything is read, levels included: the pass selects models in this very session.
    await endSession(transport, seen.init, seen.sessionId);
    await channel.stop();
    // After the process: a running agent may hold its working folder open (Windows refuses to remove it).
    if (scratch) await rm(scratch, { recursive: true, force: true }).catch(() => undefined);
  }
}
