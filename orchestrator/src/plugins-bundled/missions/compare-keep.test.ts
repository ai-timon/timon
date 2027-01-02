/**
 * Keeping one answer of a model comparison: it joins the conversation once, all
 * or nothing, and the model that wrote it goes on from the whole thread.
 */
import '../../test-home.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { BusEvent } from '../../bus.js';

const {
  AGENT, PAIRS, answer, asThePerson, call, compare, conversation, emit, launches, launchOf, other, owner, read,
} = await import('../../../tests/helpers/compare-models.js');
type Comparison = import('../../../tests/helpers/compare-models.js').Comparison;
const { waitUntil } = await import('../../../tests/helpers/wait-until.js');
const { dbApi } = await import('../../db.js');
const { bus } = await import('../../bus.js');
const agent = await import('../../agent.js');
const { resumablePilot } = await import('../../wake.js');

const keep = (c: Comparison, missionId: string, as: string | null = owner.id) =>
  call<Comparison>('POST', `/api/missions/${c.mission_id}/compare/${c.group}/keep`, { mission_id: missionId }, as);
const send = (id: string, input: string) => call('POST', `/api/agents/${id}/send`, { input });
/** The visible thread, as the chat reads it. */
const thread = (id: string) => dbApi.listEvents(id).map((e) => ({
  id: e.id, type: e.type, payload: JSON.parse(e.payload) as Record<string, unknown>,
}));
const assistant = (text: string) => ({ type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text }] } });
const user = (text: string) => ({ type: 'user', message: { role: 'user', content: text } });
/** The process of a mission ends, as a one-shot CLI does after its answer. */
const settle = async (id: string) => {
  for (const { opts, child } of launches) if (opts.missionId === id) child.kill();
  await waitUntil(() => !agent.isRunning(id), 'the process to end');
};
/** Codex prints its own dialect: what counts is what was recorded. */
const answerRecorded = async (id: string, ...texts: string[]) => {
  for (const text of texts) dbApi.insertEvent(id, 'assistant', assistant(text));
  dbApi.insertEvent(id, 'result', { type: 'result', subtype: 'success', is_error: false, model: 'gpt-answered' });
  await settle(id);
};

/** Sends the next message, and checks what its launch received. */
async function goesOn(origin: string, model: string, heard: RegExp) {
  launches.length = 0;
  assert.equal((await send(origin, 'And then?')).status, 200);
  const { opts } = launchOf(origin);
  assert.equal(opts.cfg.model, model);
  assert.equal(opts.resumeSession, null);
  assert.match(opts.message, heard);
  assert.match(opts.message, /And then\?$/);
  await settle(origin);
  return opts;
}

test('the kept answer joins the conversation, and its model goes on from the whole thread', async () => {
  const origin = conversation();
  dbApi.setMissionInterrupted(origin, 'rate_limit');
  const r = await compare(origin);
  const [claude, codex] = r.json.candidates.map((one) => one.mission_id) as [string, string];
  assert.equal(r.json.kept, null);
  await answerRecorded(codex, 'Reading the plan.', 'The rollback.');

  const before = thread(origin).length;
  const heard: BusEvent[] = [];
  const listen = (ev: BusEvent) => { heard.push(ev); };
  bus.on(`mission:${origin}`, listen);
  const kept = await keep(r.json, codex);
  bus.off(`mission:${origin}`, listen);
  assert.equal(kept.status, 200, JSON.stringify(kept.json));
  assert.equal(kept.json.kept, codex);
  assert.deepEqual(kept.json.candidates.map((one) => one.state), ['stopped', 'done'], 'the one still working is stopped');
  assert.equal(agent.isRunning(claude), false);

  const added = thread(origin).slice(before);
  assert.deepEqual(added.map((e) => e.type), ['backend_switch', 'user', 'assistant', 'result']);
  assert.deepEqual(added[1]!.payload, user('Which risk matters most?'));
  assert.deepEqual(added[2]!.payload, {
    ...assistant('Reading the plan.\n\nThe rollback.'), timon_compare: { group: r.json.group, mission_id: codex },
  });
  assert.deepEqual(heard.map((ev) => (ev as { id?: number }).id), added.map((e) => e.id), 'an open thread hears them in order');
  const row = dbApi.getMission(origin)!;
  assert.deepEqual([row.backend_override, row.model_override, row.session_id, row.interrupted_reason], ['codex', 'gpt-6.1-sol', null, null]);
  assert.equal(row.total_cost_usd, null, 'the cost stays on the compared mission');
  assert.equal(dbApi.missionTurnOpen(origin), false);

  const next = await goesOn(origin, 'gpt-6.1-sol', /The plan is ready\.[\s\S]*Which risk matters most\?[\s\S]*The rollback\./);
  assert.equal(next.cfg.backend, 'codex');
});

