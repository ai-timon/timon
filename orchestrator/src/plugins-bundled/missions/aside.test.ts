/**
 * `POST /api/missions/:id/aside`: who may ask a side question. The answer is a
 * model call on the owner's quota, so an anonymous caller, a reader the
 * conversation is shared with and a project reader are all refused, and nothing
 * is asked. Then the body, and the status of each failure.
 */
import '../../test-home.js';
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdirSync, writeFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import express from 'express';
import { createTestAccount } from '../../../tests/helpers/accounts.js';

await import('../../../tests/helpers/paid-license.js');
const missionRoutes = await import('./routes.js');
const { AsideError } = await import('../../mission-aside.js');
const { dbApi } = await import('../../db.js');
type AsideRunner = import('./routes.js').AsideRunner;

const owner = createTestAccount(dbApi, { email: 'aside-owner@test.local', name: 'Owner', passwordHash: 'unused' });
const reader = createTestAccount(dbApi, { email: 'aside-reader@test.local', name: 'Reader', passwordHash: 'unused' });
const mission = 'mission-aside-mine';
dbApi.createMission(mission, 'acme.main', 'Plan the release', undefined, owner.id);
dbApi.insertEvent(mission, 'user', { type: 'user', message: { role: 'user', content: 'Plan the release' } });

let calls: { id: string; ask: Parameters<AsideRunner>[1] }[] = [];
let failure: Error | null = null;
const runAside: AsideRunner = async (row, ask) => {
  calls.push({ id: row.id, ask });
  if (failure) throw failure;
  return { answer: 'Because of the lock.', backend: 'claude', model: 'sonnet' };
};
beforeEach(() => { calls = []; failure = null; });

async function ask(
  id: string,
  body: unknown,
  opts: { anonymous?: boolean; actor?: string; permissions?: string[] } = {},
): Promise<{ status: number; json: Record<string, unknown> }> {
  const app = express();
  app.use(express.json());
  if (!opts.anonymous) {
    app.use((req, _res, next) => {
      req.auth = {
        kind: 'api-token', user: null, isSuperadmin: false, actorId: opts.actor ?? owner.id,
        permissions: opts.permissions ?? ['missions:read'], missionId: null,
      } as never;
      next();
    });
  }
  missionRoutes.registerRoutes(app, undefined, undefined, undefined, runAside);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const r = await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/api/missions/${id}/aside`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
    });
    return { status: r.status, json: (await r.json()) as Record<string, unknown> };
  } finally { server.close(); }
}

const QUESTION = { question: 'Why this file?' };

test('an anonymous caller is refused and nothing is asked', async () => {
  assert.equal((await ask(mission, QUESTION, { anonymous: true })).status, 401);
  assert.deepEqual(calls, []);
});

test('a conversation that is someone else\'s, or only shared for reading, answers 404', async () => {
  assert.equal((await ask(mission, QUESTION, { actor: reader.id })).status, 404);
  dbApi.addMissionShare(mission, reader.id, owner.id);
  const shared = await ask(mission, QUESTION, { actor: reader.id });
  assert.deepEqual([shared.status, shared.json.code], [404, 'mission_not_found']);
  assert.deepEqual(calls, []);
});

test('an account that reads every conversation needs the right to start work too', async () => {
  const readAll = ['missions:read', 'missions:read:all'];
  assert.equal((await ask(mission, QUESTION, { actor: reader.id, permissions: readAll })).status, 403);
  assert.deepEqual(calls, []);
  assert.equal((await ask(mission, QUESTION, { actor: reader.id, permissions: [...readAll, 'missions:spawn'] })).status, 200);
  assert.equal(calls.length, 1);
});

test('the owner gets the answer, and the earlier exchanges go along', async () => {
  const history = [{ question: 'Which file?', answer: 'lock.ts' }];
  const r = await ask(mission, { question: '  Why this file?  ', history });
  assert.equal(r.status, 200);
  assert.deepEqual(r.json, { answer: 'Because of the lock.', backend: 'claude', model: 'sonnet' });
  assert.deepEqual(calls, [{ id: mission, ask: { question: 'Why this file?', history } }]);
});

test('a malformed or oversized body is a 400 and asks nothing', async () => {
  const exchange = { question: 'q', answer: 'a' };
  for (const body of [
    {}, { question: '   ' }, { question: 42 }, { question: 'x'.repeat(4_001) }, { ...QUESTION, surprise: true },
    { ...QUESTION, history: Array.from({ length: 21 }, () => exchange) },
    { ...QUESTION, history: [{ ...exchange, answer: 'x'.repeat(20_001) }] },
    { ...QUESTION, history: [{ question: 'q' }] },
  ]) {
    const r = await ask(mission, body);
    assert.deepEqual([r.status, r.json.code], [400, 'aside_body_invalid']);
  }
  assert.deepEqual(calls, []);
});

test('each failure has its own status and code', async () => {
  for (const [error, status, code] of [
    [new AsideError('in_progress', 'busy'), 409, 'aside_in_progress'],
    [new AsideError('remote_backend', 'remote'), 422, 'aside_remote_backend'],
    [new AsideError('timeout', 'late'), 504, 'aside_timeout'],
    [new AsideError('failed', 'quota'), 400, 'aside_failed'],
    [new Error('unexpected'), 400, 'aside_failed'],
  ] as const) {
    failure = error;
    const r = await ask(mission, QUESTION);
    assert.deepEqual([r.status, r.json.code], [status, code]);
  }
});

// Last: registering a membership source turns the install members-only for good.
test('members-only: a project reader may not ask, even on a conversation of their own', async () => {
  const { AGENTS_DIR } = await import('../../paths.js');
  const { createProject } = await import('../../projects.js');
  const { registerProjectMembershipSource } = await import('../../users/project-access.js');
  for (const project of ['aside-x', 'aside-y', 'aside-z']) {
    createProject(project, { name: project });
    mkdirSync(join(AGENTS_DIR, `${project}.dev`), { recursive: true });
    writeFileSync(join(AGENTS_DIR, `${project}.dev`, 'config.json'), JSON.stringify({ project }));
    dbApi.createMission(`mission-${project}`, `${project}.dev`, 'chat', undefined, reader.id);
  }
  const handle = registerProjectMembershipSource('aside-team', (userId) => (userId === reader.id
    ? [{ project: 'aside-x', role: 'reader' }, { project: 'aside-z', role: 'contributor' }] : []));
  try {
    assert.equal((await ask('mission-aside-x', QUESTION, { actor: reader.id })).status, 403);
    assert.equal((await ask('mission-aside-y', QUESTION, { actor: reader.id })).status, 404);
    assert.deepEqual(calls, []);
    assert.equal((await ask('mission-aside-z', QUESTION, { actor: reader.id })).status, 200);
  } finally {
    handle.release();
  }
});
