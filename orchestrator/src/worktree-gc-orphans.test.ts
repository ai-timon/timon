/**
 * GC passes added for #298 / #342: a folder a DONE task let go of is reclaimed
 * (a live task's never is), a worktree with a clean initialized submodule is
 * removed instead of retried forever, a dirty one is kept, and a folder that
 * keeps being refused is backed off. For #864: a folder without its own `.git`
 * is never mistaken for part of a repository around the Timon home, and an
 * orphan waiting for its integration branch is counted in the summary.
 */
import './test-home.js';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { db, dbApi } from './db.js';
import { agentConfig, agentDir } from './paths.js';
import { setSetting } from './settings.js';
import { WORKTREES_ROOT, createWorktree } from './worktree.js';
import { reconcileStaleWorktrees } from './worktree-gc.js';
import { BACKOFF_BASE_MS, GIVE_UP_AFTER, inBackoff, recordFailure, resetBackoff } from './worktree-gc-guards.js';

setSetting('TIMON_WORKTREE_GC_ENABLED', 'true');
const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', ['-c', 'protocol.file.allow=always', ...args], { cwd, encoding: 'utf8' }).trim();
const LONG_AGO = Date.now() - 24 * 3600_000;

function makeRepo(name: string): string {
  const repo = join(process.env.TIMON_HOME!, 'workspace', `${name}-${randomUUID()}`);
  mkdirSync(repo, { recursive: true });
  git(repo, 'init', '-q', '-b', 'main');
  git(repo, 'config', 'user.email', 't@example.com');
  git(repo, 'config', 'user.name', 'T');
  writeFileSync(join(repo, 'a'), '1');
  git(repo, 'add', 'a');
  git(repo, 'commit', '-q', '-m', 'one');
  return repo;
}

function makeAgent(repo: string): string {
  const agent = `gc-orphans-${randomUUID().slice(0, 8)}`;
  mkdirSync(agentDir(agent), { recursive: true });
  writeFileSync(agentConfig(agent), JSON.stringify({ cwd: repo }));
  return agent;
}

/** A task with a worktree whose work is already in `main` (no commit of its own). */
async function task(repo: string, agent: string, status: string): Promise<{ id: string; path: string; branch: string }> {
  const id = randomUUID();
  dbApi.createTask(id, 'feature', agent, { type: 'code' });
  const info = await createWorktree(id, repo, 'main');
  dbApi.setTaskWorktree(id, info.path, info.branch, info.base);
  db.prepare('UPDATE tasks SET status = ?, updated_at = ? WHERE id = ?').run(status, LONG_AGO, id);
  return { id, path: info.path, branch: info.branch };
}

test('a DONE task that recorded no worktree has its folder reclaimed; a live one never', async () => {
  const repo = makeRepo('orphans');
  const agent = makeAgent(repo);
  const done = await task(repo, agent, 'DONE');
  const live = await task(repo, agent, 'IN_PROGRESS');
  // The removal once failed after the column was cleared: the disk still has the folder.
  db.prepare('UPDATE tasks SET worktree_path = NULL WHERE id IN (?, ?)').run(done.id, live.id);
  const old = new Date(LONG_AGO);
  utimesSync(done.path, old, old);
  utimesSync(live.path, old, old);

  await reconcileStaleWorktrees();
  assert.equal(existsSync(done.path), false, 'the DONE task folder is collected');
  assert.equal(existsSync(live.path), true, 'an IN_PROGRESS task folder is never touched');
  assert.ok(!git(repo, 'worktree', 'list').includes(done.id), 'no longer registered in git');
});

test('a worktree with a clean initialized submodule is removed, a dirty one is kept', async () => {
  const sub = makeRepo('sub');
  const repo = makeRepo('super');
  git(repo, 'submodule', 'add', '-q', sub, 'vendor');
  git(repo, 'commit', '-q', '-m', 'add submodule');
  const agent = makeAgent(repo);
  const clean = await task(repo, agent, 'DONE');
  const dirty = await task(repo, agent, 'DONE');
  for (const t of [clean, dirty]) git(t.path, 'submodule', 'update', '--init', '-q');
  writeFileSync(join(dirty.path, 'vendor', 'scratch'), 'unsaved');

  await reconcileStaleWorktrees();
  assert.equal(existsSync(clean.path), false, 'clean submodule: removed');
  assert.equal(existsSync(dirty.path), true, 'untracked file in the submodule: kept');
  assert.equal(dbApi.getTask(dirty.id)?.worktree_path, dirty.path, 'and still recorded');
});