test('an answer of the same provider: the live process goes, and the new one hears the answer', async () => {
  for (const [model, notices] of [
    ['opus', ['model_switch']],
    // The model the conversation runs on already: nothing to announce, the session still goes.
    ['haiku', []],
  ] as const) {
    const origin = conversation();
    dbApi.setMissionLlmOverrides(origin, 'claude', 'haiku');
    assert.equal((await send(origin, 'Go on.')).status, 200);
    answer(origin, 'Going on.');
    assert.equal(agent.isRunning(origin), true, 'idle, its process alive');
    const r = await compare(origin, [{ backend: 'claude', model }, PAIRS[1]]);
    const id = r.json.candidates[0]!.mission_id;
    answer(id);
    const before = thread(origin).length;
    const kept = await keep(r.json, id);
    assert.equal(kept.status, 200, JSON.stringify(kept.json));
    assert.equal(agent.isRunning(origin), false);
    assert.deepEqual(thread(origin).slice(before).map((e) => e.type).filter((type) => type.endsWith('_switch')), notices);
    await goesOn(origin, model, /Going on\.[\s\S]*The migration\./);
  }
});

test('an empty conversation keeps an answer, and a one-shot provider still receives it', async () => {
  const origin = randomUUID();
  dbApi.createMission(origin, AGENT, '', { channel: 'chat' }, owner.id);
  dbApi.setMissionLlmOverrides(origin, 'codex', 'gpt-6.1-sol');
  const r = await compare(origin);
  const id = r.json.candidates[1]!.mission_id;
  await answerRecorded(id, 'The rollback.');
  assert.equal((await keep(r.json, id)).status, 200);
  await goesOn(origin, 'gpt-6.1-sol', /The rollback\./);
});

/** A turn nobody typed, as a task return opens it: no replay is asked for. */
async function systemTurn(origin: string, text: string) {
  launches.length = 0;
  const from = { kind: 'system', from: 'orchestrator' } as const;
  const sent = await agent.sendToAgent(origin, text, undefined, from);
  if (sent !== 'delivered') {
    assert.equal(sent, 'no_live_process');
    assert.equal(await agent.respawnWithResume(origin, text, undefined, from), true);
  }
  return launchOf(origin).opts;
}

test('a turn nobody typed hears the kept answer too, and the session it opens is then resumed', async () => {
  for (const index of [0, 1]) {
    const origin = conversation();
    const r = await compare(origin);
    const { mission_id: id, model } = r.json.candidates[index]!;
    if (index === 0) answer(id, 'The rollback.');
    else await answerRecorded(id, 'The rollback.');
    assert.equal((await keep(r.json, id)).status, 200);
    assert.equal(resumablePilot(origin), origin, 'a task return still comes back to this conversation');
    assert.equal(await agent.respawnWithResume(origin, '/compact', undefined, null, null, undefined, { agentCommand: true }), false,
      'a command has no session to act on');

    // A launch that dies before it answers heard nothing: the thread is still owed.
    for (const text of ['Task finished.', 'Another task finished.']) {
      const opts = await systemTurn(origin, text);
      assert.equal(opts.cfg.model, model);
      assert.equal(opts.resumeSession, null);
      assert.match(opts.message, /The plan is ready\.[\s\S]*Which risk matters most\?[\s\S]*The rollback\./);
      assert.ok(opts.message.endsWith(text));
      await settle(origin);
    }

    dbApi.insertEvent(origin, 'system', { type: 'system', subtype: 'init', session_id: 'session-after' });
    dbApi.setMissionSession(origin, 'session-after');
    const resumed = await systemTurn(origin, 'A third one.');
    assert.equal(resumed.resumeSession, 'session-after');
    assert.doesNotMatch(resumed.message, /The rollback\./);
    await settle(origin);
  }
});

