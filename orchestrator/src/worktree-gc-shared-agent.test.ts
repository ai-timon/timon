/**
 * A role agent shared between projects has no folder of its own (`cwd: null`):
 * its tasks' worktrees and branches live in the project's repository. The GC
 * must find them there, under the same guards as any other task, and leave
 * everything alone when no folder is known (issue #700).
 *
 * `npm test -- src/worktree-gc-shared-agent.test.ts`
 */
import './test-home.js';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { db, dbApi } from './db.js';
import { agentConfig, agentDir } from './paths.js';
import { createWorktree, releaseWorktreeFolder } from './worktree.js';
import { reconcileStaleWorktrees } from './worktree-gc.js';

const git = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();

function mkRepo(): string {
  const path = join(process.env.TIMON_HOME!, `repo-${randomUUID()}`);
  mkdirSync(path, { recursive: true });
  git(path, 'init', '-q', '-b', 'main');
  git(path, 'config', 'user.email', 't@example.com');
  git(path, 'config', 'user.name', 'T');
  writeFileSync(join(path, 'a'), '1');
  git(path, 'add', 'a');
  git(path, 'commit', '-q', '-m', 'one');
  return path;
}

function mkAgent(cwd: string | null): string {
  const name = `gc-shared-${randomUUID().slice(0, 8)}`;
  mkdirSync(agentDir(name), { recursive: true });
  writeFileSync(agentConfig(name), JSON.stringify({ role: 'coder', cwd, project: null }));
  return name;
}

/** A project rooted in `cwd`, or registered without a folder. */
function mkProject(cwd: string | null): string {
  const slug = `gc-project-${randomUUID().slice(0, 8)}`;
  dbApi.upsertProject(slug, cwd ? { cwd } : {});
  assert.equal(dbApi.getProjectRow(slug)?.cwd ?? null, cwd);
  return slug;
}

const repo = mkRepo();
const project = mkProject(repo);
const shared = mkAgent(null);

const LONG_AGO = Date.now() - 24 * 3600_000;

const branchExists = (branch: string): boolean => {
  try { git(repo, 'rev-parse', '--verify', `refs/heads/${branch}`); return true; } catch { return false; }
};

type Made = { id: string; path: string; branch: string; commit: string };

/** A DONE task whose worktree in `repo` holds one commit, merged into `main` or not. */
async function doneTask(opts: { agent?: string; project?: string | null; merged?: boolean; detached?: boolean } = {}): Promise<Made> {
  const id = randomUUID();
  dbApi.createTask(id, 'feature', opts.agent ?? shared, { type: 'code', project: opts.project === undefined ? project : opts.project });
  const info = await createWorktree(id, repo, 'main');
  dbApi.setTaskWorktree(id, info.path, info.branch, info.base);
  writeFileSync(join(info.path, `f-${id}`), '2');
  git(info.path, 'add', '.');
  git(info.path, 'commit', '-q', '-m', 'work');
  const commit = git(repo, 'rev-parse', info.branch);
  if (opts.merged !== false) git(repo, 'merge', '-q', '--no-ff', '-m', 'merge', info.branch);
  if (opts.detached) {
    await releaseWorktreeFolder(info.path);
    dbApi.detachTaskWorktree(id);
  }
  db.prepare(`UPDATE tasks SET status = 'DONE', merged_commit_sha = ?, updated_at = ? WHERE id = ?`)
    .run(opts.merged !== false ? git(repo, 'rev-parse', 'HEAD') : null, LONG_AGO, id);
  return { id, path: info.path, branch: info.branch, commit };
}

function assertReleased(t: Made): void {
  assert.equal(existsSync(t.path), false, 'worktree removed');
  assert.equal(branchExists(t.branch), false, 'task branch deleted');
  assert.equal(dbApi.getTask(t.id)?.worktree_path, null);
  assert.equal(dbApi.getTask(t.id)?.branch_name, null, 'no longer a candidate at the next pass');
}

function assertKept(t: Made, detached = false): void {
  assert.equal(existsSync(t.path), !detached);
  assert.equal(git(repo, 'rev-parse', t.branch), t.commit, 'the branch still holds the commit');
  assert.equal(dbApi.getTask(t.id)?.worktree_path, detached ? null : t.path);
  assert.equal(dbApi.getTask(t.id)?.branch_name, t.branch);
}

test("a merged task of a shared agent: its worktree and branch are removed from the project's repository", async () => {
  const t = await doneTask();
  await reconcileStaleWorktrees();
  assertReleased(t);
});

test("a merged detached branch of a shared agent is deleted from the project's repository", async () => {
  const t = await doneTask({ detached: true });
  assert.ok(branchExists(t.branch));
  await reconcileStaleWorktrees();
  assertReleased(t);
});

test("an agent whose own folder is gone: the project's repository is used", async () => {
  const t = await doneTask({ agent: mkAgent(join(process.env.TIMON_HOME!, 'gone')) });
  await reconcileStaleWorktrees();
  assertReleased(t);
});

test("the agent's own folder wins over the project's", async () => {
  const t = await doneTask({ agent: mkAgent(repo), project: mkProject(mkRepo()) });
  await reconcileStaleWorktrees();
  assertReleased(t);
});

test('neither the agent nor the project has an existing folder: nothing is touched', async () => {
  const gone = mkProject(join(process.env.TIMON_HOME!, 'gone-project'));
  for (const slug of [null, mkProject(null), gone]) {
    const attached = await doneTask({ project: slug });
    const detached = await doneTask({ project: slug, detached: true });
    await reconcileStaleWorktrees();
    assertKept(attached);
    assertKept(detached, true);
  }
});

test('unmerged work of a shared agent is kept, attached or detached', async () => {
  const attached = await doneTask({ merged: false });
  const detached = await doneTask({ merged: false, detached: true });
  await reconcileStaleWorktrees();
  assertKept(attached);
  assertKept(detached, true);
});

test('a task of a shared agent that is not DONE is never touched, even merged', async () => {
  const attached = await doneTask();
  const detached = await doneTask({ detached: true });
  for (const status of ['IN_PROGRESS', 'PENDING', 'BLOCKED']) {
    for (const t of [attached, detached]) db.prepare('UPDATE tasks SET status = ? WHERE id = ?').run(status, t.id);
    await reconcileStaleWorktrees();
    assertKept(attached);
    assertKept(detached, true);
  }
});

test('an unreadable agent config: no repository is guessed, and the pass goes on', async () => {
  const broken = mkAgent(null);
  const kept = await doneTask({ agent: broken });
  const next = await doneTask();
  writeFileSync(agentConfig(broken), '{ not json');
  await reconcileStaleWorktrees();
  assertKept(kept);
  assertReleased(next);
});
