/**
 * A backfill (POST /api/memory/backfill) that starts while another one is still
 * waiting on the model must not run a second pass over the same rules: it joins
 * the running one. The guard is its own flight, separate from the synthesis.
 * Within one pass, decisions that overlap (mutual merges, repeated ids) must not
 * lose a rule either.
 */
import './test-home.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

process.env.TIMON_MEMORY_CORE_CAP = '1';

const { dbApi } = await import('./db.js');
const { applyBackfillDecisions, runBackfill } = await import('./memory-backfill.js');
const { createSingleFlight } = await import('./single-flight.js');
const { runExclusivePass } = await import('./memory-synthesize.js');

function deferred(): { promise: Promise<void>; resolve: () => void; reject: (e: Error) => void } {
  let resolve!: () => void;
  let reject!: (e: Error) => void;
  const promise = new Promise<void>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

test('an overlapping caller joins the running run and shares its result', async () => {
  const exclusive = createSingleFlight<number>();
  const gate = deferred();
  let runs = 0;
  const run = async () => { runs++; await gate.promise; return runs; };

  const first = exclusive(run);
  const second = exclusive(run);
  assert.equal(runs, 1, 'the overlapping caller must not start a second run');

  gate.resolve();
  assert.deepEqual(await Promise.all([first, second]), [1, 1]);
});

test('a failed run releases the guard and the joined caller sees the failure', async () => {
  const exclusive = createSingleFlight<void>();
  const gate = deferred();
  const failing = exclusive(async () => { await gate.promise; });
  const joined = exclusive(async () => { throw new Error('must not run'); });
  gate.reject(new Error('model down'));
  await assert.rejects(failing, /model down/);
  await assert.rejects(joined, /model down/);

  let ran = false;
  await exclusive(async () => { ran = true; });
  assert.ok(ran, 'a failure must not leave the guard held');
});

test('two concurrent runBackfill calls share one run (same runId)', async () => {
  const [a, b] = await Promise.all([
    runBackfill({ onlyGlobal: true, dryRun: true }),
    runBackfill({ onlyGlobal: true, dryRun: true }),
  ]);
  assert.equal(a.runId, b.runId, 'the second call must join the first backfill');

  const next = await runBackfill({ onlyGlobal: true, dryRun: true });
  assert.notEqual(next.runId, a.runId, 'a later backfill runs on its own once the first finished');
});

test('a backfill does not join a synthesis pass', async () => {
  const gate = deferred();
  const synthesis = runExclusivePass(async () => { await gate.promise; });
  const result = await runBackfill({ onlyGlobal: true, dryRun: true });
  assert.ok(result.runId, 'the backfill ran while a synthesis pass was in flight');
  gate.resolve();
  await synthesis;
});

type Decision = Parameters<typeof applyBackfillDecisions>[0][number];

/** Applies decisions to fresh rules of a new project, one per tier given. */
function applyTo(tiers: Array<'core' | 'normal'>, decide: (ids: number[], project: string) => Decision[]) {
  const project = `overlap-${randomUUID().slice(0, 8)}`;
  const ids = tiers.map((tier, i) => dbApi.insertRule({ scope: 'project', project, kind: 'rule', text: `rule ${i}`, tier }));
  const rules = ids.map((id) => dbApi.getRule(id)!);
  const other = `${project}-other`;
  const stats = applyBackfillDecisions(decide(ids, other), rules, 'project', project, new Set([project, other]), randomUUID());
  return { stats, rules: ids.map((id) => dbApi.getRule(id)!) };
}

test('two rules merged into each other leave the second one active', () => {
  const { stats, rules } = applyTo(['normal', 'normal'], ([a, b]) => [
    { id: a!, action: 'merge', intoId: b! },
    { id: b!, action: 'merge', intoId: a! },
  ]);
  assert.deepEqual(rules.map((r) => r.status), ['archived', 'active']);
  assert.deepEqual(rules.map((r) => r.support), [1, 2]);
  assert.deepEqual(stats, { updated: 0, merged: 1, archived: 0, kept: 1 });
});

test('a rule is not merged into one archived earlier in the same pass', () => {
  const { stats, rules } = applyTo(['normal', 'normal'], ([a, b]) => [
    { id: a!, action: 'archive' },
    { id: b!, action: 'merge', intoId: a! },
  ]);
  assert.deepEqual(rules.map((r) => r.status), ['archived', 'active']);
  assert.deepEqual(stats, { updated: 0, merged: 0, archived: 1, kept: 1 });
});

test('a repeated id is applied once and an unknown id is ignored', () => {
  const { stats, rules } = applyTo(['normal', 'normal'], ([a, b]) => [
    { id: -1, action: 'archive' },
    { id: a!, action: 'merge', intoId: b! },
    { id: a!, action: 'merge', intoId: b! },
    { id: a!, action: 'archive' },
  ]);
  assert.deepEqual(rules.map((r) => r.status), ['archived', 'active']);
  assert.equal(rules[1]!.support, 2, 'the support is carried over once');
  assert.deepEqual(stats, { updated: 0, merged: 1, archived: 0, kept: 0 });
});

test('a core rule that leaves the core tier of the scope frees its slot in the same pass', () => {
  const freeing: Record<string, (id: number, target: number, other: string) => Decision> = {
    archive: (id) => ({ id, action: 'archive' }),
    merge: (id, intoId) => ({ id, action: 'merge', intoId }),
    demotion: (id) => ({ id, action: 'update', tier: 'normal' }),
    'move to another project': (id, _target, project) => ({ id, action: 'update', scope: 'project', project }),
    'move to the global scope': (id) => ({ id, action: 'update', scope: 'global' }),
  };
  for (const [name, decision] of Object.entries(freeing)) {
    const { rules } = applyTo(['core', 'normal', 'normal'], ([core, next, last], other) => [
      decision(core!, next!, other),
      { id: next!, action: 'update', tier: 'core' },
      { id: last!, action: 'update', tier: 'core' },
    ]);
    assert.equal(rules[1]!.tier, 'core', `${name}: the slot is free`);
    assert.equal(rules[2]!.tier, 'normal', `${name}: only one slot is free`);
  }
});

test('a core rule that stays in the core tier of the scope keeps its slot', () => {
  const { rules } = applyTo(['core', 'normal'], ([core, next]) => [
    { id: core!, action: 'update', scope: 'project', project: dbApi.getRule(core!)!.project },
    { id: next!, action: 'update', tier: 'core' },
  ]);
  assert.deepEqual(rules.map((r) => r.tier), ['core', 'normal']);
});
