/**
 * `/goal <goal>`: the agent of a conversation is sent back to work after each turn,
 * until another model finds in the turn the proof that the goal is met.
 *
 *  - `command.ts` and `routes.ts`: the person's gestures;
 *  - `engine.ts`: the loop, and why it always ends;
 *  - `judge.ts` and `turn.ts`: what the turn showed, and who decides;
 *  - `store.ts`: what survives a restart.
 */
import { registerCommand } from './command.js';
import { createEngine } from './engine.js';
import { registerRoutes } from './routes.js';
import { createStore } from './store.js';
import type { Context } from './timon.js';

export const name = 'goal';

export function apply(ctx: Context): void {
  const store = createStore(ctx.sql);
  const engine = createEngine(ctx, store);
  engine.recover();
  ctx.effect(() => () => engine.dispose());

  // In the name of the conversation's owner: these may ask a model and send a message.
  ctx.events.on('event', ({ missionId, type, payload }) => engine.heard(missionId, type, payload));
  ctx.events.on('turn_complete', ({ missionId, outcome, quota }) => engine.turnEnded(missionId, outcome, quota));

  // In nobody's name, and at once: these only stop.
  ctx.timon.events.on((event) => {
    if (event.kind === 'mission_complete') engine.processEnded(event.missionId, event.status, event.reason ?? null, event.idle === true);
    else if (event.kind === 'turn_started') engine.turnStarted(event.missionId);
    else if (event.kind === 'event' && event.type === 'turn_interrupted'
      // A steer also cuts the turn, to open another one with its instruction.
      && !(event.payload as { reason?: string } | null)?.reason) engine.interrupted(event.missionId);
  });

  registerCommand(ctx, engine);
  registerRoutes(ctx, store, engine);
}
