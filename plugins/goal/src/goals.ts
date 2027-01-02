/**
 * The goals this page shows: one per conversation on screen, read from the daemon
 * and read again each time it says one moved. Nothing is kept in the browser.
 */

export type GoalState = 'active' | 'paused' | 'met' | 'impossible' | 'stalled' | 'limit';
export type GoalReason =
  | 'person' | 'stopped' | 'restarted' | 'quota' | 'turn_failed' | 'judge_failed' | 'send_failed'
  | 'evidence' | 'impossible' | 'no_progress' | 'turns' | 'duration';

/** What the screen shows of `GoalView` (`engine.ts`). */
export type Goal = {
  condition: string;
  state: GoalState;
  reason: GoalReason | null;
  detail: string | null;
  turns: number;
  maxTurns: number | null;
  maxMs: number;
  elapsedMs: number;
  reopensAt: number | null;
  waiting: boolean;
  checking: boolean;
  vague: boolean;
  checks: Array<{ evidence: string | null; missing: string | null; unproven?: boolean }>;
  /** When this page read it: the clock of a goal at work goes on from there. */
  readAt: number;
};

export type Gesture = 'pause' | 'resume' | 'clear';
/** `ctx.api`: a call to this package's own routes. */
export type Api = (path: string, init?: RequestInit) => Promise<Response>;

/** A daemon that is starting answers soon; a refusal is not asked again. */
const RETRY_MS = 10_000;

type Entry = { goal: Goal | null; watchers: number; latest: number; retry?: ReturnType<typeof setTimeout> };

let api: Api | null = null;
const entries = new Map<string, Entry>();
const listeners = new Set<() => void>();

const repaint = (): void => { for (const listener of [...listeners]) listener(); };
const pathOf = (missionId: string): string => `goals/${encodeURIComponent(missionId)}`;

export const goalOf = (missionId: string | null): Goal | null => (missionId ? entries.get(missionId)?.goal ?? null : null);

/** What the daemon's answer holds: `undefined` when it is no answer about a goal. */
function read(body: unknown): Goal | null | undefined {
  const goal = (body as { goal?: unknown } | null)?.goal;
  if (goal === null) return null;
  return typeof goal === 'object' && typeof (goal as Goal).condition === 'string' ? { ...(goal as Goal), readAt: Date.now() } : undefined;
}

async function load(missionId: string): Promise<void> {
  const entry = entries.get(missionId);
  if (!api || !entry) return;
  const turn = ++entry.latest;
  clearTimeout(entry.retry);
  let status = 0;
  let goal: Goal | null | undefined;
  try {
    const response = await api(pathOf(missionId), { cache: 'no-store' });
    status = response.status;
    if (response.ok) goal = read(await response.json());
  } catch { /* the network: tried again below */ }
  // A later read, a gesture or another account took over.
  if (entries.get(missionId) !== entry || entry.latest !== turn) return;
  if (goal !== undefined) {
    entry.goal = goal;
    repaint();
  } else if ((status === 0 || status >= 500) && entry.watchers > 0) {
    entry.retry = setTimeout(() => { void load(missionId); }, RETRY_MS);
  }
}

/** Follows the goal of one conversation while it is on screen. */
export function watchGoal(missionId: string, listener: () => void): () => void {
  let entry = entries.get(missionId);
  if (!entry) entries.set(missionId, entry = { goal: null, watchers: 0, latest: 0 });
  entry.watchers += 1;
  listeners.add(listener);
  if (entry.watchers === 1) void load(missionId);
  return () => {
    listeners.delete(listener);
    const now = entries.get(missionId);
    if (!now || --now.watchers > 0) return;
    clearTimeout(now.retry);
    entries.delete(missionId);
  };
}

/** The daemon says the goal of a conversation moved. */
export function goalMoved(payload: unknown): void {
  const missionId = (payload as { missionId?: unknown } | null)?.missionId;
  if (typeof missionId === 'string') void load(missionId);
}

export function reloadGoals(): void {
  for (const missionId of entries.keys()) void load(missionId);
}

/** Another person signed in on this page: the previous one's goals leave at once. */
export function forgetGoals(): void {
  for (const entry of entries.values()) {
    entry.goal = null;
    entry.latest += 1;
    clearTimeout(entry.retry);
  }
  repaint();
}

/** False when the daemon refused, or did not answer: the goal is then read again. */
export async function gesture(missionId: string, name: Gesture): Promise<boolean> {
  if (!api) return false;
  let goal: Goal | null | undefined;
  try {
    const response = await api(`${pathOf(missionId)}/${name}`, { method: 'POST' });
    if (response.ok) goal = read(await response.json());
  } catch { /* said below */ }
  const entry = entries.get(missionId);
  if (goal === undefined) {
    void load(missionId);
    return false;
  }
  if (entry) {
    entry.latest += 1;
    entry.goal = goal;
    repaint();
  }
  return true;
}

/** Starts reading for one mount of the package; the returned function stops. */
export function connectGoals(call: Api): () => void {
  api = call;
  reloadGoals();
  return () => {
    if (api !== call) return;
    api = null;
    forgetGoals();
  };
}

/** The time worked, which goes on between two reads. */
export const elapsedAt = (goal: Goal, now: number): number =>
  Math.min(goal.maxMs, goal.elapsedMs + (goal.state === 'active' ? Math.max(0, now - goal.readAt) : 0));
