/**
 * The Live ledger against the acceptance scenarios: two jobs on one request
 * coming back out of order, at most one announcement and only at a pause,
 * nothing said after a hang-up, an account switch, a revoked access, a mute
 * or a conflicting verdict, no job started twice, and Live switched off
 * without losing accepted work. In-memory SQLite, a hand-driven clock, and
 * the read-only inspector reading fixture files from a temporary project.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { ANNOUNCE_CONFIRM_MS, CLOSING_GRACE_MS, LiveLedger, isLiveError, type JobRow, type ProposalInput } from './ledger.js';
import { findSource, inspectExecutor, readTestReport, reviewDocument, type LiveExecutor } from './executor.js';
import { LiveService, strictLocalBlockers } from './service.js';

const FAILING = JSON.stringify({ finished: true, total: 4, passed: 3, failed: 1, failures: [{ id: 'PREF-04', title: 'Language kept after a restart', expected: 'French', actual: 'English' }] });
const PASSING = JSON.stringify({ finished: true, total: 4, passed: 4, failed: 0, failures: [] });
const GUIDE = [
  '# Atlas draft',
  '## Saving a preference',
  'After choosing the dashboard language, select "Save". Closing the window directly will cancel the changes.',
  '## FAQ',
  'Do I need to save the language? No. Closing the window is enough to keep the changes.',
].join('\n');

type Gate = { release: () => void; promise: Promise<void> };
function gate(): Gate {
  let release = () => {};
  const promise = new Promise<void>((r) => { release = r; });
  return { release, promise };
}

function world(opts: { report?: string | null } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'timon-live-atlas-'));
  mkdirSync(join(dir, 'reports'));
  if (opts.report !== null) writeFileSync(join(dir, 'reports', 'latest.json'), opts.report ?? FAILING);
  writeFileSync(join(dir, 'guide.md'), GUIDE);
  let clock = 1_000_000;
  let on = true;
  const denied = new Set<string>();
  const gates = { review: gate(), report: gate() };
  const ledger = new LiveLedger({
    db: new Database(':memory:'),
    now: () => clock,
    enabled: () => on,
    canAccess: (user, project) => (project === 'atlas' || project === 'boreal') && !denied.has(`${user}:${project}`),
  });
  const executor = inspectExecutor({
    projectDir: (p) => (p === 'atlas' ? dir : p === 'boreal' ? dir : null),
    agentInProject: (agent, p) => (p === 'atlas' && (agent === 'lea' || agent === 'paul')) || (p === 'boreal' && agent === 'mila'),
    delayMs: { 'doc-review': 1, 'test-report': 2 },
    wait: (ms) => (ms === 1 ? gates.review.promise : gates.report.promise),
  });
  const service = new LiveService(ledger, executor);
  return {
    dir, ledger, service, gates,
    tick: (ms: number) => { clock += ms; },
    setEnabled: (value: boolean) => { on = value; },
    deny: (user: string, project: string) => { denied.add(`${user}:${project}`); },
  };
}

/** Lets released inspections read their file: real disk I/O, so a short
 *  timer rather than a few microtask turns. */
const flush = () => new Promise<void>((r) => { setTimeout(r, 60); });

function atlas(turnId = 'u1', proposalKey = 'D42'): ProposalInput {
  return {
    proposalKey,
    turnId,
    project: 'atlas',
    jobs: [
      { key: 'T1', agent: 'lea', kind: 'test-report', action: 'Read the latest test report and give a verdict.', source: 'reports/latest.json', announce: 'on_failure' },
      { key: 'T2', agent: 'paul', kind: 'doc-review', action: 'Point out the contradicting instruction of the guide.', source: 'guide.md', announce: 'never' },
    ],
  };
}

function ok<T>(value: T | { error: string }): T {
  assert.ok(!isLiveError(value), `unexpected refusal ${JSON.stringify(value)}`);
  return value as T;
}

