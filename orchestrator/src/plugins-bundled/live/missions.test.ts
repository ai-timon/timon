/**
 * The missions executor: a job becomes one read-only mission, its verdict
 * comes only from the answer's structured last line, a mission that ends
 * without one is a blocked check (never a pass), an agent whose backend
 * cannot stay read-only is refused before any reservation, and a restart
 * finds the mission again by its mark instead of starting another.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { JobRow } from './ledger.js';
import { missionBrief, missionsExecutor, parseMissionResult, type MissionsDeps } from './missions.js';

function job(over: Partial<JobRow> = {}): JobRow {
  return {
    id: 'ljob_1', request_id: 'lreq_1', thread_id: 't', user_id: 'alex', project: 'atlas', agent: 'lea', kind: 'test-report',
    action: 'Read the latest test report.', source: 'reports/latest.json', state: 'dispatching', receipt: null, verdict: null,
    verdict_rev: null, result: null, policy: 'on_failure', policy_version: 1, announce_call: null, announce_state: 'none',
    created_at: 1, updated_at: 1, ...over,
  };
}

function fake(over: Partial<MissionsDeps> = {}) {
  const spawned: Array<{ job: JobRow; brief: string }> = [];
  const replies = new Map<string, string>();
  const statuses = new Map<string, string>();
  let listener: (missionId: string, terminal: string | null) => void = () => {};
  const deps: MissionsDeps = {
    spawn: async (j, brief) => { spawned.push({ job: j, brief }); statuses.set('m1', 'running'); return 'm1'; },
    findByJob: () => null,
    status: (id) => statuses.get(id) ?? null,
    reply: (id) => replies.get(id) ?? null,
    watch: (l) => { listener = l; return () => { listener = () => {}; }; },
    readOnlyRefusal: () => null,
    agentInProject: () => true,
    ...over,
  };
  return { deps, spawned, replies, statuses, emit: (id: string, terminal: string | null) => listener(id, terminal) };
}

test('a job becomes one mission whose brief says read-only and asks for the structured line', async () => {
  const f = fake();
  const reports: Array<{ id: string; verdict: string }> = [];
  const executor = missionsExecutor(f.deps);
  const receipt = await executor.start(job(), (id, r) => reports.push({ id, verdict: r.verdict }));
  assert.equal(receipt, 'mission:m1');
  assert.equal(f.spawned.length, 1);
  assert.match(f.spawned[0]!.brief, /read-only/);
  assert.match(f.spawned[0]!.brief, /LIVE_RESULT/);
  assert.match(f.spawned[0]!.brief, /reports\/latest\.json/);
  assert.deepEqual(reports, [], 'nothing before the turn ends');
  f.replies.set('m1', 'I read it.\nLIVE_RESULT {"finished":true,"total":4,"failed":1,"failures":[{"id":"PREF-04","title":"Language kept","expected":"French","actual":"English"}]}');
  f.emit('m1', null);
  assert.deepEqual(reports, [{ id: 'ljob_1', verdict: 'failure' }]);
  f.emit('m1', 'completed');
  assert.equal(reports.length, 1, 'reported once');
});

test('a turn that ends without the line, or an agent that could not finish, blocks the check', () => {
  assert.deepEqual(parseMissionResult('test-report', 'All tests pass, I think.'), { verdict: 'blocked', summary: { reason: 'no_verdict' } });
  assert.deepEqual(parseMissionResult('test-report', null), { verdict: 'blocked', summary: { reason: 'no_verdict' } });
  assert.deepEqual(parseMissionResult('test-report', 'LIVE_RESULT {"finished":false}'), { verdict: 'blocked', summary: { reason: 'missing' } });
  assert.equal(parseMissionResult('test-report', 'LIVE_RESULT {"finished":true,"total":4,"failed":0}').verdict, 'success');
  assert.equal(parseMissionResult('test-report', 'LIVE_RESULT not json').verdict, 'blocked');
  // Only the last line counts: an example quoted earlier in the answer does not.
  assert.equal(parseMissionResult('test-report', 'LIVE_RESULT {"finished":true,"total":1,"failed":0}\nLIVE_RESULT {"finished":false}').verdict, 'blocked');
  const review = parseMissionResult('doc-review', 'LIVE_RESULT {"findings":[{"first":"Save","second":"Closing keeps"}]}');
  assert.equal(review.verdict, 'reviewed');
  assert.equal((review.summary as { findings: unknown[] }).findings.length, 1);
});

test('a mission that dies mid-turn reports a blocked check with what it ended on', async () => {
  const f = fake();
  const reports: string[] = [];
  const executor = missionsExecutor(f.deps);
  await executor.start(job(), (_id, r) => reports.push(r.verdict));
  f.replies.set('m1', 'The recipient could not complete this request (mission failed).');
  f.emit('m1', 'failed');
  assert.deepEqual(reports, ['blocked']);
});

test('an agent outside the project, or whose backend cannot stay read-only, is refused before the reservation', () => {
  const outside = missionsExecutor(fake({ agentInProject: () => false }).deps);
  assert.equal(outside.validate({ key: 'a', agent: 'lea', kind: 'test-report', action: 'x', announce: 'never' }, 'atlas'), 'agent_not_in_project');
  const writable = missionsExecutor(fake({ readOnlyRefusal: () => 'backend acme cannot guarantee a read-only run' }).deps);
  assert.equal(writable.validate({ key: 'a', agent: 'lea', kind: 'test-report', action: 'x', announce: 'never' }, 'atlas'), 'agent_cannot_run_read_only');
  assert.equal(writable.local, false, 'strict local mode refuses missions');
});

test('after a restart the mission is found by its mark and followed, never started again', () => {
  const f = fake({ findByJob: (id) => (id === 'ljob_1' ? 'm7' : null) });
  f.statuses.set('m7', 'completed');
  f.replies.set('m7', 'LIVE_RESULT {"finished":true,"total":2,"failed":0}');
  const executor = missionsExecutor(f.deps);
  assert.equal(executor.find(job()), 'mission:m7');
  const reports: string[] = [];
  executor.follow!(job({ state: 'running', receipt: 'mission:m7' }), (_id, r) => reports.push(r.verdict));
  assert.deepEqual(reports, ['success']);
  assert.equal(f.spawned.length, 0);
  assert.equal(executor.alive(job({ receipt: 'mission:gone' })), false);
});

test('the brief of a review asks for contradictions in the same structured form', () => {
  assert.match(missionBrief({ kind: 'doc-review', action: 'Review the guide.', project: 'atlas', source: 'guide.md' }), /"findings"/);
});