test('a provider that never reported a session receives the kept answer once', async () => {
  const origin = conversation();
  dbApi.setMissionLlmOverrides(origin, 'codex', 'gpt-6.1-luna');
  dbApi.clearMissionSession(origin);
  assert.equal(dbApi.turnEndedWithoutSession(origin, 'codex'), true);
  const r = await compare(origin);
  const id = r.json.candidates[1]!.mission_id;
  await answerRecorded(id, 'The rollback.');
  assert.equal((await keep(r.json, id)).status, 200);
  await goesOn(origin, 'gpt-6.1-sol', /The plan is ready\.[\s\S]*The rollback\./);

  // That turn succeeds, without a session again: each message goes alone, as before.
  dbApi.insertEvent(origin, 'result', { type: 'result', subtype: 'success', is_error: false });
  launches.length = 0;
  assert.equal((await send(origin, 'And now?')).status, 200);
  assert.equal(launchOf(origin).opts.message, 'And now?');
  await settle(origin);
});

test('one answer per comparison, even asked twice at once', async () => {
  const origin = conversation();
  const r = await compare(origin);
  const id = r.json.candidates[0]!.mission_id;
  answer(id);
  const both = await Promise.all([keep(r.json, id), keep(r.json, id)]);
  assert.deepEqual(both.map((one) => one.status).sort(), [200, 409]);
  assert.match(String(both.find((one) => one.status === 409)!.json.code), /^(compare_already_kept|turn_in_progress)$/);
  assert.equal((await keep(r.json, id)).json.code, 'compare_already_kept');
  assert.equal(thread(origin).filter((e) => e.payload.timon_compare).length, 1);
  assert.equal((await read(r.json)).length, 2, 'the other answers stay readable');
});

test('an answer that cannot be kept changes nothing', async () => {
  const origin = conversation();
  const r = await compare(origin, [...PAIRS, { backend: 'claude', model: 'opus' }]);
  const [first, second, third] = r.json.candidates.map((one) => one.mission_id) as [string, string, string];
  const state = () => JSON.stringify([dbApi.getMission(origin), dbApi.listEvents(origin).length, dbApi.getMission(first)?.source_meta]);
  const before = state();
  const refused = async (missionId: string, status: number, code: string) => {
    const out = await keep(r.json, missionId);
    assert.deepEqual([out.status, out.json.code], [status, code], JSON.stringify(out.json));
    assert.equal(state(), before, code);
  };
  await refused(first, 409, 'compare_answer_unfinished');
  answer(first);
  await call('DELETE', `/api/missions/${second}`);
  await waitUntil(() => !agent.isRunning(second), 'the stop');
  await refused(second, 409, 'compare_answer_unusable');
  emit(third, { type: 'result', subtype: 'success', is_error: false, result: '', usage: {} });
  await refused(third, 409, 'compare_answer_unusable');
  await refused(randomUUID(), 404, 'compare_not_found');
  await refused((await compare(conversation())).json.candidates[0]!.mission_id, 404, 'compare_not_found');
  await agent.whileTurnPrepares(origin, () => refused(first, 409, 'turn_in_progress'));
  const invalid = await call('POST', `/api/missions/${origin}/compare/${r.json.group}/keep`, { mission_id: first, model: 'x' });
  assert.deepEqual([invalid.status, invalid.json.code], [400, 'invalid_body']);

  // Who may: the owner alone, not even a reader of the conversation.
  assert.equal((await keep(r.json, first, null)).status, 401);
  assert.equal((await keep(r.json, first, other.id)).status, 404);
  dbApi.addMissionShare(origin, other.id, owner.id);
  assert.equal((await keep(r.json, first, other.id)).status, 404);
  assert.equal(state(), before);

  // A write that fails half-way leaves nothing behind, and nothing was announced.
  const heard: BusEvent[] = [];
  const listen = (ev: BusEvent) => { heard.push(ev); };
  const clear = dbApi.clearMissionSession;
  bus.on(`mission:${origin}`, listen);
  dbApi.clearMissionSession = () => { throw new Error('disk full'); };
  try { assert.equal((await keep(r.json, first)).status, 500); } finally {
    dbApi.clearMissionSession = clear;
    bus.off(`mission:${origin}`, listen);
  }
  assert.equal(state(), before);
  assert.deepEqual(heard, []);

  dbApi.insertEvent(origin, 'user', user('Something else.'));
  assert.equal((await keep(r.json, first)).json.code, 'compare_conversation_moved');
});

