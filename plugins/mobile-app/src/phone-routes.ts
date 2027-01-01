/** Routes the installed app calls: notifications and dictation, for the account of the phone. */
import type { Request, Response, Router } from 'express';
import type { createPushBroker } from './host/push.js';
import { createDictation } from './host/voice.js';
import type { Context } from './timon.js';

type Push = ReturnType<typeof createPushBroker>;

function failure(error: unknown, fallback: string): { status: number; code: string } {
  const known = error instanceof Error ? error as Error & { status?: unknown; code?: unknown } : null;
  return {
    status: typeof known?.status === 'number' ? known.status : 500,
    code: typeof known?.code === 'string' ? known.code : fallback,
  };
}

export function registerPhoneRoutes(router: Router, ctx: Context, push: Push): void {
  const route = (method: 'get' | 'post', path: string, fallback: string, run: (owner: string, req: Request) => unknown): void => {
    router[method](path, async (req: Request, res: Response) => {
      res.setHeader('cache-control', 'no-store');
      const owner = ctx.user()?.id;
      if (!owner || ctx.caller()?.kind !== 'person') { res.status(403).json({ error: 'person_required' }); return; }
      try {
        res.json(await run(owner, req));
      } catch (error) {
        const { status, code } = failure(error, fallback);
        res.status(status).json({ error: code });
      }
    });
  };

  route('get', '/push/status', 'push_unavailable', (owner) => push.status(owner));
  route('post', '/push/devices', 'push_unavailable', (owner, req) => push.register(owner, req.body?.id, req.body?.token, req.body?.language, req.body?.name, req.auth?.deviceId));
  route('post', '/push/devices/remove', 'push_unavailable', (owner, req) => push.remove(owner, req.body?.id));
  route('post', '/push/test', 'push_unavailable', (owner, req) => push.test(owner, req.body?.id));

  const dictation = createDictation();
  route('get', '/voice/status', 'voice_unavailable', () => dictation.status());
  route('post', '/voice/transcribe', 'voice_unavailable', (owner, req) => dictation.transcribe(owner, req.body));
}
