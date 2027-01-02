/**
 * Routes of the goal, under `/api/plugins/goal`: what the conversation's screen
 * shows, and its three gestures. All of them are for the session of the account the
 * goal belongs to. An agent is refused even for its own conversation: it must not
 * move the bounds it works under.
 *
 * | Route                            | Answer                                         |
 * | -------------------------------- | ---------------------------------------------- |
 * | `GET /goals/:missionId`          | `{ goal }`, `null` when this account has none  |
 * | `POST /goals/:missionId/pause`   | `{ goal }`                                     |
 * | `POST /goals/:missionId/resume`  | `{ goal }`; 409 `goal_over` once it is over    |
 * | `POST /goals/:missionId/clear`   | `{ goal: null }`                               |
 *
 * A goal starts from the chat only (`/goal`), where the person's words go.
 */
import type { Request, Response } from 'express';
import type { Engine } from './engine.js';
import type { Store } from './store.js';
import type { Context } from './timon.js';

export function registerRoutes(ctx: Context, store: Store, engine: Engine): void {
  const { apiError, z } = ctx.timon.kit;
  const MissionId = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);
  const router = ctx.router();

  /** The account behind the request, or the refusal already sent. */
  function personOf(res: Response): string | null {
    const caller = ctx.caller();
    const user = ctx.user();
    if (caller?.kind === 'person' && user) return user.id;
    if (caller) res.status(403).json(apiError('forbidden', 'only a person follows and steers a goal'));
    else res.status(401).json(apiError('unauthorized', 'sign in first'));
    return null;
  }

  /** The conversation the path names, when this account has a goal there. */
  function goalOf(req: Request, owner: string): string | null {
    const id = MissionId.safeParse(req.params.missionId);
    return id.success && store.get(id.data)?.owner === owner ? id.data : null;
  }

  router.get('/goals/:missionId', (req, res) => {
    const owner = personOf(res);
    if (!owner) return;
    const id = goalOf(req, owner);
    res.json({ goal: id && engine.view(id) });
  });

  const gestures: Record<'pause' | 'resume' | 'clear', (missionId: string, res: Response) => Promise<void> | void> = {
    pause: (missionId) => engine.pause(missionId),
    clear: (missionId) => { engine.clear(missionId); },
    async resume(missionId, res) {
      const state = store.get(missionId)?.state;
      if (state === 'met' || state === 'impossible') res.status(409).json(apiError('goal_over', 'this goal is over'));
      else await engine.resume(missionId);
    },
  };
  for (const [name, gesture] of Object.entries(gestures)) {
    router.post(`/goals/:missionId/${name}`, async (req, res) => {
      const owner = personOf(res);
      if (!owner) return;
      const id = goalOf(req, owner);
      if (!id) { res.status(404).json(apiError('goal_not_found', 'goal not found')); return; }
      await gesture(id, res);
      if (!res.headersSent) res.json({ goal: engine.view(id) });
    });
  }
}
