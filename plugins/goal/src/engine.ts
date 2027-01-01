/**
 * The loop: a turn ends, the goal is checked, the agent is sent back to work.
 *
 * Why it always ends. Every turn is counted in the database before anything that
 * may start the next one, and a resume never takes the count back. One end of turn
 * sends one message at most. Four bounds stop it, and only a person can move them:
 *  - time, on a clock of its own that also cuts the turn under way;
 *  - turns in a row without progress;
 *  - turns in a row ended by a quota;
 *  - turns in all, when the operator set a number.
 * A restart of the daemon starts nothing: what was running is paused.
 *
 * What is in memory (`Live`) belongs to one run of one goal. Anything that waited,
 * for the judge or for a message to go out, looks at it again before it acts: a goal
 * paused, cleared or replaced meanwhile has another one, or none.
 */
import { codeOf, createJudge, type Verdict } from './judge.js';
import { MAX_DRY, MAX_MS, readJudge, readLimits } from './limits.js';
import { nextTurnOf, openingOf, resumedOf, resumingOf, takeOverOf, type Message } from './messages.js';
import { elapsed, type Goal, type GoalReason, type GoalState, type Store } from './store.js';
import type { Context } from './timon.js';
import { joined, newTurn, note, userText, type Turn } from './turn.js';

/** How often the clock is checked against the machine's, which may have slept. */
const TICK_MS = 30_000;
/** A goal that nothing moves for this long lost its turn on the way: it says so rather than look busy. */
const LOST_MS = 5 * 60_000;
/** A turn that a move to another provider opens after the goal ran out of time. */
const CUT_MS = 2 * 60_000;
const USAGE_MS = 10_000;

type Ending = Exclude<GoalState, 'active'>;
type Stop = { state: Ending; reason: GoalReason; detail?: string | null; reopensAt?: number | null };

type Live = {
  turn: Turn;
  /** Handed to the judge, until its answer is used: a turn that ends meanwhile is read with it. */
  reading: Turn | null;
  /** This turn is in the count; this end of turn was dealt with. An end may be told twice. */
  counted: boolean;
  settled: boolean;
  /** Moves each time an end of turn is dealt with: an older answer is then out of date. */
  run: number;
  checking: boolean;
  sending: boolean;
  /** Timon announced a move to another provider, whose turn has not begun. */
  moving: boolean;
  /** The process went while the goal waited: only a turn wakes it up, never the clock. */
  asleep: boolean;
  /** The command's message, until the conversation shows it. `foreign`: the turn under way is not the goal's. `resumed`: by `/goal resume`. */
  expected: { text: string; foreign: boolean; resumed: boolean } | null;
  idleSince: number;
  timer: NodeJS.Timeout | null;
};

export type GoalView = Omit<Goal, 'owner' | 'spentMs' | 'leftUntil' | 'switchPercent' | 'maxTurns'> & {
  maxTurns: number | null;
  elapsedMs: number;
  /** The judge is reading the last turn. */
  checking: boolean;
};

export type CommandAnswer = { kind: 'done'; message: string } | { kind: 'send'; text: string; instructions: string };

const wordsOf = (error: unknown): string => (error instanceof Error ? error.message : 'failed').replace(/\s+/g, ' ').slice(0, 300);
const reopeningOf = (error: unknown): number | null => {
  const at = (error as { resetsAt?: unknown } | null)?.resetsAt;
  return typeof at === 'number' ? at : null;
};

async function within<T>(work: Promise<T>, ms: number): Promise<T | null> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([work, new Promise<null>((resolve) => { timer = setTimeout(resolve, ms, null); })]);
  } finally {
    clearTimeout(timer);
  }
}

