/**
 * What the curator model answers is not trusted: a target it made up, a
 * nonsense fact count. And replacing a core rule at the cap keeps the slot.
 */
import './test-home.js';
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';

process.env.TIMON_MEMORY_CORE_CAP = '2';

const { dbApi } = await import('./db.js');
const { applyCuration, parseDecisions } = await import('./memory-synthesize.js');

type Decisions = Parameters<typeof applyCuration>[0];

function addRule(text: string, tier: 'core' | 'normal'): number {
  return dbApi.insertRule({ scope: 'global', kind: 'pitfall', text, tier });
}

function activeRules() {
  return dbApi.listRules({ scope: 'global', project: null }).filter((r) => r.status === 'active');
}

function curate(decisions: Decisions) {
  return applyCuration(decisions, 'global', null, null, activeRules(), 'run');
}

function ruleByText(text: string) {
  const rule = dbApi.listRules({ scope: 'global', project: null }).find((r) => r.text === text);
  assert.ok(rule, `no rule "${text}"`);
  return rule;
}

beforeEach(() => {
  for (const rule of dbApi.listRules()) dbApi.deleteRule(rule.id);
});

test('superseding a rule that does not exist adds a new rule linked to nothing', () => {
  const stats = curate([{ action: 'supersede', targetId: 999_999, text: 'orphan' }]);
  assert.equal(ruleByText('orphan').supersedes, null);
  assert.deepEqual(stats, { added: 1, merged: 0, superseded: 0, rejected: 0 });
});

test('superseding a rule outside the reviewed corpus neither links nor replaces it', () => {
  const foreign = dbApi.insertRule({ scope: 'project', project: 'other', kind: 'pitfall', text: 'foreign' });
  curate([{ action: 'supersede', targetId: foreign, text: 'stranger' }]);
  assert.equal(ruleByText('stranger').supersedes, null);
  assert.equal(dbApi.getRule(foreign)?.status, 'active');
});

test('a core rule replaced at the cap stays core, and the cap still holds', () => {
  const old = addRule('old core', 'core');
  addRule('other core', 'core');
  curate([
    { action: 'supersede', targetId: old, text: 'new core', tier: 'core' },
    { action: 'new', text: 'one too many', tier: 'core' },
  ]);
  assert.equal(ruleByText('new core').tier, 'core');
  assert.equal(ruleByText('new core').supersedes, old);
  assert.equal(dbApi.getRule(old)?.status, 'superseded');
  assert.equal(ruleByText('one too many').tier, 'normal');
});

test('a core rule replaced by a normal one leaves its slot to the next core rule', () => {
  const old = addRule('old core', 'core');
  addRule('other core', 'core');
  curate([
    { action: 'supersede', targetId: old, text: 'demoted', tier: 'normal' },
    { action: 'new', text: 'takes the slot', tier: 'core' },
    { action: 'new', text: 'one too many', tier: 'core' },
  ]);
  assert.equal(ruleByText('demoted').tier, 'normal');
  assert.equal(ruleByText('takes the slot').tier, 'core');
  assert.equal(ruleByText('one too many').tier, 'normal');
});

test('replacing a normal rule at the cap frees no core slot', () => {
  const old = addRule('old normal', 'normal');
  addRule('core a', 'core');
  addRule('core b', 'core');
  curate([{ action: 'supersede', targetId: old, text: 'would be core', tier: 'core' }]);
  assert.equal(ruleByText('would be core').tier, 'normal');
});

test('two replacements of the same core rule free its slot once', () => {
  const old = addRule('old core', 'core');
  addRule('other core', 'core');
  curate([
    { action: 'supersede', targetId: old, text: 'first', tier: 'core' },
    { action: 'supersede', targetId: old, text: 'second', tier: 'core' },
  ]);
  assert.equal(ruleByText('first').tier, 'core');
  assert.equal(ruleByText('second').tier, 'normal');
});

test('cluster_size is kept only as a whole number of at least one', () => {
  // JSON has no NaN or Infinity literal: 1e999 is how Infinity gets through
  // JSON.parse, and a model that means NaN writes null or a string.
  const cases: Array<[string, number | undefined]> = [
    ['0', undefined], ['-5', undefined], ['0.9', undefined], ['1e999', undefined], ['-1e999', undefined],
    ['null', undefined], ['"NaN"', undefined], ['1', 1], ['2.7', 2], ['4', 4],
  ];
  for (const [raw, expected] of cases) {
    const [decision] = parseDecisions(`[{"action":"new","text":"rule","cluster_size":${raw}}]`);
    assert.ok(decision, `the decision itself is kept (cluster_size ${raw})`);
    assert.equal(decision.clusterSize, expected, `cluster_size ${raw}`);
  }
});

test('a NaN cluster_size that reaches the parsed value is ignored', (t) => {
  t.mock.method(JSON, 'parse', () => [{ action: 'new', text: 'rule', cluster_size: Number.NaN }]);
  const [decision] = parseDecisions('[]');
  assert.ok(decision);
  assert.equal(decision.clusterSize, undefined);
});

test('a merge with a nonsense cluster_size still counts for one', () => {
  const id = addRule('kept', 'normal');
  curate(parseDecisions(`[{"action":"merge","target_id":${id},"cluster_size":-5}]`));
  assert.equal(dbApi.getRule(id)?.support, 2);
});
