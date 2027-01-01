/**
 * Timon's web proxy does not expose the engine's dedicated retry yet. The engine
 * checks the rights and the BLOCKED status itself, with the person's session: the
 * agent, the model and the project of the task never change here.
 */
import http from 'node:http';
import type { Router } from 'express';
import type { Context } from '../timon.js';
import { sessionCookie } from './presence.js';
import { exact } from './terminal.js';

export function registerKanban(router: Pick<Router, 'get' | 'post'>, ctx: Pick<Context, 'user' | 'caller'>, port: number): void {
  const person = (): boolean => ctx.caller()?.kind === 'person' && !!ctx.user()?.id;

  router.get('/kanban/status', (_req, res) => {
    res.setHeader('cache-control', 'no-store');
    if (!person()) {
      res.status(403).json({ error: 'person_required' });
      return;
    }
    res.json({ ideas: true, retry: true, ideaFiles: true });
  });

  router.post('/kanban/retry', (req, res) => {
    res.setHeader('cache-control', 'no-store');
    if (!person()) {
      res.status(403).json({ error: 'person_required' });
      return;
    }
    const body: unknown = req.body;
    if (!exact(body, 'id') || typeof body.id !== 'string' || !/^[A-Za-z0-9_-]{1,255}$/.test(body.id)) {
      res.status(400).json({ error: 'task_invalid' });
      return;
    }
    const cookie = sessionCookie(req.headers.cookie);
    if (!cookie || req.headers.authorization) {
      res.status(403).json({ error: 'session_required' });
      return;
    }
    const headers: http.OutgoingHttpHeaders = { cookie, 'content-type': 'application/json' };
    // The engine applies its own cross-site check to what the browser declared.
    for (const key of ['origin', 'sec-fetch-site']) if (req.headers[key]) headers[key] = req.headers[key];
    const job = http.request({
      host: '127.0.0.1', port, path: `/api/tasks/${body.id}/retry`, method: 'POST', headers,
    }, (reply) => {
      const code = reply.statusCode ?? 502;
      if (reply.headers['set-cookie']) res.setHeader('set-cookie', reply.headers['set-cookie']);
      if (code !== 200 || !reply.headers['content-type']?.startsWith('application/json')) {
        reply.resume();
        res.status(code >= 400 && code < 500 ? code : 502).json({ error: 'retry_failed' });
        return;
      }
      reply.on('error', () => res.destroy());
      res.setHeader('content-type', 'application/json');
      reply.pipe(res);
    });
    // No answer does not mean no retry: the phone is told to look again, not to repeat.
    job.on('error', () => {
      if (!res.headersSent) res.status(502).json({ error: 'retry_unconfirmed' });
    });
    job.setTimeout(15_000, () => job.destroy());
    job.end('{}');
  });
}
