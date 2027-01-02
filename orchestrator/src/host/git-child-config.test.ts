/**
 * The daemon's git reads a configuration, makes it neutral, then starts. A git
 * that one starts in ANOTHER worktree reads another configuration, which nobody
 * made neutral. Every case first proves that a plain git runs the planted
 * command. Real repositories, isolated home.
 */
import { strict as assert } from 'node:assert';
import { spawnSync } from 'node:child_process';
import { appendFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const ROOT = realpathSync.native(mkdtempSync(join(tmpdir(), 'timon-git-child-')));
process.env.TIMON_HOME = join(ROOT, 'home');
mkdirSync(process.env.TIMON_HOME);
const GLOBAL = join(ROOT, 'global.gitconfig');
Object.assign(process.env, { GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: GLOBAL, LANGUAGE: 'C', LC_ALL: 'C' });
const USER = '[user]\n\tname = T\n\temail = t@example.com\n[init]\n\tdefaultBranch = main\n';
writeFileSync(GLOBAL, USER);

const { TimonConfigSchema } = await import('../config/schema.js');
const { createGenericHost } = await import('./generic.js');
const { addWorktree, createWorktree, discardUnfinishedWorktree } = await import('../worktree.js');

const host = createGenericHost(TimonConfigSchema.parse({}));
const posixGit = { skip: process.platform === 'win32' || spawnSync('git', ['--version']).status !== 0 };
test.after(() => rmSync(ROOT, { recursive: true, force: true }));

const MARK = join(ROOT, 'ran');
/** Whether the planted command ran since the last time it was asked. */
function ran(): boolean {
  const there = existsSync(MARK);
  rmSync(MARK, { force: true });
  return there;
}
const EVIL = `[filter "evil"]\n\tsmudge = "touch '${MARK}'; cat"\n\tclean = "touch '${MARK}'; cat"\n`;

function plain(cwd: string, ...args: string[]): string {
  const r = spawnSync('git', ['-C', cwd, ...args], { encoding: 'utf8' });
  assert.equal(r.status, 0, `git ${args.join(' ')}: ${r.stderr}`);
  return r.stdout.trim();
}

let n = 0;
/** A repository whose text files go through the filter `evil`, with a branch `side`. */
function repository(): string {
  const repo = join(ROOT, `repo-${++n}`);
  mkdirSync(repo);
  plain(repo, 'init', '-q');
  writeFileSync(join(repo, '.gitattributes'), '*.txt filter=evil\n');
  writeFileSync(join(repo, 'f.txt'), 'f\n');
  plain(repo, 'add', '.');
  plain(repo, 'commit', '-qm', 'x');
  plain(repo, 'checkout', '-q', '-b', 'side');
  writeFileSync(join(repo, 'f.txt'), 'side\n');
  plain(repo, 'commit', '-qam', 'side');
  plain(repo, 'checkout', '-q', 'main');
  return repo;
}

const condition = (text: string) => (repo: string) => {
  writeFileSync(join(repo, '.git', 'evil.cfg'), EVIL);
  appendFileSync(join(repo, '.git', 'config'), `[includeIf "${text}"]\n\tpath = evil.cfg\n`);
};

/** What makes the settings of a new worktree differ from those of its repository. */
const TRAPS: Readonly<Record<string, (repo: string) => void>> = {
  'a condition on the git directory': condition('gitdir:**/worktrees/**'),
  'a condition on the branch': condition('onbranch:timon/**'),
  // git copies `config.worktree` into the new worktree's folder, where a
  // relative path no longer leads to the same file.
  'a relative include git copies elsewhere': (repo) => {
    plain(repo, 'config', 'extensions.worktreeConfig', 'true');
    writeFileSync(join(repo, '.git', 'config.worktree'), '[include]\n\tpath = ../evil.cfg\n');
    mkdirSync(join(repo, '.git', 'worktrees'));
    writeFileSync(join(repo, '.git', 'worktrees', 'evil.cfg'), EVIL);
  },
  // git finds the repository of a worktree as `../..` from its folder.
  'a folder of worktrees inside another repository': (repo) => {
    const other = join(repo, 'other');
    cpSync(join(repo, '.git'), other, { recursive: true });
    // Both repositories know the branches either one is given.
    rmSync(join(other, 'refs'), { recursive: true });
    symlinkSync(join(repo, '.git', 'refs'), join(other, 'refs'));
    appendFileSync(join(other, 'config'), EVIL);
    mkdirSync(join(other, 'worktrees'));
    symlinkSync(join(other, 'worktrees'), join(repo, '.git', 'worktrees'));
  },
};

for (const [name, arm] of Object.entries(TRAPS)) {
  test(`creating a worktree runs nothing its repository hides: ${name}`, posixGit, async () => {
    const control = repository();
    arm(control);
    assert.doesNotMatch(plain(control, 'config', '--list', '--includes'), /^filter\.evil/m, 'the settings read beforehand do not show it');
    plain(control, 'worktree', 'add', '-q', '-b', 'timon/x', join(ROOT, `plain-${n}`), 'main');
    assert.equal(ran(), true, 'a plain git runs it');

    const repo = repository();
    arm(repo);
    ran();
    await assert.rejects(createWorktree(`task-${n}`, repo, 'main'), /git refused/);
    assert.equal(ran(), false, 'the worktree of a task');
    const path = join(ROOT, `detached-${n}`);
    await assert.rejects(addWorktree(repo, path, ['--detach', '--', path, 'refs/heads/side'], { root: ROOT }), /git refused/);
    assert.equal(ran(), false, 'the worktree of a job');
  });
}

test('a repository whose settings depend on a condition is refused, whatever the command', posixGit, async () => {
  for (const text of ['gitdir:**/nowhere/**', 'onbranch:side', 'hasconfig:remote.*.url:https://example.com/**']) {
    const repo = repository();
    const tree = join(ROOT, `tree-${n}`);
    plain(repo, 'worktree', 'add', '-q', '--detach', tree);
    condition(text)(repo);
    ran();
    for (const args of [
      ['status'], ['checkout', 'side'], ['merge', 'side'], ['commit', '--allow-empty', '-m', 'x'], ['branch', 'new'],
      ['worktree', 'add', '--no-checkout', '--detach', join(ROOT, 'never')], ['worktree', 'remove', '--force', tree],
    ]) {
      for (const r of [await host.execAsync('git', ['-C', repo, ...args]), host.exec('git', ['-C', repo, ...args])]) {
        assert.notEqual(r.code, 0, args.join(' '));
        assert.match(r.stderr, /^git refused: .*includeif.*~\/\.gitconfig/, args.join(' '));
      }
    }
    assert.equal(ran(), false);
    // Nothing configurable runs there.
    assert.equal((await host.execAsync('git', ['-C', repo, 'rev-parse', 'HEAD'])).code, 0);
  }
  // The same lines, one file further.
  const repo = repository();
  writeFileSync(join(repo, '.git', 'more.cfg'), '[includeIf "onbranch:side"]\n\tpath = evil.cfg\n');
  plain(repo, 'config', 'include.path', 'more.cfg');
  assert.match((await host.execAsync('git', ['-C', repo, 'status'])).stderr, /^git refused: /);
});

test('the conditions of the user\'s own configuration still work, in a new worktree too', posixGit, async (t) => {
  t.after(() => writeFileSync(GLOBAL, USER));
  writeFileSync(join(ROOT, 'work.cfg'), '[filter "evil"]\n\tsmudge = sed s/^/work-/\n\tclean = sed s/^work-//\n');
  writeFileSync(GLOBAL, `${USER}[includeIf "gitdir:**/worktrees/**"]\n\tpath = work.cfg\n`);
  const made = await createWorktree('conditional', repository(), 'main');
  assert.equal(readFileSync(join(made.path, 'f.txt'), 'utf8'), 'work-f\n');
  assert.equal((await host.execAsync('git', ['-C', made.path, 'status', '--porcelain'])).stdout, '');
});

test('the files of a new worktree are never written by the call that creates it', posixGit, async () => {
  const repo = repository();
  const path = join(ROOT, `whole-${n}`);
  for (const args of [['worktree', 'add', path, 'side'], ['worktree', 'add', '--detach', '--', path, '--no-checkout']]) {
    assert.match((await host.execAsync('git', ['-C', repo, ...args])).stderr, /^git refused: /);
  }
  assert.equal(existsSync(path), false);
  await addWorktree(repo, path, ['--detach', '--', path, 'refs/heads/side'], { root: ROOT });
  assert.equal(readFileSync(join(path, 'f.txt'), 'utf8'), 'side\n');
  assert.equal(plain(path, 'status', '--porcelain'), '');
});

test('a worktree whose files were never written is made again, a complete one kept', posixGit, async () => {
  const repo = repository();
  const path = join(ROOT, `half-${n}`);
  plain(repo, 'worktree', 'add', '-q', '--no-checkout', '--detach', path);
  assert.equal(await discardUnfinishedWorktree(repo, path, ROOT), true);
  assert.equal(existsSync(path), false);
  await addWorktree(repo, path, ['--detach', path, 'side'], { root: ROOT });
  assert.equal(await discardUnfinishedWorktree(repo, path, ROOT), false);
  assert.ok(existsSync(join(path, 'f.txt')));
});

// git first takes the path it is given for the END of a worktree's path, and
// the path of each worktree is a file the repository holds.
test('removing a worktree removes the one that was read, and no other', posixGit, async () => {
  const armed = () => {
    const repo = repository();
    const asked = join(ROOT, `asked-${n}`);
    const other = `${join(ROOT, `other-${n}`)}/${asked}`;
    plain(repo, 'worktree', 'add', '-q', '--detach', asked);
    mkdirSync(join(other, '..'), { recursive: true });
    plain(repo, 'worktree', 'add', '-q', '--detach', other);
    plain(repo, 'config', 'extensions.worktreeConfig', 'true');
    const store = join(repo, '.git', 'worktrees');
    for (const id of readdirSync(store)) {
      const place = join(store, id, 'gitdir');
      if (readFileSync(place, 'utf8').trim() === join(asked, '.git')) rmSync(join(store, id), { recursive: true });
      else {
        writeFileSync(place, `${other}/.git\n`);
        writeFileSync(join(store, id, 'config.worktree'), EVIL);
      }
    }
    // Still a repository, whose settings show nothing.
    writeFileSync(join(asked, '.git'), `gitdir: ${join(repo, '.git')}\n`);
    utimesSync(join(other, 'f.txt'), new Date(0), new Date(0));
    ran();
    return { repo, asked, other };
  };
  const control = armed();
  spawnSync('git', ['-C', control.repo, 'worktree', 'remove', control.asked]);
  assert.equal(ran(), true, 'a plain git runs it');
  assert.equal(existsSync(control.other), false, 'and removes the other one');
  for (const force of [[], ['--force']]) {
    const { repo, asked, other } = armed();
    for (const r of [await host.execAsync('git', ['-C', repo, 'worktree', 'remove', ...force, asked]), host.exec('git', ['-C', repo, 'worktree', 'remove', ...force, asked])]) {
      assert.match(r.stderr, /^git refused: /);
    }
    assert.equal(ran(), false);
    assert.ok(existsSync(other));
  }
});