function validate(w: ReturnType<typeof world>) {
  return (job: Parameters<LiveExecutor['validate']>[0], project: string) => w.service.executor.validate(job, project);
}

/** Opens a call, says the request, reserves it and hands the jobs over. */
async function demo(w: ReturnType<typeof world>, user = 'alex') {
  const call = ok(w.ledger.openCall(user, 'device-1', 'simulation'));
  ok(w.ledger.addTurn(call.id, user, { turnId: 'u1', role: 'user', text: 'On Atlas, ask Lea to read the last test report and Paul to review the documentation.' }));
  const request = ok(w.ledger.propose(call.id, user, atlas(), validate(w)));
  w.service.dispatchAll(request.jobs);
  await flush();
  const [t1, t2] = request.jobs as [JobRow, JobRow];
  return { call, request, t1, t2 };
}

const quiet = { userSpeaking: false, playerBusy: false };

test('V01 nominal: Paul first in silence, the failure Lea found said once, at the pause, never over the user', async () => {
  const w = world();
  const { call, t1, t2 } = await demo(w);
  assert.equal(w.ledger.job(t1.id)!.state, 'running');
  assert.equal(w.ledger.job(t1.id)!.receipt, `inspect:${t1.id}`);

  w.gates.review.release();
  await flush();
  const paul = w.ledger.job(t2.id)!;
  assert.equal(paul.verdict, 'reviewed');
  const findings = (JSON.parse(paul.result!) as { findings: Array<{ first: string; second: string }> }).findings;
  assert.equal(findings.length, 1, 'the save / close contradiction is reported');
  assert.match(findings[0]!.first, /cancel/);
  assert.equal(paul.announce_state, 'none', 'a review is never announced');

  ok(w.ledger.addTurn(call.id, 'alex', { turnId: 'u2', role: 'user', text: 'For Boreal, I would like a page for freelancers.' }));
  w.gates.report.release();
  await flush();
  // The same failure delivered twice while the user speaks.
  ok(w.ledger.recordResult(t1.id, { rev: 1, verdict: 'failure', summary: {} }));
  assert.equal(w.ledger.nextAnnouncement(call.id, 'alex', { userSpeaking: true, playerBusy: false }), null);

  const said = ok(w.ledger.nextAnnouncement(call.id, 'alex', quiet));
  assert.ok(said && said.jobId === t1.id && said.verdict === 'failure');
  assert.deepEqual((said.summary as { total: number; failed: number }), { total: 4, failed: 1, failures: [{ id: 'PREF-04', title: 'Language kept after a restart', expected: 'French', actual: 'English' }] });
  assert.equal(w.ledger.nextAnnouncement(call.id, 'alex', quiet), null, 'one announcement at a time');
  assert.equal(ok(w.ledger.confirmAnnouncement(call.id, 'alex', said.id)), true);
  assert.equal(w.ledger.nextAnnouncement(call.id, 'alex', quiet), null, 'never twice');
  assert.equal(w.ledger.job(t1.id)!.announce_state, 'delivered');
  assert.equal(w.ledger.jobs('alex').length, 2, 'two written results');
});

test('V02 passing tests: verdict written, nothing said', async () => {
  const w = world({ report: PASSING });
  const { call, t1 } = await demo(w);
  w.gates.review.release(); w.gates.report.release();
  await flush();
  assert.equal(w.ledger.job(t1.id)!.verdict, 'success');
  assert.equal(w.ledger.nextAnnouncement(call.id, 'alex', quiet), null);
});

test('V03 no report: the check is blocked, no verdict invented, nothing said', async () => {
  const w = world({ report: null });
  const { call, t1 } = await demo(w);
  w.gates.report.release();
  await flush();
  const job = w.ledger.job(t1.id)!;
  assert.equal(job.verdict, 'blocked');
  assert.deepEqual(JSON.parse(job.result!), { reason: 'missing' });
  assert.equal(w.ledger.nextAnnouncement(call.id, 'alex', quiet), null);
});

