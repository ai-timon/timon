/**
 * `/goal`, as a person types it. The host never runs it for an agent, a page or a
 * script: only a person starts or resumes a goal.
 */
import type { CommandAnswer, Engine, GoalView } from './engine.js';
import { duration, moment } from './format.js';
import type { Context } from './timon.js';
import { wordsFor, type Words } from './words.js';

export const MAX_CONDITION = 4_000;
/** How long the question "replace it?" stays open. */
const REPLACE_MS = 5 * 60_000;

const done = (message: string): CommandAnswer => ({ kind: 'done', message: message.slice(0, 1_000) });
const short = (text: string, max = 200): string => {
  const line = text.replace(/\s+/g, ' ');
  return line.length > max ? `${line.slice(0, max - 1)}…` : line;
};

export function describe(goal: GoalView, words: Words): string {
  const { answer, fill, tag } = words;
  const last = goal.checks.at(-1);
  // A goal that stopped right after such a check has no `detail`: there were no words to keep.
  const checked = last?.unproven ? words.unproven : goal.state === 'active' ? last?.missing : null;
  const detail = goal.detail ?? checked;
  const resumable = goal.state === 'paused' || goal.state === 'stalled' || goal.state === 'limit';
  const doing = goal.checking ? words.doing.checking : goal.waiting ? words.doing.waiting : words.doing.working;
  return [
    `${words.state[goal.state]} · ${goal.reason ? words.reason[goal.reason] : doing}`,
    fill(answer.goal, { goal: short(goal.condition) }),
    goal.maxTurns === null ? fill(answer.turns, { turns: goal.turns }) : fill(answer.turnsOf, { turns: goal.turns, max: goal.maxTurns }),
    fill(answer.time, { spent: duration(goal.elapsedMs, tag), max: duration(goal.maxMs, tag) }),
    ...(detail ? [fill(answer.lastCheck, { text: short(detail, 300) })] : []),
    ...(goal.reopensAt ? [fill(answer.reopens, { at: moment(goal.reopensAt, tag, true) })] : []),
    ...(goal.vague ? [words.vague] : []),
    ...(resumable ? [answer.howToResume] : []),
  ].join('\n');
}

const unfinished = (goal: GoalView | null): goal is GoalView => goal !== null && goal.state !== 'met' && goal.state !== 'impossible';

export function registerCommand(ctx: Context, engine: Engine): void {
  const { missions } = ctx.timon;
  /** The goal each conversation was asked about, before it takes the place of another. */
  const asked = new Map<string, { condition: string; until: number }>();

  function start(missionId: string, owner: string, condition: string, words: Words): CommandAnswer {
    const { answer, fill } = words;
    if (condition.length > MAX_CONDITION) return done(fill(answer.tooLong, { max: MAX_CONDITION, length: condition.length }));
    const runner = missions.runnerOf(missionId);
    if (runner) return done(runner === 'task' ? answer.task : answer.workflow);
    const again = engine.again(missionId, condition);
    if (again) return again;
    const current = engine.view(missionId);
    if (unfinished(current)) {
      if (current.state === 'active' && current.condition === condition) return done(`${answer.already}\n${describe(current, words)}`);
      const question = asked.get(missionId);
      if (question?.condition !== condition || question.until < Date.now()) {
        asked.set(missionId, { condition, until: Date.now() + REPLACE_MS });
        return done(`${answer.replace}\n${describe(current, words)}`);
      }
    }
    asked.delete(missionId);
    return engine.start(missionId, owner, condition);
  }

  function resume(missionId: string, words: Words): CommandAnswer {
    const { answer } = words;
    const again = engine.again(missionId, answer.resumeMessage);
    if (again) return again;
    const goal = engine.view(missionId);
    if (!goal) return done(answer.none);
    if (goal.state === 'active') return done(describe(goal, words));
    return engine.resumeWith(missionId, answer.resumeMessage) ?? done(`${answer.over}\n${describe(goal, words)}`);
  }

  ctx.chatCommands.register({
    name: 'goal',
    description: 'Keeps the agent working until a goal is met and proven.',
    argumentHint: '<goal> | pause | resume | clear',
    run({ missionId, args, locale }) {
      const words = wordsFor(locale);
      const { answer } = words;
      const user = ctx.user();
      const mission = missions.get(null, missionId);
      // A project shows its members each other's conversations: only the owner's account works in this one.
      if (!user || (mission && mission.owner_user_id !== user.id)) return done(answer.notYours);
      switch (args.toLowerCase()) {
        case '': {
          const goal = engine.view(missionId);
          return done(goal ? describe(goal, words) : `${answer.none} ${answer.example}`);
        }
        case 'pause': {
          if (engine.view(missionId)?.state !== 'active') return done(answer.noneActive);
          engine.pause(missionId);
          return done(`${answer.paused} ${answer.howToResume}`);
        }
        case 'clear':
          asked.delete(missionId);
          return done(engine.clear(missionId) ? answer.cleared : answer.none);
        case 'resume':
          return resume(missionId, words);
        default:
          return start(missionId, user.id, args, words);
      }
    },
  });
}