/** One GC pass, with every line it logged. */
async function reconcileLogged(): Promise<string[]> {
  const lines: string[] = [];
  const { log, warn } = console;
  console.log = console.warn = (...args: unknown[]) => { lines.push(args.join(' ')); };
  try { await reconcileStaleWorktrees(); }
  finally { Object.assign(console, { log, warn }); }
  return lines;
}

test('a folder without its own .git is purged as a shell when the Timon home sits in a repository', async () => {
  const home = process.env.TIMON_HOME!;
  // A dotfiles repository: it ignores everything it was not told to track, so it reads as clean.
  git(home, 'init', '-q', '-b', 'main');
  try {
    git(home, 'config', 'user.email', 't@example.com');
    git(home, 'config', 'user.name', 'T');
    writeFileSync(join(home, '.gitignore'), '*\n');
    git(home, 'add', '-f', '.gitignore');
    git(home, 'commit', '-q', '-m', 'dotfiles');
    const refs = git(home, 'for-each-ref');

    const id = randomUUID();
    const shell = join(WORKTREES_ROOT, id);
    mkdirSync(join(shell, '.grepai'), { recursive: true });
    writeFileSync(join(shell, '.grepai', 'index'), 'x');
    const old = new Date(LONG_AGO);
    utimesSync(shell, old, old);

    const lines = await reconcileLogged();
    assert.equal(existsSync(shell), false, 'the shell is purged');
    assert.deepEqual(lines.filter((l) => l.includes(id.slice(0, 8))), [], 'and was never treated as a worktree of the outer repository');
    assert.equal(git(home, 'for-each-ref'), refs, 'the outer repository keeps its refs');
    assert.equal(git(home, 'status', '--porcelain'), '', 'and its tracked files');
  } finally {
    rmSync(join(home, '.git'), { recursive: true, force: true });
    rmSync(join(home, '.gitignore'), { force: true });
  }
});

test('an orphan waiting for its integration branch is counted in the summary', async () => {
  const repo = makeRepo('awaiting');
  const agent = makeAgent(repo);
  git(repo, 'branch', 'feat/awaiting', 'main');
  dbApi.recordIntegration({ repo, branch: 'feat/awaiting', remote: 'origin', target: 'main', mode: 'pr' });
  const id = randomUUID();
  dbApi.createTask(id, 'feature', agent, { type: 'code', baseBranch: 'feat/awaiting', integrationMode: 'pr', baseRef: 'origin/main' });
  const { path } = await createWorktree(id, repo, 'feat/awaiting');
  // DONE without a merge sha, recording neither folder nor branch: only the pass over the disk sees it.
  db.prepare(`UPDATE tasks SET status = 'DONE', worktree_path = NULL, branch_name = NULL, updated_at = ? WHERE id = ?`).run(LONG_AGO, id);
  const old = new Date(LONG_AGO);
  utimesSync(path, old, old);

  const lines = await reconcileLogged();
  assert.equal(existsSync(path), true, 'kept until its chain settles');
  assert.ok(lines.some((l) => l.includes(', 1 kept — integration branch not landed yet')), lines.join('\n'));
});

test('a refused folder backs off, doubling, and is reported as given up once', () => {
  resetBackoff();
  const path = join(process.env.TIMON_HOME!, 'nowhere');
  const t0 = 1_000_000;
  assert.equal(inBackoff(path, t0), false);
  assert.deepEqual(recordFailure(path, t0), { failures: 1, log: 'first' });
  assert.equal(inBackoff(path, t0), false, 'the first refusal is retried at the next pass');
  recordFailure(path, t0);
  assert.equal(inBackoff(path, t0 + BACKOFF_BASE_MS - 1), true);
  assert.equal(inBackoff(path, t0 + BACKOFF_BASE_MS), false);
  let last = { failures: 2, log: null as string | null };
  for (let i = 2; i < GIVE_UP_AFTER; i++) last = recordFailure(path, t0);
  assert.equal(last.log, 'give-up');
  assert.equal(recordFailure(path, t0).log, null);
});