test('V05 access withdrawn after the result: nothing about Atlas is said or listed', async () => {
  const w = world();
  const { call } = await demo(w);
  w.gates.report.release(); w.gates.review.release();
  await flush();
  w.deny('alex', 'atlas');
  assert.equal(w.ledger.nextAnnouncement(call.id, 'alex', quiet), null);
  assert.deepEqual(w.ledger.jobs('alex'), []);
});

test('V06 hang-up right after the reservation: sound stops, work goes on, results stay written', async () => {
  const w = world();
  const { call, t1, t2 } = await demo(w);
  ok(w.ledger.closeCall(call.id, 'alex', 'hangup'));
  w.gates.report.release(); w.gates.review.release();
  await flush();
  assert.equal(w.ledger.job(t1.id)!.verdict, 'failure');
  assert.equal(w.ledger.job(t2.id)!.verdict, 'reviewed');
  assert.equal(w.ledger.nextAnnouncement(call.id, 'alex', quiet), null);
  // Reopening the thread is a new call: no announcement inherited.
  const again = ok(w.ledger.openCall('alex', 'device-1', 'simulation'));
  assert.equal(w.ledger.nextAnnouncement(again.id, 'alex', quiet), null);
});

test('V07 another account: none of Atlas reaches B, and a stale close from A changes nothing for B', async () => {
  const w = world();
  const { call: a } = await demo(w, 'alex');
  const b = ok(w.ledger.openCall('sam', 'device-1', 'simulation'));
  w.gates.report.release(); w.gates.review.release();
  await flush();
  assert.deepEqual(w.ledger.jobs('sam'), []);
  assert.equal(w.ledger.nextAnnouncement(b.id, 'sam', quiet), null);
  const stale = w.ledger.closeCall(a.id, 'sam', 'abandon');
  assert.ok(isLiveError(stale) && stale.error === 'live_call_not_found');
  assert.equal(w.ledger.call(b.id)!.status, 'open');
  assert.ok(isLiveError(w.ledger.nextAnnouncement(a.id, 'sam', quiet)));
});

test('V08 restriction after the hang-up: journaled only, no work started by a late proposal', () => {
  const w = world();
  const call = ok(w.ledger.openCall('alex', 'device-1', 'simulation'));
  ok(w.ledger.addTurn(call.id, 'alex', { turnId: 'u1', role: 'user', text: 'On Atlas' }));
  ok(w.ledger.closeCall(call.id, 'alex', 'hangup'));
  const late = ok(w.ledger.addTurn(call.id, 'alex', { turnId: 'u2', role: 'user', text: 'read only.' }));
  assert.equal(late.journalOnly, true);
  const proposal = w.ledger.propose(call.id, 'alex', atlas('u1'), validate(w));
  assert.ok(isLiveError(proposal) && proposal.error === 'live_call_not_open');
  assert.deepEqual(w.ledger.jobs('alex'), []);
  assert.deepEqual(w.ledger.messages('alex').map((m) => m.journalOnly), [false, true]);
  w.tick(CLOSING_GRACE_MS);
  assert.ok(isLiveError(w.ledger.addTurn(call.id, 'alex', { turnId: 'u3', role: 'user', text: 'too late' })));
});

test('V08 an abandoned call takes nothing more, not even the journal', () => {
  const w = world();
  const call = ok(w.ledger.openCall('alex', 'device-1', 'simulation'));
  ok(w.ledger.closeCall(call.id, 'alex', 'abandon'));
  assert.ok(isLiveError(w.ledger.addTurn(call.id, 'alex', { turnId: 'u1', role: 'user', text: 'words of the old account' })));
});

