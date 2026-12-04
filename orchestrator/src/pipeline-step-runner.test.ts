/**
 * Who runs a step (`pipeline-step-runner.ts`): the agent a step names wins
 * over its post, at dispatch and when the daemon creates the step's task; a
 * pipeline is available in a project only when every step an agent runs
 * resolves to an agent there; and a step whose named agent was removed or
 * moved since is BLOCKED before its spawn, never run on the post instead.
 */
import './test-home.js';
import '../tests/helpers/paid-license.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.TIMON_RESOURCE_GUARD_ENABLED = '0';
await import('../tests/helpers/claude-provider.js');
const { upsertAgent } = await import('./agent.js');
const { dbApi } = await import('./db.js');
const { agentDir } = await import('./paths.js');
const { blockIfBaseUnavailable, blockIfGitMissing, blockIfStepAgentUnavailable, previewTaskRouting, resolveRoleSpec, resolveWorktree } = await import('./dispatcher.js');
const { taskRepo } = await import('./code-gate.js');
const { forceRemoveTestWorktree } = await import('./worktree-fixture.js');
const { createKanbanPipeline } = await import('./kanban-pipelines.js');
const { definitionFor } = await import('./pipeline-modes.js');
const { setRole } = await import('./projects.js');
const { describePipelineUnavailable, pipelineProjectFor, pipelineUnavailable, stepAgentOf } = await import('./pipeline-step-runner.js');
const { userPipelineStepOf } = await import('./user-pipeline-step.js');
const { spawnRepairIteration, spawnReviewRound } = await import('./verification-loop.js');

function agent(name: string, config: Record<string, unknown>): void {
  upsertAgent({ name, system_prompt: 'witness', config: { cwd: process.cwd(), skills: [], mcp_servers: [], memory_scope: 'NONE', ...config } });
}
agent('run.coder', { project: 'runacme', role: 'coder' });
agent('run.reviewer', { project: 'runacme', role: 'reviewer' });
agent('run.tester', { project: 'runacme', backend: 'claude', model: 'haiku' });
agent('run.builder', { project: 'runacme' });
agent('run.outsider', { project: 'runother' });
dbApi.upsertProject('runacme', { cwd: process.cwd() });
dbApi.upsertProject('runother', { cwd: process.cwd() });

const REVIEW = {
  id: 'review', kind: 'review', role: 'review',
  output: { verdict: { type: 'enum', values: ['pass', 'changes_requested'] } },
  proof: [{ id: 'review_verdict', field: 'verdict', equals: 'pass' }],
  on: { fail: 'code' },
};
function pipeline(id: string, agents: { code?: string; review?: string }) {
  return createKanbanPipeline({
    id, name: id,
    steps: [
      { id: 'code', kind: 'code', role: 'code', on: { pass: 'review' }, ...(agents.code ? { agent: agents.code } : {}) },
      { ...REVIEW, terminal: true, ...(agents.review ? { agent: agents.review } : {}) },
    ],
  }, null, { checkModels: () => [] }).definition;
}
const named = pipeline('run-named', { review: 'run.tester' });
const namedCode = pipeline('run-named-code', { code: 'run.builder', review: 'run.tester' });
const plain = pipeline('run-plain', {});

/** A root code task of `pipeline`, started so its chain froze the copy. */
function root(agentName: string, pipelineId: string, project: string | null = 'runacme') {
  const id = randomUUID();
  dbApi.createTask(id, 'part', agentName, { type: 'code', pipeline: pipelineId, project });
  const missionId = randomUUID();
  dbApi.createMission(missionId, agentName, 'part');
  dbApi.assignTaskMission(id, missionId);
  return dbApi.getTask(id)!;
}

test('the step agent is read from the step the daemon chains, never from a built-in', () => {
  assert.equal(stepAgentOf(named, 'review'), 'run.tester');
  assert.equal(stepAgentOf(named, 'code'), null, 'the code step runs on its post');
  assert.equal(stepAgentOf(definitionFor('full'), 'review'), null);
});