export function createEngine(ctx: Context, store: Store) {
  const { missions, git } = ctx.timon;
  const judge = createJudge(ctx);
  const lives = new Map<string, Live>();
  /** Out of time during a move: the turn it opens is cut as soon as it begins. */
  const cut = new Map<string, number>();

  const tell = (goal: Goal): void => {
    try { ctx.realtime.publish('changed', { missionId: goal.missionId }, { ownerUserId: goal.owner }); } catch {
      // The screen reads the goal again when it opens.
      console.warn('[goal] the page could not be told');
    }
  };
  const active = (missionId: string): Goal | undefined => {
    const goal = store.get(missionId);
    return goal?.state === 'active' ? goal : undefined;
  };

  function forget(missionId: string): Live | undefined {
    const live = lives.get(missionId);
    if (live?.timer) clearTimeout(live.timer);
    lives.delete(missionId);
    return live;
  }

  function stop(missionId: string, { state, reason, detail = null, reopensAt = null }: Stop): void {
    forget(missionId);
    store.stop(missionId, state, reason, detail, reopensAt);
    const goal = store.get(missionId);
    if (goal) tell(goal);
  }

  /** The time is up: the turn under way goes too. */
  function expire(missionId: string): void {
    const moving = lives.get(missionId)?.moving === true;
    stop(missionId, { state: 'limit', reason: 'duration' });
    if (!missions.stopTurn(missionId, 'goal: out of time') && moving) cut.set(missionId, Date.now() + CUT_MS);
  }

  function watch(missionId: string, live: Live): void {
    const goal = active(missionId);
    if (!goal || lives.get(missionId) !== live) return;
    const left = goal.maxMs - elapsed(goal);
    if (left <= 0) { expire(missionId); return; }
    live.timer = setTimeout(() => {
      try {
        store.seen(missionId);
        checkIdle(missionId, live);
      } catch (error) {
        console.error(`[goal] ${missionId.slice(0, 8)}: ${wordsOf(error)}`);
      }
      watch(missionId, live);
    }, Math.min(left, TICK_MS));
    live.timer.unref();
  }

  /** What no event tells: a wait that ended without a turn, a message that never left. */
  function checkIdle(missionId: string, live: Live): void {
    const goal = active(missionId);
    if (!goal || lives.get(missionId) !== live) return;
    const now = Date.now();
    if (missions.turnActive(missionId) || live.checking || live.sending) { live.idleSince = now; return; }
    if (goal.waiting && missions.waitsFor(missionId).length > 0) { live.idleSince = now; return; }
    if (goal.waiting && !live.asleep) { settle(missionId, live); return; }
    if (now - live.idleSince < LOST_MS) return;
    if (!missions.exists(missionId)) {
      forget(missionId);
      store.remove(missionId);
      tell(goal);
    } else {
      stop(missionId, live.asleep ? { state: 'paused', reason: 'stopped' } : { state: 'paused', reason: 'send_failed', detail: 'the agent did not start its turn' });
    }
  }

  function begin(goal: Goal, expected: Live['expected']): Live {
    forget(goal.missionId);
    cut.delete(goal.missionId);
    const live: Live = {
      turn: newTurn(), reading: null, counted: false, settled: false, run: 0, checking: false, sending: false,
      moving: false, asleep: false, expected, idleSince: Date.now(), timer: null,
    };
    lives.set(goal.missionId, live);
    watch(goal.missionId, live);
    tell(goal);
    return live;
  }

  /**
   * `now` leaves a provider that is nearly out of quota, once until its quota
   * reopens: with two of them nearly out, the goal would otherwise go back and forth.
   */
  async function departure(goal: Goal): Promise<{ backend: string; until: number } | null> {
    const mission = missions.get(null, goal.missionId);
    if (!mission) return null;
    const backend = missions.backendOf(mission);
    const now = Date.now();
    if ((goal.leftUntil[backend] ?? 0) > now) return null;
    const entry = await within(ctx.usage.get(backend).catch(() => null), USAGE_MS);
    // A window of some models only says nothing of the one at work.
    const full = Object.values(entry?.usage?.windows ?? {}).filter((window) => window && !window.group && window.utilization >= goal.switchPercent);
    if (full.length === 0) return null;
    const ends = full.map((window) => Date.parse(window?.resets_at ?? '')).filter((at) => at > now);
    return { backend, until: ends.length > 0 ? Math.max(...ends) : now + MAX_MS };
  }

  /** Sends the agent back to work. `fresh` turns false when another end of turn, or a person, took over. */
  async function send(goal: Goal, live: Live, { text, instructions }: Message, fresh: () => boolean, { leaving = true } = {}): Promise<void> {
    const { missionId } = goal;
    const leave = leaving ? await departure(goal) : null;
    // The turn somebody else opened ends here too: it is checked then.
    if (!fresh() || missions.turnActive(missionId)) return;
    live.sending = true;
    Object.assign(live, { counted: false, settled: false, asleep: false, moving: false });
    /** This provider is not left again before its quota reopens. */
    const settleDeparture = (): void => {
      if (!leave || lives.get(missionId) !== live) return;
      const now = Date.now();
      const kept = Object.entries(goal.leftUntil).filter(([, until]) => until > now);
      store.setLeftUntil(missionId, { ...Object.fromEntries(kept), [leave.backend]: leave.until });
    };
    let failure: unknown;
    try {
      try {
        const { switched } = await ctx.missions.send(missionId, text, { instructions, fallback: leave ? 'now' : 'exhausted' });
        if (switched) settleDeparture();
      } catch (error) {
        // Nothing forced this move: the provider at work still has some quota, so the
        // message goes out there, once, whether the next one broke or has none left.
        const refused = ['failed', 'backend_exhausted'].includes(codeOf(error) ?? '');
        if (!leave || !refused || !fresh() || missions.turnActive(missionId)) throw error;
        settleDeparture();
        await ctx.missions.send(missionId, text, { instructions, fallback: 'exhausted' });
      }
    } catch (error) {
      failure = error;
    } finally {
      live.sending = false;
      live.idleSince = Date.now();
    }
    if (lives.get(missionId) !== live) {
      // Stopped while the message was on its way: what it opened stops as well.
      if (!failure && !lives.has(missionId)) missions.stopTurn(missionId, 'goal: stopped while it was sending');
      return;
    }
    const code = codeOf(failure);
    if (!failure || code === 'turn_in_progress') return;
    stop(missionId, code === 'backend_exhausted'
      ? { state: 'paused', reason: 'quota', detail: wordsOf(failure), reopensAt: reopeningOf(failure) }
      : { state: 'paused', reason: 'send_failed', detail: wordsOf(failure) });
  }

  /** Runs on its own: the plugin's events come one by one, for every conversation. */
  function background(missionId: string, live: Live, work: () => Promise<void>): void {
    void work().catch((error: unknown) => {
      console.error(`[goal] ${missionId.slice(0, 8)}: ${wordsOf(error)}`);
      if (lives.get(missionId) === live) stop(missionId, { state: 'paused', reason: 'judge_failed', detail: wordsOf(error) });
    });
  }

  /** An end of turn, already counted. */
  function settle(missionId: string, live: Live): void {
    const goal = active(missionId);
    if (!goal || lives.get(missionId) !== live) return;
    const capped = goal.maxTurns > 0 && goal.turns >= goal.maxTurns;
    // Another turn is open, or will be: this one is read with it.
    const busy = missions.turnActive(missionId);
    const waiting = !busy && missions.waitsFor(missionId).length > 0;
    if (busy || waiting) {
      if (capped) stop(missionId, { state: 'limit', reason: 'turns' });
      else if (waiting && !goal.waiting) {
        store.setWaiting(missionId, true);
        tell(goal);
      }
      return;
    }
    if (goal.waiting) store.setWaiting(missionId, false);
    const run = ++live.run;
    const fresh = (): boolean => lives.get(missionId) === live && live.run === run;
    const turn = live.reading ? joined(live.reading, live.turn) : live.turn;
    Object.assign(live, { settled: true, reading: turn, turn: newTurn(), checking: true });
    tell(goal);
    background(missionId, live, async () => {
      try {
        await check(goal, live, turn, fresh);
      } finally {
        if (live.run === run) live.checking = false;
        live.idleSince = Date.now();
      }
    });
  }

  async function check(goal: Goal, live: Live, turn: Turn, fresh: () => boolean): Promise<void> {
    const { missionId } = goal;
    let verdict: Verdict | null;
    try {
      verdict = await judge(
        { missionId, condition: goal.condition, turn, previous: goal.checks, number: goal.turns, model: readJudge(ctx.settings) },
        fresh,
      );
    } catch (error) {
      if (!fresh()) return;
      stop(missionId, codeOf(error) === 'backend_exhausted'
        ? { state: 'paused', reason: 'quota', detail: wordsOf(error), reopensAt: reopeningOf(error) }
        : { state: 'paused', reason: 'judge_failed', detail: wordsOf(error) });
      return;
    }
    if (!verdict || !fresh()) return;
    const work = await git.gitWorkState(missions.cwdOf(missionId));
    if (!fresh()) return;
    const { checkable, ...said } = verdict;
    const moved = work !== null && store.newWork(missionId, work);
    const stalled = said.progress || moved ? 0 : goal.stalled + 1;
    store.check(goal, said, stalled, !checkable);
    live.reading = null;
    live.checking = false;

    if (said.verdict === 'met') return stop(missionId, { state: 'met', reason: 'evidence', detail: said.evidence });
    if (said.verdict === 'impossible') return stop(missionId, { state: 'impossible', reason: 'impossible', detail: said.missing });
    if (goal.maxTurns > 0 && goal.turns >= goal.maxTurns) return stop(missionId, { state: 'limit', reason: 'turns', detail: said.missing });
    if (stalled >= goal.stallLimit) return stop(missionId, { state: 'stalled', reason: 'no_progress', detail: said.missing });
    if (elapsed(goal) >= goal.maxMs) return expire(missionId);
    tell(goal);
    await send(goal, live, nextTurnOf(goal, said.missing), fresh);
  }

  return {
    /** At start-up. Nothing goes on by itself: whoever comes back decides. */
    recover(): void {
      store.pauseInterrupted();
      for (const { missionId } of store.all()) if (!missions.exists(missionId)) store.remove(missionId);
    },

    /** The goal as its owner sees it. */
    view(missionId: string): GoalView | null {
      const goal = store.get(missionId);
      if (!goal) return null;
      const { owner: _owner, spentMs: _spent, leftUntil: _left, switchPercent: _percent, maxTurns, ...shown } = goal;
      return { ...shown, maxTurns: maxTurns || null, elapsedMs: elapsed(goal), checking: lives.get(missionId)?.checking === true };
    },

    start(missionId: string, owner: string, condition: string): CommandAnswer {
      const goal = store.start(missionId, owner, condition, readLimits(ctx.settings));
      const live = begin(goal, { text: condition, foreign: missions.turnActive(missionId), resumed: false });
      background(missionId, live, async () => {
        const work = await git.gitWorkState(missions.cwdOf(missionId));
        if (work && lives.get(missionId) === live) store.newWork(missionId, work);
      });
      return { kind: 'send', text: condition, instructions: openingOf(goal) };
    },

    /**
     * The command's message did not go out yet, and the command runs again with it:
     * the same answer, or `null` once the conversation holds it.
     */
    again(missionId: string, text: string): CommandAnswer | null {
      const goal = active(missionId);
      const live = lives.get(missionId);
      if (!goal || live?.expected?.text !== text) return null;
      const { resumed } = live.expected;
      live.expected = { text, foreign: missions.turnActive(missionId), resumed };
      live.idleSince = Date.now();
      return { kind: 'send', text, instructions: resumed ? resumingOf(goal) : openingOf(goal) };
    },

    /** By the command: its message opens the turn, `text` is what the conversation shows. */
    resumeWith(missionId: string, text: string): CommandAnswer | null {
      const goal = store.resume(missionId);
      if (goal?.state !== 'active') return null;
      begin(goal, { text, foreign: missions.turnActive(missionId), resumed: true });
      return { kind: 'send', text, instructions: resumingOf(goal) };
    },

    /** By the button. A turn under way is the goal's from now on. */
    async resume(missionId: string): Promise<void> {
      if (active(missionId)) return;
      const goal = store.resume(missionId);
      if (goal?.state !== 'active') return;
      const live = begin(goal, null);
      await send(goal, live, resumedOf(goal), () => lives.get(missionId) === live, { leaving: false });
    },

    /** The turn under way goes on, and nothing follows it. */
    pause(missionId: string): void {
      if (active(missionId)) stop(missionId, { state: 'paused', reason: 'person' });
    },

    clear(missionId: string): boolean {
      const goal = store.get(missionId);
      forget(missionId);
      if (!goal || !store.remove(missionId)) return false;
      tell(goal);
      return true;
    },

    /** A row of the transcript. */
    heard(missionId: string, type: string, payload: unknown): void {
      const live = lives.get(missionId);
      if (!live) return;
      if (type === 'user' || type === 'assistant') {
        if (live.expected && type === 'user' && userText(payload).includes(live.expected.text)) {
          live.expected = null;
          live.turn = newTurn();
        }
        Object.assign(live, { counted: false, settled: false, asleep: false, moving: false });
      }
      note(live.turn, type, payload);
    },

    turnEnded(missionId: string, outcome: 'completed' | 'failed' | 'cancelled', quota?: { backend: string; resetsAt: number | null; continues: boolean }): void {
      const live = lives.get(missionId);
      const goal = active(missionId);
      if (!live || !goal) return;
      live.idleSince = Date.now();
      if (live.expected?.foreign) {
        // A turn that was there before the goal. Redirected, it takes the goal's message.
        if (outcome === 'cancelled') live.expected.foreign = false;
        return;
      }
      if (outcome === 'cancelled') return;
      if (quota) {
        if (live.sending || missions.turnActive(missionId)) return;
        // A move that failed is told after the move: one turn, counted once.
        if (!live.moving || quota.continues) store.countDry(missionId);
        live.moving = quota.continues;
        const now = active(missionId) ?? goal;
        if (now.dry > MAX_DRY) {
          stop(missionId, { state: 'paused', reason: 'quota', detail: `${MAX_DRY} turns in a row were cut short by a quota`, reopensAt: quota.resetsAt });
          return;
        }
        tell(now);
        if (quota.continues) return;
        const run = ++live.run;
        background(missionId, live, () => send(now, live, takeOverOf(now), () => lives.get(missionId) === live && live.run === run, { leaving: false }));
        return;
      }
      if (!live.counted) {
        store.countTurn(missionId);
        live.counted = true;
        tell(goal);
      } else if (live.settled) {
        return;
      }
      const error = live.turn.error ?? (outcome === 'failed' ? 'the turn failed' : null);
      if (error) stop(missionId, { state: 'paused', reason: 'turn_failed', detail: error });
      else settle(missionId, live);
    },

    /** The person pressed Stop. */
    interrupted(missionId: string): void {
      if (lives.has(missionId)) stop(missionId, { state: 'paused', reason: 'stopped' });
    },

    /** The conversation's process is gone: no end of turn will be told. `idle`: Timon released it, nobody stopped it. */
    processEnded(missionId: string, status: string, reason: string | null, idle: boolean): void {
      const live = lives.get(missionId);
      const goal = active(missionId);
      // A move that fails closes the conversation, and says so to whoever asked for it.
      if (!live || !goal || live.sending || live.moving) return;
      if (goal.waiting) {
        if (idle || status === 'completed') { live.asleep = true; return; }
      } else if (status === 'completed' && live.settled) {
        // It had answered: the next message starts it again.
        return;
      }
      stop(missionId, status === 'failed'
        ? { state: 'paused', reason: 'turn_failed', detail: reason ? `the agent stopped (${reason.replaceAll('_', ' ')})` : 'the agent stopped' }
        : { state: 'paused', reason: 'stopped' });
    },

    turnStarted(missionId: string): void {
      const until = cut.get(missionId);
      if (until === undefined) return;
      cut.delete(missionId);
      if (until > Date.now()) setImmediate(() => { missions.stopTurn(missionId, 'goal: out of time'); });
    },

    /** The package unloads: `recover` finds what was running. */
    dispose(): void {
      for (const missionId of [...lives.keys()]) forget(missionId);
      cut.clear();
    },
  };
}

export type Engine = ReturnType<typeof createEngine>;