test('V09 missing receipt: "to verify", never started again, also after a restart', async () => {
  const w = world();
  const call = ok(w.ledger.openCall('alex', 'device-1', 'simulation'));
  ok(w.ledger.addTurn(call.id, 'alex', { turnId: 'u1', role: 'user', text: 'x' }));
  const request = ok(w.ledger.propose(call.id, 'alex', atlas(), validate(w)));
  const [t1, t2] = request.jobs as [JobRow, JobRow];
  let starts = 0;
  const broken = new LiveService(w.ledger, { ...w.service.executor, start: async () => { starts += 1; throw new Error('connection lost after sending'); } });
  await broken.dispatch(t1.id);
  assert.equal(w.ledger.job(t1.id)!.state, 'uncertain');
  // A crash between "taken" and "receipt".
  assert.ok(w.ledger.claim(t2.id));
  const counts = broken.recover();
  assert.deepEqual(counts, { recovered: 0, uncertain: 1 });
  await broken.dispatch(t1.id); await broken.dispatch(t2.id);
  assert.equal(starts, 1, 'nothing is handed over twice');
  assert.equal(w.ledger.job(t2.id)!.state, 'uncertain');
  assert.equal(w.ledger.nextAnnouncement(call.id, 'alex', quiet), null);
});

test('V09 a running job whose work did not survive a restart is to verify, not restarted', async () => {
  const w = world();
  const { t1 } = await demo(w);
  const restarted = new LiveService(w.ledger, inspectExecutor({ projectDir: () => w.dir, agentInProject: () => true }));
  restarted.recover();
  assert.equal(w.ledger.job(t1.id)!.state, 'uncertain');
});

test('V10 a repeated proposal reserves nothing more and never takes the next sentence', async () => {
  const w = world();
  const call = ok(w.ledger.openCall('alex', 'device-1', 'simulation'));
  ok(w.ledger.addTurn(call.id, 'alex', { turnId: 'u1', role: 'user', text: 'Atlas' }));
  const first = ok(w.ledger.propose(call.id, 'alex', atlas('u1', 'del-A'), validate(w)));
  ok(w.ledger.addTurn(call.id, 'alex', { turnId: 'u2', role: 'user', text: 'Boreal' }));
  const repeat = ok(w.ledger.propose(call.id, 'alex', atlas('u1', 'del-A'), validate(w)));
  assert.equal(repeat.replayed, true);
  assert.equal(repeat.requestId, first.requestId);
  const conflict = w.ledger.propose(call.id, 'alex', { ...atlas('u2', 'del-A') }, validate(w));
  assert.ok(isLiveError(conflict) && conflict.error === 'live_proposal_conflict');
  const stolen = w.ledger.propose(call.id, 'alex', atlas('u1', 'del-A2'), validate(w));
  assert.ok(isLiveError(stolen) && stolen.error === 'live_turn_used');
  const boreal = ok(w.ledger.propose(call.id, 'alex', {
    proposalKey: 'del-B', turnId: 'u2', project: 'boreal',
    jobs: [{ key: 'B1', agent: 'mila', kind: 'doc-review', action: 'Two headlines for freelancers.', source: 'guide.md', announce: 'never' }],
  }, validate(w)));
  assert.notEqual(boreal.requestId, first.requestId);
  assert.equal(w.ledger.jobs('alex').length, 3);
  // A turn never finalized in this call backs nothing.
  const unknown = w.ledger.propose(call.id, 'alex', atlas('u9', 'del-C'), validate(w));
  assert.ok(isLiveError(unknown) && unknown.error === 'live_turn_unknown');
});

test('V11 engine switch: the new call inherits no announcement, the old one cannot speak', async () => {
  const w = world();
  const { call: a, t1 } = await demo(w);
  const b = ok(w.ledger.openCall('alex', 'device-1', 'chain:sherpa-local+piper'));
  assert.equal(w.ledger.call(a.id)!.status, 'closed', 'one capture per device');
  w.gates.report.release(); w.gates.review.release();
  await flush();
  assert.equal(w.ledger.job(t1.id)!.verdict, 'failure');
  assert.equal(w.ledger.nextAnnouncement(b.id, 'alex', quiet), null);
  assert.equal(w.ledger.nextAnnouncement(a.id, 'alex', quiet), null);
});