test('availability: a post with an agent, a named agent of the project', () => {
  assert.equal(pipelineUnavailable(plain, 'runacme'), null);
  assert.equal(pipelineUnavailable(named, 'runacme'), null);
  for (const def of [definitionFor('full'), definitionFor('code-self'), definitionFor('code-group')]) {
    assert.equal(pipelineUnavailable(def, 'runacme'), null, `${def.id}: a built-in is never refused`);
  }
});

test('availability: a named agent of another project, or of none', () => {
  const elsewhere = pipelineUnavailable(named, 'runother');
  assert.deepEqual(elsewhere, { step: 'review', kind: 'review', reason: 'agent_elsewhere', agent: 'run.tester' });
  assert.equal(describePipelineUnavailable(elsewhere!), 'not available in this project: run.tester, who runs the review step, is not in this project');
  assert.equal(pipelineUnavailable(named, null)?.reason, 'agent_elsewhere', 'no project: a named agent has none to run in');
  // A code step's named agent decides the project when the caller names none.
  assert.equal(pipelineProjectFor(namedCode, null), 'runacme');
  assert.equal(pipelineUnavailable(namedCode, pipelineProjectFor(namedCode, null)), null);
});

test('availability: a post with no agent in a project with no folder to seed one', () => {
  dbApi.upsertProject('runbare', { cwd: null });
  const missing = pipelineUnavailable(plain, 'runbare');
  assert.deepEqual(missing, { step: 'code', kind: 'code', reason: 'no_agent' });
  assert.equal(describePipelineUnavailable(missing!), 'not available in this project: no agent for the code step');
  // Without a project, a post keeps today's resolution: the task's own agent.
  assert.equal(pipelineUnavailable(plain, null), null);
});

test('dispatch routes a step to its named agent, over a pin of the post', () => {
  setRole('runacme', 'code', { agent: 'run.coder' });
  const task = root('run.coder', namedCode.id);
  const routing = previewTaskRouting(task);
  assert.equal(routing.agent, 'run.builder');
  assert.equal(routing.source, 'named');
  // A step on its post keeps the post's agent.
  assert.equal(previewTaskRouting(root('run.coder', plain.id)).agent, 'run.coder');
  setRole('runacme', 'code', null);
});

test('the named agent\'s own model is the default; the post\'s settings belong to the post\'s agent', () => {
  setRole('runacme', 'code', { agent: 'run.coder', backend: 'claude', model: 'opus' });
  const task = root('run.builder', namedCode.id);
  assert.equal(resolveRoleSpec(task).model, null, 'the post\'s opus is not applied to the named agent');
  assert.equal(resolveRoleSpec(root('run.coder', plain.id)).model, 'opus', 'a step on its post still reads it');
  setRole('runacme', 'code', null);
});

test('the daemon creates a review round and a repair iteration on the steps\' named agents', () => {
  const started = root('run.builder', namedCode.id);
  dbApi.updateTaskStatus(started.id, 'DONE');
  const start = dbApi.getTask(started.id)!;
  const chain = dbApi.chainDefinitionOf(start);
  assert.equal(chain.source, 'frozen');
  const reviewId = spawnReviewRound(start, start, chain, 2, { heading: '## Sent back', body: 'again' });
  assert.ok(reviewId);
  const review = dbApi.getTask(reviewId)!;
  assert.equal(review.agent_name, 'run.tester');
  const codeId = spawnRepairIteration(review, start, chain, { heading: '## Feedback', body: 'fix it' });
  assert.equal(dbApi.getTask(codeId)!.agent_name, 'run.builder');
});

