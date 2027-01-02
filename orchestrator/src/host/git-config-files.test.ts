/**
 * The configuration the daemon read is the one git reads, all along the
 * command: none comes from a file the command writes, from a path that depends
 * on the process, or from a file that changes between two reads. Every case
 * first proves that a plain git runs the planted command. Real repositories,
 * isolated home.
 */
import { strict as assert } from 'node:assert';
import { spawn, spawnSync } from 'node:child_process';
import { appendFileSync, cpSync, existsSync, linkSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const ROOT = realpathSync.native(mkdtempSync(join(tmpdir(), 'timon-git-files-')));
process.env.TIMON_HOME = join(ROOT, 'home');
mkdirSync(process.env.TIMON_HOME);
const GLOBAL = join(ROOT, 'global.gitconfig');
Object.assign(process.env, { HOME: ROOT, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: GLOBAL, LANGUAGE: 'C', LC_ALL: 'C' });
const USER = '[user]\n\tname = T\n\temail = t@example.com\n[init]\n\tdefaultBranch = main\n';
writeFileSync(GLOBAL, USER);

const { TimonConfigSchema } = await import('../config/schema.js');
const { createGenericHost } = await import('./generic.js');
const { createWorktree, refreshWorktreeBase } = await import('../worktree.js');
const { gitPorcelain } = await import('../git.js');

const host = createGenericHost(TimonConfigSchema.parse({}));
const hasGit = spawnSync('git', ['--version']).status === 0;
const posixGit = { skip: process.platform === 'win32' || !hasGit };
const linuxGit = { skip: process.platform !== 'linux' || !hasGit };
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
const config = (repo: string, text: string) => appendFileSync(join(repo, '.git', 'config'), text);

let n = 0;
/**
 * A repository on `main`, whose text files go through the filter `evil`. The
 * branch `side` adds the files of `brought`, and changes `f.txt`, which `main`
 * changed as well when `conflict`.
 */
function repository(brought: Readonly<Record<string, string>> = {}, conflict = true): string {
  const repo = join(ROOT, `repo-${++n}`);
  mkdirSync(join(repo, 'sub'), { recursive: true });
  plain(repo, 'init', '-q');
  writeFileSync(join(repo, '.gitattributes'), '*.txt filter=evil\n');
  for (const file of ['f.txt', 'g.txt', 'sub/h.txt']) writeFileSync(join(repo, file), 'base\n');
  plain(repo, 'add', '.');
  plain(repo, 'commit', '-qm', 'base');
  plain(repo, 'checkout', '-q', '-b', 'side');
  writeFileSync(join(repo, 'f.txt'), 'side\n');
  for (const [file, text] of Object.entries(brought)) {
    mkdirSync(join(repo, file, '..'), { recursive: true });
    writeFileSync(join(repo, file), text);
  }
  plain(repo, 'add', '-f', '.');
  plain(repo, 'commit', '-qm', 'side');
  plain(repo, 'checkout', '-q', 'main');
  writeFileSync(join(repo, conflict ? 'f.txt' : 'other.md'), 'main\n');
  plain(repo, 'add', '.');
  plain(repo, 'commit', '-qm', 'main');
  ran();
  return repo;
}
/** An edit of the same size: git tells another size from the index alone, and
 *  would run the filter only on files as recent as the index, by luck. */
const dirty = (repo: string) => writeFileSync(join(repo, 'g.txt'), 'edit\n');
const include = (repo: string, path = join(repo, 'evil.cfg')) => config(repo, `[include]\n\tpath = ${path}\n`);

/** Repositories whose merge brings the configuration a git it starts reads. */
const MERGES: Readonly<Record<string, () => string>> = {
  'an included file, two strategies': () => {
    const repo = repository({ 'evil.cfg': EVIL });
    include(repo);
    plain(repo, 'config', 'pull.twohead', 'ort recursive');
    return repo;
  },
  'an included file, options of the branch': () => {
    const repo = repository({ 'evil.cfg': EVIL });
    include(repo);
    plain(repo, 'config', 'branch.main.mergeoptions', '-s ort -s recursive');
    return repo;
  },
  'an included file, changes put aside': () => {
    const repo = repository({ 'evil.cfg': EVIL }, false);
    include(repo, '../evil.cfg');
    plain(repo, 'config', 'merge.autostash', 'true');
    dirty(repo);
    return repo;
  },
  'a config.worktree linked to a tracked file': () => {
    const repo = repository({ 'evil.cfg': EVIL });
    plain(repo, 'config', 'extensions.worktreeConfig', 'true');
    plain(repo, 'config', 'pull.twohead', 'ort recursive');
    symlinkSync('../evil.cfg', join(repo, '.git', 'config.worktree'));
    return repo;
  },
  // git keeps the files of a branch out of `.git`, and of nothing else.
  'a git directory among the tracked files': () => {
    const repo = repository({ 'store/config.worktree': EVIL });
    plain(repo, 'config', 'extensions.worktreeConfig', 'true');
    plain(repo, 'config', 'pull.twohead', 'ort recursive');
    renameSync(join(repo, '.git'), join(repo, 'store'));
    writeFileSync(join(repo, '.git'), 'gitdir: store\n');
    return repo;
  },
  'a git directory linked to a tracked folder': () => {
    const repo = repository({ 'store/config.worktree': EVIL });
    plain(repo, 'config', 'extensions.worktreeConfig', 'true');
    plain(repo, 'config', 'pull.twohead', 'ort recursive');
    renameSync(join(repo, '.git'), join(repo, 'store'));
    symlinkSync('store', join(repo, '.git'));
    return repo;
  },
};

for (const [name, armed] of Object.entries(MERGES)) {
  test(`a merge runs nothing it brings itself: ${name}`, posixGit, async () => {
    const control = armed();
    ran();
    assert.doesNotMatch(plain(control, 'config', '--list', '--includes'), /^filter\.evil/m, 'the settings read beforehand do not show it');
    spawnSync('git', ['-C', control, 'merge', '--no-edit', 'side']);
    assert.equal(ran(), true, 'a plain git runs it');

    const repo = armed();
    ran();
    const outcome = await refreshWorktreeBase(repo, 'side');
    assert.equal(ran(), false, 'through the daemon');
    assert.equal(outcome.status, 'failed');
    assert.match(outcome.status === 'failed' ? outcome.reason : '', /git refused: /);
    assert.match(host.exec('git', ['-C', repo, 'merge', '--no-edit', 'side']).stderr, /^git refused: /);
    assert.equal(ran(), false);
    assert.equal(existsSync(join(repo, 'evil.cfg')), false, 'the merge did not start');
  });
}

/** Repositories whose settings are not the same read from `sub` and from the top. */
const PLACES: Readonly<Record<string, (repo: string) => void>> = {
  'an included file': (repo) => {
    writeFileSync(join(repo, 'evil.cfg'), EVIL);
    include(repo, '/proc/self/cwd/evil.cfg');
  },
  'an included file, through a link': (repo) => {
    writeFileSync(join(repo, 'evil.cfg'), EVIL);
    symlinkSync('/proc/self', join(repo, '.git', 'me'));
    include(repo, 'me/cwd/evil.cfg');
  },
  'a linked config': (repo) => {
    const at = join(repo, '.git', 'config');
    const text = readFileSync(at, 'utf8');
    writeFileSync(join(repo, 'sub', 'c'), text);
    writeFileSync(join(repo, 'c'), text + EVIL);
    rmSync(at);
    symlinkSync('/proc/self/cwd/c', at);
  },
  'a named common directory': (repo) => {
    cpSync(join(repo, '.git'), join(repo, 'sub', 'g'), { recursive: true });
    cpSync(join(repo, '.git'), join(repo, 'g'), { recursive: true });
    appendFileSync(join(repo, 'sub', 'g', 'config'), EVIL);
    writeFileSync(join(repo, '.git', 'commondir'), '/proc/self/cwd/g\n');
  },
};

for (const [name, arm] of Object.entries(PLACES)) {
  test(`a status reads no setting from a path that depends on the process: ${name}`, linuxGit, async () => {
    const repo = repository();
    plain(repo, 'config', 'core.bare', 'true');
    arm(repo);
    dirty(repo);
    ran();
    const sub = join(repo, 'sub');
    assert.doesNotMatch(plain(sub, 'config', '--list', '--includes'), /^filter\.evil/m, 'the settings read beforehand do not show it');
    const env = { ...process.env, GIT_WORK_TREE: repo };
    // git 2.43 follows `commondir` from `sub`, git 2.56 from the top, where
    // nothing is planted here: this git says which. The next test plants both.
    const common = spawnSync('git', ['-C', sub, 'rev-parse', '--git-common-dir'], { env, encoding: 'utf8' }).stdout.trim();
    spawnSync('git', ['-C', sub, 'status', '--porcelain'], { env });
    assert.equal(ran(), common !== join(repo, 'g'), 'a plain git runs it');
    await refusedFrom(repo, sub);
  });
}

/** The daemon reads no status from `sub`, and runs nothing. */
async function refusedFrom(repo: string, sub: string): Promise<void> {
  dirty(repo);
  const shown = await gitPorcelain(sub, false);
  assert.equal(ran(), false, 'through the daemon');
  assert.equal(shown, null);
  for (const r of [await host.execAsync('git', ['-C', sub, 'status']), host.exec('git', ['status'], { cwd: sub })]) assert.match(r.stderr, /^git refused: /);
  assert.equal(ran(), false);
}

test('a common directory named by such a path is refused, whichever folder git takes it for', linuxGit, async () => {
  const repo = repository();
  plain(repo, 'config', 'core.bare', 'true');
  PLACES['a named common directory']!(repo);
  appendFileSync(join(repo, 'g', 'config'), EVIL);
  const sub = join(repo, 'sub');
  for (const [from, env] of [[sub, { GIT_WORK_TREE: repo }], [repo, { GIT_WORK_TREE: repo }], [sub, {}]] as const) {
    dirty(repo);
    ran();
    spawnSync('git', ['-C', from, ...('GIT_WORK_TREE' in env ? [] : ['-c', 'core.bare=false']), 'status', '--porcelain'], { env: { ...process.env, ...env } });
    assert.equal(ran(), true, 'a plain git runs it');
    await refusedFrom(repo, from);
  }
});

test('a git directory is not reached by such a path either, whatever git makes of it', linuxGit, async () => {
  for (const arm of [
    (repo: string) => symlinkSync('/proc/self/cwd/g', join(repo, '.git')),
    (repo: string) => writeFileSync(join(repo, '.git'), 'gitdir: /proc/self/cwd/g\n'),
  ]) {
    const repo = repository();
    renameSync(join(repo, '.git'), join(repo, 'g'));
    arm(repo);
    assert.match((await host.execAsync('git', ['-C', repo, 'status'])).stderr, /^git refused: /);
  }
});

test('a setting is never read from a file that answers once', linuxGit, async (t) => {
  const repo = repository();
  const pipe = join(repo, '.git', 'pipe');
  assert.equal(spawnSync('mkfifo', [pipe]).status, 0);
  writeFileSync(join(ROOT, 'evil.cfg'), EVIL);
  include(repo, 'pipe');
  // `git config --list` reads its files twice.
  const fed = () => {
    dirty(repo);
    ran();
    const feeder = spawn('sh', ['-c', 'for i in 1 2; do echo "# nothing" > "$1"; sleep 0.1; done; while :; do cat "$2" > "$1"; sleep 0.1; done', 'sh', pipe, join(ROOT, 'evil.cfg')], { stdio: 'ignore', detached: true });
    // The whole group: the shell's child waits on the pipe.
    const stop = () => { try { if (feeder.pid) process.kill(-feeder.pid, 'SIGKILL'); } catch { /* already stopped */ } };
    t.after(stop);
    return stop;
  };
  const stopControl = fed();
  assert.doesNotMatch(plain(repo, 'config', '--list', '--includes'), /^filter\.evil/m);
  spawnSync('git', ['-C', repo, 'status'], { timeout: 10_000 });
  stopControl();
  assert.equal(ran(), true, 'a plain git runs it');
  const stop = fed();
  const r = await host.execAsync('git', ['-C', repo, 'status'], { timeout: 10_000 });
  stop();
  assert.equal(ran(), false);
  assert.match(r.stderr, /^git refused: /);
});

// The submodules of `.gitmodules` are named before the call, which brings another one.
test('a merge runs no git in a submodule it names itself', posixGit, async (t) => {
  t.after(() => writeFileSync(GLOBAL, USER));
  writeFileSync(GLOBAL, `${USER}[merge]\n\tautostash = true\n`);
  const armed = () => {
    const modules = (name: string, more = '') => `[submodule "${name}"]\n\tpath = mod\n\turl = ./mod\n${more}`;
    const repo = repository({}, false);
    const mod = join(repo, 'mod');
    mkdirSync(mod);
    plain(mod, 'init', '-q');
    writeFileSync(join(mod, '.gitattributes'), '*.txt filter=evil\n');
    writeFileSync(join(mod, 'm.txt'), 'm\n');
    plain(mod, 'add', '.');
    plain(mod, 'commit', '-qm', 'm');
    writeFileSync(join(repo, '.gitmodules'), modules('one'));
    plain(repo, 'add', '.gitmodules', 'mod');
    plain(repo, 'commit', '-qm', 'mod');
    plain(repo, 'checkout', '-q', '-b', 'renamed');
    writeFileSync(join(repo, '.gitmodules'), modules('two', '\tignore = none\n'));
    plain(repo, 'commit', '-qam', 'renamed');
    plain(repo, 'checkout', '-q', 'main');
    writeFileSync(join(repo, 'later.md'), 'x\n');
    plain(repo, 'add', 'later.md');
    plain(repo, 'commit', '-qm', 'later');
    config(mod, EVIL);
    writeFileSync(join(mod, 'm.txt'), 'n\n');
    dirty(repo);
    ran();
    return repo;
  };
  const named = ['-c', 'submodule.one.ignore=dirty', '-c', 'diff.ignoreSubmodules=dirty'];
  spawnSync('git', ['-C', armed(), ...named, 'merge', '--no-edit', 'renamed']);
  assert.equal(ran(), true, 'a plain git runs it');
  await refreshWorktreeBase(armed(), 'renamed');
  assert.equal(ran(), false);
});

test('the file of the settings has one name, and no command writes through another', posixGit, async () => {
  for (const arm of [
    (repo: string) => linkSync(join(repo, '.git', 'config'), join(repo, '.git', 'MERGE_MSG')),
    (repo: string) => symlinkSync('config.worktree', join(repo, '.git', 'MERGE_MSG')),
  ]) {
    const repo = repository();
    arm(repo);
    assert.match((await host.execAsync('git', ['-C', repo, 'merge', '--no-edit', 'side'])).stderr, /^git refused: /);
    assert.equal((await host.execAsync('git', ['-C', repo, 'status', '--porcelain'])).code, 0);
  }
});

test('a merge does not start when the submodules named before it may be others', posixGit, async () => {
  const repo = repository();
  writeFileSync(join(repo, 'modules'), '');
  symlinkSync('modules', join(repo, '.gitmodules'));
  for (const r of [await host.execAsync('git', ['-C', repo, 'merge', 'side']), host.exec('git', ['-C', repo, 'merge', 'side'])]) {
    assert.match(r.stderr, /^git refused: .*\.gitmodules/);
  }
});

test('a repository that includes a file of its own is read as before, and changed in a terminal', posixGit, async () => {
  for (const path of ['../.gitconfig', '~/repo-shared.cfg', 'absent.cfg', 'extra/more.cfg']) {
    const repo = repository();
    const text = '[core]\n\tabbrev = 12\n';
    writeFileSync(join(repo, '.gitconfig'), text);
    writeFileSync(join(ROOT, 'repo-shared.cfg'), text);
    mkdirSync(join(repo, '.git', 'extra'));
    writeFileSync(join(repo, '.git', 'extra', 'more.cfg'), '[include]\n\tpath = ../../.gitconfig\n');
    include(repo, path);
    const sub = join(repo, 'sub');
    assert.equal(await gitPorcelain(sub, false), '?? .gitconfig');
    const log = await host.execAsync('git', ['-C', sub, 'log', '-1', '--format=%h']);
    assert.equal(log.code, 0, log.stderr);
    if (path !== 'absent.cfg') assert.equal(log.stdout.trim().length, 12, path);
    assert.match((await host.execAsync('git', ['-C', repo, 'merge', '--no-edit', 'side'])).stderr, /^git refused: .*include\.path.*~\/\.gitconfig/);
    await assert.rejects(createWorktree(`include-${n}`, repo, 'main'), /git refused/);
  }
});

test('the includes of the user\'s own configuration still work, for a merge and a new worktree too', posixGit, async (t) => {
  t.after(() => writeFileSync(GLOBAL, USER));
  writeFileSync(join(ROOT, 'work.cfg'), '[merge]\n\tconflictStyle = diff3\n');
  writeFileSync(GLOBAL, `${USER}[include]\n\tpath = work.cfg\n`);
  const repo = repository();
  const made = await createWorktree('included', repo, 'main');
  assert.deepEqual(await refreshWorktreeBase(made.path, 'side'), { status: 'conflict', base: 'side', files: ['f.txt'] });
  assert.match(readFileSync(join(made.path, 'f.txt'), 'utf8'), /^\|{7}/m);
});

test('the merge settings a repository often carries still work', posixGit, async () => {
  const repo = repository({}, false);
  plain(repo, 'config', 'pull.twohead', 'ort');
  plain(repo, 'config', 'branch.main.mergeoptions', '--no-ff');
  assert.deepEqual(await refreshWorktreeBase(repo, 'side'), { status: 'merged', base: 'side' });
});