test('V12 announcements turned back on in the new call: one, after the access is read again', async () => {
  const w = world();
  const { call: a, t1 } = await demo(w);
  const b = ok(w.ledger.openCall('alex', 'device-1', 'chain:sherpa-local+piper'));
  ok(w.ledger.setPolicy(b.id, 'alex', t1.id, 'on_failure', true));
  w.gates.report.release(); w.gates.review.release();
  await flush();
  assert.equal(w.ledger.nextAnnouncement(a.id, 'alex', quiet), null);
  const said = ok(w.ledger.nextAnnouncement(b.id, 'alex', quiet));
  assert.equal(said?.jobId, t1.id);
  assert.equal(w.ledger.job(t1.id)!.state, 'done', 'changing the rule restarted nothing');
});

test('V13 two incompatible verdicts for one revision: to verify, nothing said', async () => {
  const w = world();
  const { call, t1 } = await demo(w);
  w.gates.report.release();
  await flush();
  ok(w.ledger.recordResult(t1.id, { rev: 1, verdict: 'success', summary: { total: 4, failed: 0 } }));
  assert.equal(w.ledger.job(t1.id)!.verdict, 'to_verify');
  assert.equal(w.ledger.nextAnnouncement(call.id, 'alex', quiet), null);
  // A later revision is a correction, and is said under the rule.
  ok(w.ledger.recordResult(t1.id, { rev: 2, verdict: 'failure', summary: { total: 4, failed: 1 } }));
  assert.ok(ok(w.ledger.nextAnnouncement(call.id, 'alex', quiet)));
});

test('V14 muted just before the pause: both results kept, nothing said, no new work', async () => {
  const w = world();
  const { call, t1 } = await demo(w);
  w.gates.report.release(); w.gates.review.release();
  await flush();
  ok(w.ledger.setPolicy(call.id, 'alex', t1.id, 'never', false));
  assert.equal(w.ledger.nextAnnouncement(call.id, 'alex', quiet), null);
  assert.equal(w.ledger.jobs('alex').filter((j) => j.verdict !== null).length, 2);
  assert.equal(w.ledger.jobs('alex').length, 2);
});

test('V15 strict local mode names what would leave the machine', () => {
  const local = { id: 'inspect', local: true };
  assert.deepEqual(strictLocalBlockers({ id: 'simulation' }, local), []);
  assert.deepEqual(strictLocalBlockers({ id: 'chain', parts: { stt: 'sherpa-local', dialogue: 'simulation', tts: 'desktop-voice' } }, local), []);
  assert.deepEqual(strictLocalBlockers({ id: 'gpt-live' }, local), ['gpt-live']);
  assert.deepEqual(strictLocalBlockers({ id: 'chain', parts: { stt: 'sherpa-local', dialogue: 'some-cloud-llm', tts: 'piper' } }, local), ['some-cloud-llm']);
  assert.deepEqual(strictLocalBlockers({ id: 'chain', parts: { stt: 'sherpa-local', tts: 'piper' } }, local), ['missing']);
  assert.deepEqual(strictLocalBlockers({ id: 'simulation' }, { id: 'missions', local: false }), ['executor:missions']);
});