test('dispatch blocks a step whose named agent moved to another project, then one that is gone', () => {
  const started = root('run.builder', named.id);
  dbApi.updateTaskStatus(started.id, 'DONE');
  const task = dbApi.getTask(started.id)!;
  const chain = dbApi.chainDefinitionOf(task);
  const reviewId = spawnReviewRound(task, task, chain, 2, { heading: '## Sent back', body: 'again' })!;
  const review = dbApi.getTask(reviewId)!;
  assert.equal(blockIfStepAgentUnavailable(review, userPipelineStepOf(review)), false, 'in its project: it runs');

  agent('run.tester', { project: 'runother' });
  assert.equal(blockIfStepAgentUnavailable(review, userPipelineStepOf(review)), true);
  const blocked = dbApi.getTask(reviewId)!;
  assert.equal(blocked.status, 'BLOCKED');
  assert.match(blocked.blocked_reason ?? '', /run\.tester that runs the review step is no longer in this task's project/);
  assert.match(blocked.blocked_reason_code ?? '', /kanban_pipeline_step_agent_unavailable/);

  rmSync(agentDir('run.tester'), { recursive: true, force: true });
  dbApi.updateTaskStatus(reviewId, 'PENDING');
  assert.equal(blockIfStepAgentUnavailable(dbApi.getTask(reviewId)!, userPipelineStepOf(review)), true);
  assert.match(dbApi.getTask(reviewId)!.blocked_reason ?? '', /run\.tester that runs the review step no longer exists/);
});

test('a code step on its named agent gets its worktree from that agent\'s repository, not the launcher\'s', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'timon-step-runner-repo-'));
  const repo = (name: string): string => {
    const path = join(dir, name);
    execFileSync('git', ['init', '-q', '-b', 'main', path]);
    const git = (...args: string[]) => execFileSync('git', ['-C', path, ...args], { stdio: 'pipe' });
    git('config', 'user.name', 'Test');
    git('config', 'user.email', 'test@example.invalid');
    writeFileSync(join(path, 'README.md'), name);
    git('add', '.');
    git('commit', '-q', '-m', 'init');
    return realpathSync(path);
  };
  const launcherRepo = repo('launcher');
  const runnerRepo = repo('runner');
  agent('run.launcher', { project: 'runacme', cwd: launcherRepo });
  agent('run.repo-builder', { project: 'runacme', cwd: runnerRepo });
  const def = pipeline('run-named-repo', { code: 'run.repo-builder' });
  const id = randomUUID();
  dbApi.createTask(id, 'part', 'run.launcher', { type: 'code', pipeline: def.id, project: 'runacme' });
  const task = dbApi.getTask(id)!;
  let wt: Awaited<ReturnType<typeof resolveWorktree>> = null;
  try {
    assert.equal(previewTaskRouting(task).agent, 'run.repo-builder');
    assert.equal(blockIfGitMissing(task), false);
    assert.equal(await blockIfBaseUnavailable(task), false);
    wt = await resolveWorktree(task);
    assert.ok(wt, 'a worktree is prepared');
    assert.equal(wt.sourceRepo, runnerRepo, 'cut from the runner\'s repository');
    const common = execFileSync('git', ['-C', wt.path, 'rev-parse', '--git-common-dir'], { encoding: 'utf8' }).trim();
    assert.equal(realpathSync(common), realpathSync(join(runnerRepo, '.git')));
    // Started: the chain froze its copy, and a re-spawn reuses the same repository.
    dbApi.assignTaskMission(id, (() => { const m = randomUUID(); dbApi.createMission(m, 'run.repo-builder', 'part'); return m; })());
    const again = await resolveWorktree(dbApi.getTask(id)!);
    assert.equal(again?.sourceRepo, runnerRepo);
    // The close checks read the same repository once the worktree is gone.
    assert.equal(taskRepo({ ...dbApi.getTask(id)!, worktree_path: null }), runnerRepo);
  } finally {
    if (wt) await forceRemoveTestWorktree(wt);
    rmSync(dir, { recursive: true, force: true });
  }
});
