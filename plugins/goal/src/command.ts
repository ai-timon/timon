/**
 * `/goal`, as a person types it. The host never runs it for an agent, a page or a
 * script: only a person starts or resumes a goal.
 */
import { RESUME_TEXT, type CommandAnswer, type Engine, type GoalView } from './engine.js';
import { duration } from './messages.js';
import type { Context } from './timon.js';

export const MAX_CONDITION = 4_000;
/** How long the question "replace it?" stays open. */
const REPLACE_MS = 5 * 60_000;

const done = (message: string): CommandAnswer => ({ kind: 'done', message: message.slice(0, 1_000) });
const short = (text: string, max = 200): string => {
  const line = text.replace(/\s+/g, ' ');
  return line.length > max ? `${line.slice(0, max - 1)}…` : line;
};

const STATES: Record<GoalView['state'], string> = {
  active: 'Working', paused: 'Paused', met: 'Met', impossible: 'Cannot be reached', stalled: 'Stopped', limit: 'Stopped',
};
const REASONS: Record<NonNullable<GoalView['reason']>, string> = {
  person: 'you paused it',
  stopped: 'the conversation was stopped',
  restarted: 'Timon restarted',
  quota: 'no provider has any quota left',
  turn_failed: 'the last turn failed',
  judge_failed: 'the goal could not be checked',
  send_failed: 'the agent could not be sent back to work',
  evidence: 'the last turn proves it',
  impossible: 'the last turn shows it',
  no_progress: 'several turns in a row made no progress',
  turns: 'it took every turn it had',
  duration: 'its time is up',
};

export function describe(goal: GoalView): string {
  const turns = goal.maxTurns === null ? `${goal.turns} turn${goal.turns === 1 ? '' : 's'}` : `${goal.turns} of ${goal.maxTurns} turns`;
  const last = goal.checks.at(-1);
  const detail = goal.detail ?? (goal.state === 'active' ? last?.missing : null);
  const resumable = goal.state === 'paused' || goal.state === 'stalled' || goal.state === 'limit';
  return [
    `${STATES[goal.state]}${goal.reason ? `: ${REASONS[goal.reason]}` : goal.waiting ? ', waiting for an answer or for work handed over' : ''}.`,
    `Goal: ${short(goal.condition)}`,
    `${turns}, ${duration(goal.elapsedMs)} of ${duration(goal.maxMs)}.`,
    ...(detail ? [`Last check: ${short(detail, 300)}`] : []),
    ...(goal.reopensAt ? [`A quota reopens at ${new Date(goal.reopensAt).toISOString()}.`] : []),
    ...(goal.vague ? ['This goal is hard to prove: name a command or a result that shows it is met.'] : []),
    ...(resumable ? ['Type /goal resume to go on.'] : []),
  ].join('\n');
}

const unfinished = (goal: GoalView | null): goal is GoalView => goal !== null && goal.state !== 'met' && goal.state !== 'impossible';

export function registerCommand(ctx: Context, engine: Engine): void {
  const { missions } = ctx.timon;
  /** The goal each conversation was asked about, before it takes the place of another. */
  const asked = new Map<string, { condition: string; until: number }>();

  function start(missionId: string, owner: string, condition: string): CommandAnswer {
    if (condition.length > MAX_CONDITION) return done(`A goal holds ${MAX_CONDITION} characters at most; this one has ${condition.length}.`);
    const runner = missions.runnerOf(missionId);
    if (runner) return done(`This conversation works for a ${runner === 'task' ? 'board task' : 'workflow'}, which already checks its own result: a goal cannot be set here.`);
    const again = engine.again(missionId, condition);
    if (again) return again;
    const current = engine.view(missionId);
    if (unfinished(current)) {
      if (current.state === 'active' && current.condition === condition) return done(`Already working on this goal.\n${describe(current)}`);
      const question = asked.get(missionId);
      if (question?.condition !== condition || question.until < Date.now()) {
        asked.set(missionId, { condition, until: Date.now() + REPLACE_MS });
        return done(`This conversation already has a goal.\n${describe(current)}\nTo replace it, send the same command again.`);
      }
    }
    asked.delete(missionId);
    return engine.start(missionId, owner, condition);
  }

  function resume(missionId: string): CommandAnswer {
    const again = engine.again(missionId, RESUME_TEXT);
    if (again) return again;
    const goal = engine.view(missionId);
    if (!goal) return done('There is no goal here.');
    if (goal.state === 'active') return done(describe(goal));
    return engine.resumeWith(missionId) ?? done(`This goal is over. ${describe(goal)}`);
  }

  ctx.chatCommands.register({
    name: 'goal',
    description: 'Keeps the agent working until a goal is met and proven.',
    argumentHint: '<goal> | pause | resume | clear',
    run({ missionId, args }) {
      const user = ctx.user();
      const mission = missions.get(null, missionId);
      // A project shows its members each other's conversations: only the owner's account works in this one.
      if (!user || (mission && mission.owner_user_id !== user.id)) return done('Only the person this conversation belongs to can set a goal in it.');
      switch (args.toLowerCase()) {
        case '': {
          const goal = engine.view(missionId);
          return done(goal ? describe(goal) : 'There is no goal here. Type one after /goal, with what proves it: /goal the tests pass and the build is clean');
        }
        case 'pause': {
          if (engine.view(missionId)?.state !== 'active') return done('There is no goal at work here.');
          engine.pause(missionId);
          return done('Paused. The turn under way goes on, and nothing follows it. Type /goal resume to go on.');
        }
        case 'clear':
          asked.delete(missionId);
          return done(engine.clear(missionId) ? 'Cleared. The turn under way goes on, and nothing follows it.' : 'There is no goal here.');
        case 'resume':
          return resume(missionId);
        default:
          return start(missionId, user.id, args);
      }
    },
  });
}