test('V16 Live switched off after acceptance: no new call or work, accepted work followed, pending work frozen for good', async () => {
  const w = world();
  const call = ok(w.ledger.openCall('alex', 'device-1', 'simulation'));
  ok(w.ledger.addTurn(call.id, 'alex', { turnId: 'u1', role: 'user', text: 'x' }));
  const request = ok(w.ledger.propose(call.id, 'alex', atlas(), validate(w)));
  const [t1, t2] = request.jobs as [JobRow, JobRow];
  await w.service.dispatch(t1.id);
  w.setEnabled(false);
  await w.service.dispatch(t2.id);
  assert.equal(w.ledger.job(t2.id)!.state, 'frozen');
  assert.ok(isLiveError(w.ledger.openCall('alex', 'device-2', 'simulation')));
  ok(w.ledger.addTurn(call.id, 'alex', { turnId: 'u2', role: 'user', text: 'y' }));
  assert.ok(isLiveError(w.ledger.propose(call.id, 'alex', { ...atlas('u2', 'D43') }, validate(w))));
  w.gates.report.release();
  await flush();
  assert.equal(w.ledger.job(t1.id)!.verdict, 'failure', 'accepted work keeps its written result');
  assert.equal(w.ledger.nextAnnouncement(call.id, 'alex', quiet), null);
  w.setEnabled(true);
  await w.service.dispatch(t2.id);
  assert.equal(w.ledger.job(t2.id)!.state, 'frozen', 'switching back on revives nothing');
});

test('an announcement never confirmed turns uncertain and is not read again', async () => {
  const w = world();
  const { call, t1 } = await demo(w);
  w.gates.report.release();
  await flush();
  const said = ok(w.ledger.nextAnnouncement(call.id, 'alex', quiet));
  assert.ok(said);
  w.tick(ANNOUNCE_CONFIRM_MS + 1);
  assert.equal(w.ledger.nextAnnouncement(call.id, 'alex', quiet), null);
  assert.equal(w.ledger.job(t1.id)!.announce_state, 'uncertain');
  assert.equal(ok(w.ledger.confirmAnnouncement(call.id, 'alex', said.id)), false);
});

test('hanging up while an announcement is handed over leaves it uncertain', async () => {
  const w = world();
  const { call, t1 } = await demo(w);
  w.gates.report.release();
  await flush();
  assert.ok(ok(w.ledger.nextAnnouncement(call.id, 'alex', quiet)));
  ok(w.ledger.closeCall(call.id, 'alex', 'hangup'));
  assert.equal(w.ledger.job(t1.id)!.announce_state, 'uncertain');
});

test('a stopped job keeps its written result but is never announced', async () => {
  const w = world();
  const { call, t1 } = await demo(w);
  ok(w.ledger.stop('alex', [t1.id]));
  w.gates.report.release();
  await flush();
  assert.equal(w.ledger.job(t1.id)!.state, 'stopped');
  assert.equal(w.ledger.job(t1.id)!.verdict, 'failure');
  assert.equal(w.ledger.nextAnnouncement(call.id, 'alex', quiet), null);
  assert.ok(isLiveError(w.ledger.stop('sam', [t1.id])), 'another account cannot stop it');
});

test('a job outside the project, of an unknown kind or reading outside the folder is refused before any reservation', () => {
  const w = world();
  const call = ok(w.ledger.openCall('alex', 'device-1', 'simulation'));
  ok(w.ledger.addTurn(call.id, 'alex', { turnId: 'u1', role: 'user', text: 'x' }));
  const base = atlas();
  for (const [job, reason] of [
    [{ ...base.jobs[0]!, agent: 'mila' }, 'agent_not_in_project'],
    [{ ...base.jobs[0]!, kind: 'shell' }, 'unsupported_kind'],
    [{ ...base.jobs[0]!, source: '../../secrets.json' }, 'source_outside_project'],
  ] as const) {
    const refused = w.ledger.propose(call.id, 'alex', { ...base, jobs: [job] }, validate(w));
    assert.ok(isLiveError(refused) && refused.error === 'live_job_refused' && refused.detail?.reason === reason, reason);
  }
  const hidden = w.ledger.propose(call.id, 'alex', { ...base, project: 'secret' }, validate(w));
  assert.ok(isLiveError(hidden) && hidden.error === 'live_project_not_found');
  assert.deepEqual(w.ledger.jobs('alex'), []);
});

