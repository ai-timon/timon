import assert from 'node:assert/strict';
import test from 'node:test';
import { askAgent, keepProgress, pendingQuestion, progressOf } from './ask-agent';
import { openQuestionForm, questionForm, resetQuestionFormsForTest, settleQuestionForm } from './question-forms';

type Reply = Response | (() => never);

/** Runs with a daemon that answers each call in turn; returns what it was asked. */
async function daemon<T>(replies: Reply[], run: () => Promise<T>): Promise<{ calls: Array<[string, unknown]>; result: T }> {
  const calls: Array<[string, unknown]> = [];
  const saved = globalThis.fetch;
  globalThis.fetch = (async (url: string, init?: RequestInit) => {
    calls.push([String(url), init?.body ? JSON.parse(String(init.body)) : undefined]);
    const reply = replies.shift();
    if (!reply) throw new Error(`nothing more was expected, not ${url}`);
    return typeof reply === 'function' ? reply() : reply;
  }) as typeof fetch;
  try {
    return { result: await run(), calls };
  } finally {
    globalThis.fetch = saved;
  }
}
const offline = (): never => { throw new TypeError('fetch failed'); };
const LATEST = '/api/ui/missions/latest?agent=plum';

test('a message goes on in the conversation of the agent', async () => {
  const shown = await daemon([Response.json({ ok: true })], () => askAgent('plum', 'm1', 'Hello'));
  assert.deepEqual(shown.calls, [['/api/ui/missions/m1/send', { input: 'Hello\n' }]]);
  assert.deepEqual(shown.result, { ok: true, missionId: 'm1' });

  const atRest = await daemon([Response.json({ mission: { id: 'm2' } }), Response.json({ ok: true })], () => askAgent('plum', '', 'Hello'));
  assert.deepEqual(atRest.calls, [[LATEST, undefined], ['/api/ui/missions/m2/send', { input: 'Hello\n' }]]);
});

test('without a conversation, or when it is gone, it starts a mission', async () => {
  const none = await daemon([Response.json({ mission: null }), Response.json({ mission_id: 'new' })], () => askAgent('plum', '', 'Hello'));
  assert.deepEqual(none.calls[1], ['/api/ui/missions', { agent: 'plum', input: 'Hello', resume_session_id: null }]);
  assert.deepEqual(none.result, { ok: true, missionId: 'new' });

  const gone = await daemon([Response.json({ error: 'mission not found', code: 'mission_not_found' }, { status: 404 }), Response.json({ mission_id: 'new' })], () => askAgent('plum', 'm1', 'Hello'));
  assert.deepEqual(gone.calls[1], ['/api/ui/missions', { agent: 'plum', input: 'Hello' }], 'on its own session');
});

test('a command a plugin answered is told, and is no failure without a conversation', async () => {
  const command = { name: 'goal', plugin: 'goal', message: 'Nothing to reach yet' };
  const open = await daemon([Response.json({ ok: true, command })], () => askAgent('plum', 'm1', '/goal'));
  assert.deepEqual(open.result, { ok: true, missionId: 'm1', answer: '/goal · Nothing to reach yet' });
  const none = await daemon([Response.json({ mission: null }), Response.json({ ok: true, command: { ...command, message: null } })], () => askAgent('plum', '', '/goal'));
  assert.deepEqual(none.result, { ok: true, missionId: '', answer: '/goal: done' });
});

test('a refusal is said, and starts no twin of the conversation', async () => {
  for (const [status, error] of [[403, 'forbidden'], [409, 'turn_in_progress'], [500, 'broken']] as const) {
    const { calls, result } = await daemon([Response.json({ error }, { status })], () => askAgent('plum', 'm1', 'Hello'));
    assert.equal(calls.length, 1, error);
    assert.ok(!result.ok && result.error, error);
  }
  const cut = await daemon([offline], () => askAgent('plum', 'm1', 'Hello'));
  assert.ok(!cut.result.ok && /Not sent/.test(cut.result.error));
  const unknown = await daemon([offline], () => askAgent('plum', '', 'Hello'));
  assert.equal(unknown.calls.length, 1, 'whether it has one is unknown');
  assert.equal(unknown.result.ok, false);
});

const QUESTIONS = [{ question: 'Which photo?', options: [{ label: 'Lake' }, { label: 'Forest' }] }, { question: 'Why?' }];

test('only a question is answered away from its conversation', async () => {
  const ask = (...pending: unknown[]) => daemon([Response.json({ pending })], () => pendingQuestion('m1'));
  const question = { id: 'q1', tool_name: 'ask_user', input: { questions: QUESTIONS } };
  const asked = await ask(question);
  assert.deepEqual(asked.calls, [['/api/ui/permissions?mission_id=m1', undefined]]);
  assert.deepEqual(asked.result, { id: 'q1', missionId: 'm1', questions: QUESTIONS });
  assert.equal((await ask({ id: 'p1', tool_name: 'Bash', input: { command: 'ls' } })).result, 'decision', 'a permission');
  assert.equal((await ask({ ...question, input: { questions: QUESTIONS, form: 'plan' } })).result, 'decision', 'a plan');
  assert.equal((await ask({ ...question, input: { questions: [{}] } })).result, 'decision', 'one it cannot draw');
  assert.equal((await ask()).result, null, 'nothing any more');
  assert.equal((await daemon([offline], () => pendingQuestion('m1'))).result, 'decision', 'one that could not be read');
});

test('an answer leaves once, and can leave again after a failure', async () => {
  resetQuestionFormsForTest();
  const progress = { index: 1, answers: [{ selected: [1], text: '' }, { selected: [], text: 'It is calm' }] };
  openQuestionForm({ id: 'q1', missionId: 'm1', questions: QUESTIONS });
  keepProgress('q1', progress);
  assert.deepEqual(progressOf(questionForm('q1')!), progress, 'read back as it was kept');
  const send = () => settleQuestionForm('q1', 'submit');
  const first = await daemon([Response.json({ error: 'broken' }, { status: 500 })], send);
  assert.equal(first.result.status, 'failed');
  const twice = await daemon([Response.json({ ok: true })], () => Promise.all([send(), send()]));
  assert.deepEqual(twice.result.map((one) => one.status), ['done', 'busy']);
  const [url, body] = twice.calls[0]!;
  assert.equal(url, '/api/ui/permissions/q1/resolve');
  assert.deepEqual((body as { updatedInput: unknown }).updatedInput, { answers: { 'Which photo?': 'Forest', 'Why?': 'It is calm' } });
});
