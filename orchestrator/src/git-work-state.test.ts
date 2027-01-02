/** `gitWorkState`: equal values for the same contents, whatever git itself leaves out of a diff. */
import './test-home.js';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { gitWorkState } from './git-work-state.js';

const git = (cwd: string, ...args: string[]): void => {
  execFileSync('git', ['-C', cwd, '-c', 'user.name=Test', '-c', 'user.email=test@example.test', '-c', 'commit.gpgsign=false', ...args], { stdio: 'ignore' });
};

test('every change gives another value, and coming back gives the first one', async (t) => {
  const repo = mkdtempSync(join(tmpdir(), 'timon-work-state-'));
  t.after(() => rmSync(repo, { recursive: true, force: true }));
  git(repo, 'init');
  const states = [await gitWorkState(repo)];
  const write = (name: string, text: string): void => writeFileSync(join(repo, name), text);
  const step = async (label: string): Promise<void> => {
    const state = await gitWorkState(repo);
    assert.ok(state, label);
    assert.ok(!states.includes(state), label);
    states.push(state);
  };
  write('a.txt', 'one');
  git(repo, 'add', '.');
  git(repo, 'commit', '-m', 'first');
  await step('a commit');
  const clean = states.at(-1);
  write('a.txt', 'two');
  await step('a changed file');
  write('a.txt', 'three');
  await step('the same file, changed again');
  write('a.txt', 'one');
  assert.equal(await gitWorkState(repo), clean);
  write('new file.txt', 'x');
  await step('a new file');
  write('new file.txt', 'y');
  await step('the new file, changed: git status reads the same');
  mkdirSync(join(repo, 'sub'));
  assert.equal(await gitWorkState(join(repo, 'sub')), states.at(-1), 'the same from a subfolder');
  git(repo, 'add', '.');
  git(repo, 'mv', 'a.txt', 'b.txt');
  await step('a renamed file');
});

test('nothing is known outside a repository', async (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'timon-no-repo-'));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  for (const cwd of [folder, join(folder, 'gone'), '', null, undefined]) assert.equal(await gitWorkState(cwd), null);
});
