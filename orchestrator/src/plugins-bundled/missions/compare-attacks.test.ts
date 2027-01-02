/** Adversarial probes of the model comparison: limits, races, what leaks. */
import '../../test-home.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const {
  PAIRS, answer, call, compare, conversation, emit, launchOf, other, owner, read,
} = await import('../../../tests/helpers/compare-models.js');
type Comparison = import('../../../tests/helpers/compare-models.js').Comparison;
const { waitUntil } = await import('../../../tests/helpers/wait-until.js');
const { db, dbApi } = await import('../../db.js');
const agent = await import('../../agent.js');

const keep = (c: Comparison, missionId: string, as: string | null = owner.id) =>
  call('POST', `/api/missions/${c.mission_id}/compare/${c.group}/keep`, { mission_id: missionId }, as);
const rows = (id: string) => dbApi.listEvents(id).map((e) => ({ type: e.type, payload: e.payload }));

test('a request past the 20 000 characters is refused by a code of its own, which the app can word', async () => {
  const origin = conversation();
  assert.equal((await compare(origin, PAIRS, '\u00e9'.repeat(20_000))).status, 201);
  const r = await compare(origin, PAIRS, 'x'.repeat(20_001));
  assert.equal(r.status, 400);
  const { code, params } = r.json as { code?: string; params?: unknown };
  assert.deepEqual({ code, params }, { code: 'compare_message_too_long', params: { max: 20_000 } });
});

test('another account and an anonymous caller can neither keep nor read an answer', async () => {
  const origin = conversation();
  const r = (await compare(origin)).json;
  const id = r.candidates[0]!.mission_id;
  answer(id);
  const before = rows(origin).length;
  assert.equal((await keep(r, id, other.id)).status, 404);
  assert.equal((await keep(r, id, null)).status, 401);
  for (const path of [`/api/missions/${id}`, `/api/missions/${origin}/compare/${r.group}`]) {
    assert.equal((await call('GET', path, undefined, other.id)).status, 404, path);
  }
  assert.equal(rows(origin).length, before);
});

test('an answer of another comparison, or of another conversation, is never kept', async () => {
  const a = conversation();
  const b = conversation();
  const first = (await compare(a)).json;
  const second = (await compare(a)).json;
  const foreign = (await compare(b)).json;
  for (const c of [first, second, foreign]) answer(c.candidates[0]!.mission_id);
  for (const id of [second.candidates[0]!.mission_id, foreign.candidates[0]!.mission_id, a, '../x']) {
    assert.equal((await keep(first, id)).status, 404, id);
  }
  assert.equal((await keep({ ...foreign, mission_id: a }, foreign.candidates[0]!.mission_id)).status, 404);
  // A compared mission is not a conversation to compare from.
  assert.equal((await compare(first.candidates[0]!.mission_id)).status, 404);
});

test('two different answers kept at once: one joins', async () => {
  const origin = conversation();
  const r = (await compare(origin)).json;
  const [claude] = r.candidates.map((one) => one.mission_id) as [string, string];
  const codex = r.candidates[1]!.mission_id;
  answer(claude);
  dbApi.insertEvent(codex, 'assistant', { type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text: 'Other.' }] } });
  dbApi.insertEvent(codex, 'result', { type: 'result', subtype: 'success', is_error: false });
  launchOf(codex).child.kill();
  await waitUntil(() => !agent.isRunning(codex), 'codex to end');
  const both = await Promise.all([keep(r, claude), keep(r, codex)]);
  assert.deepEqual(both.map((one) => one.status).sort(), [200, 409]);
  assert.equal(rows(origin).filter((e) => e.payload.includes('timon_compare')).length, 1);
});

test('a message sent while an answer is being kept never splits the exchange', async () => {
  const origin = conversation();
  const r = (await compare(origin, [{ backend: 'claude', model: 'opus' }, { backend: 'claude', model: 'sonnet' }])).json;
  const id = r.candidates[0]!.mission_id;
  answer(id);
  const [kept, sent] = await Promise.all([keep(r, id), call('POST', `/api/agents/${origin}/send`, { input: 'Meanwhile.' })]);
  const users = rows(origin).filter((e) => e.type === 'user' || e.type === 'assistant').map((e) => e.payload);
  const at = users.findIndex((p) => p.includes('Which risk matters most?'));
  if (kept.status === 200) assert.ok(users[at + 1]!.includes('The migration.'), `sent ${sent.status}: ${users.join('\n')}`);
  else assert.equal(at, -1);
});

test('a failed and a dry answer notify nobody and cannot be kept', async () => {
  const origin = conversation();
  const count = () => (db.prepare('SELECT COUNT(*) AS n FROM notifications').get() as { n: number }).n;
  const before = count();
  const r = (await compare(origin, [{ backend: 'claude', model: 'sonnet' }, { backend: 'claude', model: 'opus' }])).json;
  const [dry, broken] = r.candidates.map((one) => one.mission_id) as [string, string];
  emit(dry, { type: 'rate_limit_event', rate_limit_info: { status: 'rejected', resetsAt: Math.floor(Date.now() / 1000) + 3600, rateLimitType: 'five_hour' } });
  emit(dry, { type: 'result', subtype: 'success', is_error: true, api_error_status: 429, result: 'You\'ve hit your session limit', usage: {} });
  emit(broken, { type: 'result', subtype: 'error_during_execution', is_error: true, usage: {} });
  launchOf(dry).child.kill();
  launchOf(broken).child.kill();
  await new Promise((done) => setTimeout(done, 400));
  assert.deepEqual((await read(r)).map((one) => one.state), ['quota', 'failed']);
  assert.equal(count(), before, JSON.stringify(db.prepare('SELECT * FROM notifications').all()));
  assert.equal((await keep(r, dry)).json.code, 'compare_answer_unusable');
  assert.equal((await keep(r, broken)).json.code, 'compare_answer_unusable');
});

// The read-only launch is rewritten by looking flags up by name: a model named like one of them
// would move the rewrite onto the model's value, and the permission mode would be lost.
test('a model named like an option of the CLI is refused', async () => {
  const origin = conversation();
  const r = await compare(origin, [{ backend: 'claude', model: ' --allowedTools' }, { backend: 'claude', model: 'opus' }]);
  assert.deepEqual([r.status, r.json.code], [400, 'invalid_body']);
});