/** A conversation whose last message, `event`, can be edited. */
function withMessage(text: string): { origin: string; event: number } {
  const origin = conversation();
  const event = dbApi.insertEvent(origin, 'user', user(text)).id;
  dbApi.insertEvent(origin, 'result', { type: 'result', is_error: false });
  return { origin, event };
}
const rewind = <T = Record<string, unknown>>(origin: string, event: number) =>
  asThePerson(() => call<T>('POST', `/api/missions/${origin}/rewind`, { event_id: event }));
const undo = (origin: string) => asThePerson(() => call('POST', `/api/missions/${origin}/rewind/undo`));

test('a message edited after the comparison refuses the answer, its undo allows it again', async () => {
  const { origin, event } = withMessage('Shorter.');
  const r = await compare(origin);
  const id = r.json.candidates[0]!.mission_id;
  answer(id);
  assert.equal((await rewind(origin, event)).status, 200);
  assert.equal((await keep(r.json, id)).json.code, 'compare_conversation_moved');
  assert.equal((await undo(origin)).status, 200);
  assert.equal((await keep(r.json, id)).status, 200);
});

test('an answer kept right after an edit follows the cut thread, never the session from before it', async () => {
  const { origin, event } = withMessage('A dropped idea.');
  assert.equal((await rewind(origin, event)).status, 200);
  const r = await compare(origin);
  const id = r.json.candidates[0]!.mission_id;
  answer(id);
  assert.equal((await keep(r.json, id)).status, 200);
  const next = await goesOn(origin, 'sonnet', /The migration\./);
  assert.doesNotMatch(next.message, /dropped idea/);
});

test('a kept exchange is edited and restored like any other', async () => {
  const origin = conversation();
  const r = await compare(origin);
  const id = r.json.candidates[0]!.mission_id;
  answer(id);
  assert.equal((await keep(r.json, id)).status, 200);
  const whole = thread(origin).map((e) => e.id);
  const question = thread(origin).findLast((e) => e.type === 'user')!.id;
  const cut = await rewind<{ restored: { text: string } }>(origin, question);
  assert.equal(cut.status, 200);
  assert.equal(cut.json.restored.text, 'Which risk matters most?');
  assert.equal(thread(origin).some((e) => e.payload.timon_compare), false);
  assert.equal((await keep(r.json, id)).json.code, 'compare_already_kept', 'once per comparison, edited or not');
  assert.equal((await undo(origin)).status, 200);
  assert.deepEqual(thread(origin).map((e) => e.id), whole);
  await goesOn(origin, 'sonnet', /The migration\./);
});

test('keeping an answer adds no conversation to the lists, and a deletion takes the kept one along', async () => {
  const origin = conversation();
  const r = await compare(origin);
  const ids = r.json.candidates.map((one) => one.mission_id);
  answer(ids[0]!);
  const listed = () => dbApi.listMissions(500).map((m) => m.id).sort();
  const before = listed();
  assert.equal((await keep(r.json, ids[0]!)).status, 200);
  assert.deepEqual(listed(), before);
  assert.deepEqual(dbApi.searchMissions({ q: 'migration' }).filter((m) => ids.includes(m.mission_id)), []);

  assert.equal((await asThePerson(() => call('POST', `/api/missions/${origin}/purge`, {}))).status, 200);
  for (const id of [origin, ...ids]) assert.equal(dbApi.getMission(id), undefined);
});
