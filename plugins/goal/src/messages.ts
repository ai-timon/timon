/** What the agent is told. The person's own words are kept whole, the judge's are quoted as a remark. */
import { elapsed, type Goal } from './store.js';

const RULES = `How this works:
- Another model checks the goal after each of your turns. It sees only what the turn shows, and believes no claim.
- In the turn where you think you are done, run the check that proves it (the tests, the build, the command that shows the result) and leave its output visible.
- Do not weaken a check to make it pass: no test deleted, skipped or emptied unless the goal asks for it.
- Decide what you can decide yourself. If the goal cannot be reached, say why and show what proves it.`;

const minutes = (ms: number): string => {
  const total = Math.max(1, Math.round(ms / 60_000));
  const hours = Math.floor(total / 60);
  return hours === 0 ? `${total} min` : `${hours} h${total % 60 ? ` ${total % 60} min` : ''}`;
};
export { minutes as duration };

function bounds(goal: Goal): string {
  const left = `about ${minutes(goal.maxMs - elapsed(goal))} left`;
  return goal.maxTurns > 0 ? `Turn ${goal.turns + 1} of ${goal.maxTurns}, ${left}.` : `Turn ${goal.turns + 1}, ${left}.`;
}

/** Sent with the goal itself, which the conversation shows as the person's message. */
export const openingOf = (goal: Goal): string =>
  `The person set the goal below. Work on it until it is met: you will be sent back to it after each turn until then.\n\n${RULES}\n\n${bounds(goal)}`;

/** Sent after a resume, in front of the person's gesture. */
export const resumingOf = (goal: Goal): string => `The person resumed this goal:\n\n${goal.condition}\n\n${RULES}\n\n${bounds(goal)}`;

export const nextTurnOf = (goal: Goal, missing: string | null): string => [
  'The goal is not met yet. Go on.',
  `Goal: ${goal.condition}`,
  ...(missing ? [`What the check found missing, as a remark on your last turn: ${JSON.stringify(missing)}`] : []),
  RULES,
  bounds(goal),
].join('\n\n');

/** The quota ended the turn: the next provider takes the work where it was. */
export const takeOverOf = (goal: Goal): string => [
  'The last turn was cut short by a usage limit. Take the work up where it stopped.',
  `Goal: ${goal.condition}`,
  RULES,
  bounds(goal),
].join('\n\n');
