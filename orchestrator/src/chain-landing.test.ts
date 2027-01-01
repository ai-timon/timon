/**
 * A role agent shared between projects has no folder of its own (`cwd: null`):
 * the integration its chain merges into is recorded under its project's
 * repository. Two repositories can hold an integration branch of the same name,
 * and a row may carry no project: the branch name alone then cannot tell them
 * apart, and the chain stayed "integrated" for ever (issue #791).
 *
 * `npm test -- src/chain-landing.test.ts`
 */
import './test-home.js';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { loadConfig } from './agent-config.js';
import { chainLanding, integrationOfTask, type LandingTask } from './chain-landing.js';
import { dbApi, type IntegrationRow } from './db.js';
import { agentConfig, agentDir } from './paths.js';

function mkAgent(config: string): string {
  const name = `landing-${randomUUID().slice(0, 8)}`;
  mkdirSync(agentDir(name), { recursive: true });
  writeFileSync(agentConfig(name), config);
  return name;
}

// Only compared as keys of the integration rows: nothing is read there.
const mkRepo = (): string => join(process.env.TIMON_HOME!, `repo-${randomUUID()}`);

/** A project rooted in `cwd`, or registered without a folder. */
function mkProject(cwd: string | null): string {
  const slug = `landing-${randomUUID().slice(0, 8)}`;
  dbApi.upsertProject(slug, cwd ? { cwd } : {});
  assert.equal(dbApi.getProjectRow(slug)?.cwd ?? null, cwd);
  return slug;
}

const mkBranch = (): string => `feat/${randomUUID().slice(0, 8)}`;

/** `project` is null on a row recorded for a task that named none. */
function record(repo: string, branch: string, project: string | null = null): IntegrationRow {
  return dbApi.recordIntegration({ repo, branch, remote: 'origin', target: 'main', mode: 'pr', project });
}

const taskOn = (agent: string, project: string | null, branch: string): LandingTask =>
  ({ agent_name: agent, project, base_branch: branch, integration_mode: 'pr' });

const shared = mkAgent(JSON.stringify({ role: 'coder', cwd: null, project: null }));

test("a shared agent: each project's task finds the integration of its own repository", () => {
  const [repoA, repoB] = [mkRepo(), mkRepo()];
  const [projectA, projectB] = [mkProject(repoA), mkProject(repoB)];
  const branch = mkBranch();
  const [rowA, rowB] = [record(repoA, branch), record(repoB, branch)];
  assert.equal(integrationOfTask(taskOn(shared, projectA, branch))?.id, rowA.id);
  assert.equal(integrationOfTask(taskOn(shared, projectB, branch))?.id, rowB.id);

  // The landing follows: only the chain whose own branch was merged has landed.
  assert.ok(dbApi.markIntegrationMerged(rowB.id, null));
  assert.equal(chainLanding(taskOn(shared, projectA, branch)), 'integrated');
  assert.equal(chainLanding(taskOn(shared, projectB, branch)), 'landed');
});

test("a missing or unreadable agent config: the project's repository is used", () => {
  const repo = mkRepo();
  const project = mkProject(repo);
  const branch = mkBranch();
  const row = record(repo, branch);
  record(mkRepo(), branch);

  const broken = mkAgent('{ not json');
  assert.throws(() => loadConfig(broken), SyntaxError);
  for (const agent of [broken, `never-created-${randomUUID().slice(0, 8)}`]) {
    assert.equal(integrationOfTask(taskOn(agent, project, branch))?.id, row.id);
  }
});

test("a given repository, then the agent's own folder, win over the project's", () => {
  const [given, own, projects] = [mkRepo(), mkRepo(), mkRepo()];
  const project = mkProject(projects);
  const branch = mkBranch();
  const [rowGiven, rowOwn] = [record(given, branch), record(own, branch)];
  record(projects, branch, project);
  const task = taskOn(mkAgent(JSON.stringify({ role: 'coder', cwd: own })), project, branch);
  assert.equal(integrationOfTask(task)?.id, rowOwn.id);
  assert.equal(integrationOfTask(task, given)?.id, rowGiven.id);
});

test('no folder to read: a branch name held by two repositories is never guessed, a single one is found', () => {
  const folderless = mkProject(null);
  const [ambiguous, single] = [mkBranch(), mkBranch()];
  const rows = [record(mkRepo(), ambiguous), record(mkRepo(), ambiguous)];
  for (const row of rows) assert.ok(dbApi.markIntegrationMerged(row.id, null));
  const only = record(mkRepo(), single);
  for (const project of [folderless, 'never-registered', null]) {
    assert.equal(integrationOfTask(taskOn(shared, project, ambiguous)), undefined);
    assert.equal(chainLanding(taskOn(shared, project, ambiguous)), 'integrated', 'an unknown landing is not a landing');
    assert.equal(integrationOfTask(taskOn(shared, project, single))?.id, only.id);
  }
});