test('words Timon went on standby over are erased, but never a turn that backs a request', async () => {
  const w = world();
  const { call } = await demo(w);
  ok(w.ledger.addTurn(call.id, 'alex', { turnId: 'u2', role: 'user', text: 'Did you see the game?' }));
  assert.deepEqual(ok(w.ledger.forgetTurn(call.id, 'alex', 'u2')), { forgotten: true });
  assert.deepEqual(ok(w.ledger.forgetTurn(call.id, 'alex', 'u1')), { forgotten: false });
  assert.deepEqual(w.ledger.messages('alex').map((m) => m.turnId), ['u1']);
  assert.ok(isLiveError(w.ledger.forgetTurn(call.id, 'sam', 'u1')), 'another account cannot erase it');
});

test('erasing the thread removes its messages, calls and jobs', async () => {
  const w = world();
  await demo(w);
  w.ledger.purgeThread('alex');
  assert.deepEqual(w.ledger.messages('alex'), []);
  assert.deepEqual(w.ledger.jobs('alex'), []);
});

test('the inspector reads English and the demonstration fixtures\' field names alike', () => {
  const french = JSON.stringify({ terminee: true, total: 4, reussis: 3, echecs: 1, tests_en_echec: [{ id: 'P', intitule: 'Langue', attendu: 'a', obtenu: 'b' }] }); // french-ok: demo fixture fields
  assert.equal(readTestReport(french).verdict, 'failure');
  assert.equal(readTestReport(PASSING).verdict, 'success');
  assert.equal(readTestReport(JSON.stringify({ finished: false, total: 4, failed: 0 })).verdict, 'blocked');
  assert.equal(readTestReport('not json').verdict, 'blocked');
  assert.equal(readTestReport('[]').verdict, 'blocked');
  assert.deepEqual((reviewDocument('# Clean\nAll good.').summary as { findings: unknown[] }).findings, []);
  // french-ok: the demonstration guide, word for word
  const guide = '## Enregistrer\nAprès avoir choisi la langue, sélectionner « Enregistrer ». Fermer directement la fenêtre annule les changements.\n## FAQ\nNon. Fermer la fenêtre suffit à conserver les changements.';
  assert.equal((reviewDocument(guide).summary as { findings: unknown[] }).findings.length, 1);
});

test('a job without a source reads the most recent file of its kind, never a dependency', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'timon-live-find-'));
  const at = (path: string, body: string, seconds: number) => {
    writeFileSync(path, body);
    utimesSync(path, seconds, seconds);
  };
  mkdirSync(join(dir, 'reports'));
  mkdirSync(join(dir, 'node_modules', 'pkg'), { recursive: true });
  mkdirSync(join(dir, 'notes'));
  at(join(dir, 'reports', 'old-report.json'), PASSING, 1_000);
  at(join(dir, 'reports', 'results.json'), FAILING, 2_000);
  at(join(dir, 'node_modules', 'pkg', 'report.json'), PASSING, 9_000);
  at(join(dir, 'package.json'), '{}', 9_000);
  at(join(dir, 'notes', 'todo.md'), '# Todo', 9_000);
  at(join(dir, 'guide.md'), GUIDE, 1_000);
  assert.equal(await findSource(dir, 'test-report'), join(dir, 'reports', 'results.json'));
  assert.equal(await findSource(dir, 'doc-review'), join(dir, 'guide.md'));
  assert.equal(await findSource(join(dir, 'reports'), 'doc-review'), null);
});

test('a job without a source is inspected from the file found in its project', async () => {
  const w = world();
  const call = ok(w.ledger.openCall('alex', 'device-1', 'simulation'));
  ok(w.ledger.addTurn(call.id, 'alex', { turnId: 'u1', role: 'user', text: 'On Atlas, ask Lea to read the test report.' }));
  const input = atlas();
  const request = ok(w.ledger.propose(call.id, 'alex', { ...input, jobs: [{ ...input.jobs[0]!, source: null }] }, validate(w)));
  w.service.dispatchAll(request.jobs);
  await flush();
  w.gates.report.release();
  await flush();
  assert.equal(w.ledger.job(request.jobs[0]!.id)!.verdict, 'failure');
});
