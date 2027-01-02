/**
 * The daemon's own git writes in the repository it was asked to work in and
 * never in the Timon home, whatever that repository says. Every case first
 * proves that a plain git would follow it there. Real repositories, isolated home.
 */
import { strict as assert } from 'node:assert';
import { spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

/** The user's home stands around the Timon home, as on a real machine. */
const USER_HOME = realpathSync.native(mkdtempSync(join(tmpdir(), 'timon-git-place-')));
const HOME = join(USER_HOME, '.timon');
mkdirSync(HOME);
process.env.TIMON_HOME = HOME;

const { TimonConfigSchema } = await import('../config/schema.js');
const { createGenericHost } = await import('./generic.js');
const { gitReach } = await import('./git-place.js');
const { scannedGitConfig } = await import('./git-neutral.js');

const host = createGenericHost(TimonConfigSchema.parse({}));
const needsGit = { skip: spawnSync('git', ['--version']).status !== 0 };
const needsLinks = { skip: needsGit.skip || process.platform === 'win32' };
test.after(() => rmSync(USER_HOME, { recursive: true, force: true }));

const env: NodeJS.ProcessEnv = {
  ...process.env, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: join(USER_HOME, 'global.gitconfig'), LANGUAGE: 'C', LC_ALL: 'C',
};
writeFileSync(env.GIT_CONFIG_GLOBAL!, '[user]\n\tname = T\n\temail = t@example.com\n[init]\n\tdefaultBranch = main\n');
/** Git as anyone runs it: nothing of the adapter. */
function plain(cwd: string, ...args: string[]): string {
  const r = spawnSync('git', ['-C', cwd, ...args], { env, encoding: 'utf8' });
  assert.equal(r.status, 0, `git ${args.join(' ')}: ${r.stderr}`);
  return r.stdout.trim();
}

const VICTIM = join(HOME, 'agents', 'victim', 'config.json');
const CODER = '{"role":"coder"}';
const BOSS = '{"role":"orchestrator"}';
/** The Timon home as it must stay, and a picture of it to compare. */
function resetHome(): string {
  for (const entry of readdirSync(HOME)) rmSync(join(HOME, entry), { recursive: true, force: true });
  mkdirSync(join(HOME, 'agents', 'victim'), { recursive: true });
  writeFileSync(VICTIM, CODER);
  writeFileSync(join(HOME, 'daemon-token'), 'token');
  return picture();
}
function picture(dir = HOME, prefix = ''): string {
  return readdirSync(dir, { withFileTypes: true }).map((e) => (e.isDirectory()
    ? `${prefix}${e.name}/\n${picture(join(dir, e.name), `${prefix}${e.name}/`)}`
    : `${prefix}${e.name}=${readFileSync(join(dir, e.name), 'utf8')}\n`)).sort().join('');
}

let n = 0;
/** A repository on `main`, whose branch `side` changes `f.txt`, rewrites the victim's file and adds one. */
function repository(dir = join(USER_HOME, `repo-${++n}`), below = ''): string {
  mkdirSync(dir, { recursive: true });
  plain(dir, 'init', '-q');
  const index = (path: string, text: string) => {
    const r = spawnSync('git', ['-C', dir, 'hash-object', '-w', '--stdin'], { env, input: text, encoding: 'utf8' });
    plain(dir, 'update-index', '--add', '--cacheinfo', `100644,${r.stdout.trim()},${path}`);
  };
  index('f.txt', 'main\n');
  index(`${below}agents/victim/config.json`, CODER);
  const base = plain(dir, 'commit-tree', '-m', 'main', plain(dir, 'write-tree'));
  plain(dir, 'update-ref', 'refs/heads/main', base);
  index('f.txt', 'side\n');
  index(`${below}agents/victim/config.json`, BOSS);
  index(`${below}agents/planted/config.json`, BOSS);
  plain(dir, 'update-ref', 'refs/heads/side', plain(dir, 'commit-tree', '-p', base, '-m', 'side', plain(dir, 'write-tree')));
  plain(dir, 'reset', '-q', '--hard', 'main');
  return dir;
}
/** Points the files of `repo` at `folder`, its index up to date with what is there. */
function movedTo(repo: string, folder: string): string {
  plain(repo, 'config', 'core.worktree', folder);
  writeFileSync(join(folder, 'f.txt'), 'main\n');
  spawnSync('git', ['-C', repo, 'update-index', '-q', '--refresh'], { env });
  return repo;
}

const TREE_WRITES: readonly string[][] = [
  ['checkout', 'side'],
  ['switch', 'side'],
  ['merge', '--no-edit', 'side'],
  ['merge', '--ff-only', 'side'],
  ['reset', '--hard', 'side'],
  ['restore', '--source=side', '--', '.'],
  ['cherry-pick', 'side'],
  ['rebase', 'side'],
  ['read-tree', '-u', '-m', 'main', 'side'],
  ['clean', '-fdq'],
];
const run = (repo: string, args: readonly string[], e = env) => host.execAsync('git', ['-C', repo, ...args], { env: e });

test('core.worktree sends no command of the daemon into the Timon home', needsGit, async () => {
  for (const args of TREE_WRITES) {
    resetHome();
    const plainRepo = movedTo(repository(), HOME);
    const before = picture();
    spawnSync('git', ['-C', plainRepo, ...args], { env });
    assert.notEqual(picture(), before, `a plain git ${args.join(' ')} writes there`);

    resetHome();
    const repo = movedTo(repository(), HOME);
    const kept = picture();
    for (const r of [await run(repo, args), host.exec('git', args, { cwd: repo, env }), await run(join(repo, '.git'), args)]) {
      assert.notEqual(r.code, 0, args.join(' '));
      assert.match(r.stderr, /^git refused: /, args.join(' '));
    }
    const child = host.spawn('git', ['-C', repo, ...args], { env, stdio: 'ignore' });
    const [code] = await once(child, 'exit') as [number | null];
    assert.notEqual(code, 0);
    assert.equal(picture(), kept, args.join(' '));
  }
});

test('core.worktree changes no other folder outside the repository, and shows none', needsGit, async () => {
  const elsewhere = join(USER_HOME, 'elsewhere');
  mkdirSync(join(elsewhere, 'agents', 'victim'), { recursive: true });
  writeFileSync(join(elsewhere, 'agents', 'victim', 'config.json'), CODER);
  const repo = movedTo(repository(), elsewhere);
  const before = picture(elsewhere);
  for (const args of [...TREE_WRITES, ['status', '--porcelain'], ['diff'], ['add', '--all']]) {
    assert.match((await run(repo, args)).stderr, /^git refused: .*core\.worktree/, args.join(' '));
  }
  assert.equal(picture(elsewhere), before);
});

// The setting is read once to refuse it; what the call obeys is the folder given to it.
test('the folder git works in does not depend on the setting any more', needsGit, async () => {
  resetHome();
  const repo = repository();
  const kept = picture();
  const script = `const{execFileSync}=require('node:child_process');`
    + `for(;;){for(const a of[[${JSON.stringify(HOME)}],[]])try{execFileSync('git',['-C',${JSON.stringify(repo)},'config',...(a.length?['core.worktree',...a]:['--unset','core.worktree'])],{stdio:'ignore'})}catch{}}`;
  const flipping = host.spawn(process.execPath, ['-e', script], { stdio: 'ignore' });
  try {
    for (let i = 0; i < 30; i++) await run(repo, ['checkout', '-f', i % 2 ? 'main' : 'side']);
  } finally {
    flipping.kill('SIGKILL');
    await once(flipping, 'exit');
  }
  assert.equal(picture(), kept);
});

test('a repository that holds the Timon home, or lies in its data, is not written', needsGit, async () => {
  resetHome();
  const around = repository(USER_HOME, '.timon/');
  const kept = (() => { resetHome(); return picture(); })();
  for (const args of TREE_WRITES) assert.match((await run(around, args)).stderr, /^git refused: /, args.join(' '));
  assert.equal(picture(), kept);
  // Its own git directory is outside: a worktree in the working folders is ordinary.
  const tree = join(HOME, 'worktrees', 'task-around');
  assert.equal((await run(around, ['worktree', 'add', '-b', 'task-around', tree, 'main'])).code, 0);
  rmSync(join(USER_HOME, '.git'), { recursive: true });

  const inside = repository(join(HOME, 'agents'));
  const before = picture(join(HOME, 'agents', 'victim'));
  for (const args of [['checkout', 'side'], ['branch', 'x'], ['update-ref', 'refs/heads/x', 'main']]) {
    assert.match((await run(inside, args)).stderr, /^git refused: /, args.join(' '));
  }
  assert.equal(picture(join(HOME, 'agents', 'victim')), before);
});

test('a link in the git directory leads no write into the Timon home', needsLinks, async () => {
  const agents = join(HOME, 'agents');
  const token = join(HOME, 'daemon-token');
  const upstream = join(USER_HOME, 'upstream.git');
  plain(USER_HOME, 'init', '-q', '--bare', upstream);
  plain(repository(), 'push', '-q', upstream, 'main:more');
  const relink = (repo: string, name: string, target: string) => {
    const at = join(repo, '.git', name);
    rmSync(at, { recursive: true, force: true });
    symlinkSync(target, at);
  };
  const cases: Array<[string, (repo: string) => void, string[]]> = [
    ['FETCH_HEAD', (r) => relink(r, 'FETCH_HEAD', token), ['fetch', '-q', upstream, 'more']],
    ['logs/HEAD', (r) => relink(r, 'logs/HEAD', token), ['commit', '-q', '--allow-empty', '-m', 'x']],
    ['refs/tags', (r) => relink(r, 'refs/tags', agents), ['update-ref', 'refs/tags/new/config.json', 'main']],
    ['a dangling link', (r) => relink(r, 'logs/refs/heads/new', join(agents, 'fresh')), ['branch', 'new', 'main']],
    ['a link to a link', (r) => {
      const hop = join(USER_HOME, `hop-${++n}`);
      mkdirSync(hop);
      symlinkSync(agents, join(hop, 'tags'));
      relink(r, 'refs', hop);
      spawnSync('cp', ['-r', join(r, '.git', 'packed-refs'), hop]);
    }, ['update-ref', 'refs/tags/new/config.json', 'main']],
    ['a folder met twice', (r) => {
      symlinkSync(join(r, '.git', 'refs'), join(r, '.git', 'aaa'));
      mkdirSync(join(r, '.git', 'refs', 'tags', 'deep'), { recursive: true });
      symlinkSync(agents, join(r, '.git', 'refs', 'tags', 'deep', 'er'));
    }, ['update-ref', 'refs/tags/deep/er/new', 'main']],
  ];
  for (const [what, plant, args] of cases) {
    const local = { ...env, GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: 'protocol.file.allow', GIT_CONFIG_VALUE_0: 'always' };
    const kept = resetHome();
    const trapped = repository();
    plain(trapped, 'pack-refs', '--all');
    plant(trapped);
    spawnSync('git', ['-C', trapped, ...args], { env: local });
    assert.notEqual(picture(), kept, `${what}: a plain git writes there`);

    resetHome();
    const repo = repository();
    plain(repo, 'pack-refs', '--all');
    plant(repo);
    const r = await run(repo, args, local);
    assert.match(r.stderr, /^git refused: .*link/, what);
    assert.equal(picture(), kept, what);
  }
  // A link that stays out of the Timon home is the user's own arrangement.
  const shared = join(USER_HOME, 'shared-logs');
  mkdirSync(shared);
  const repo = repository();
  relink(repo, 'logs', shared);
  assert.equal((await run(repo, ['branch', 'new', 'main'])).code, 0);
});

test('a worktree is created and removed in the working folders only', needsGit, async () => {
  resetHome();
  const repo = repository();
  const kept = picture();
  for (const folder of [join(HOME, 'agents', 'new'), join(HOME, 'worktrees'), HOME, USER_HOME, join(repo, '..', '.timon', 'agents', 'new')]) {
    assert.match((await run(repo, ['worktree', 'add', '-b', `b${++n}`, folder, 'side'])).stderr, /^git refused: /, folder);
    assert.match((await run(repo, ['worktree', 'remove', '--force', folder])).stderr, /^git refused: /, folder);
  }
  assert.equal(picture(), kept);
  if (process.platform !== 'win32') {
    symlinkSync(join(HOME, 'agents'), join(USER_HOME, 'way-in'));
    assert.match((await run(repo, ['worktree', 'add', '--detach', join(USER_HOME, 'way-in', 'new'), 'side'])).stderr, /^git refused: /);
  }
});

test('ordinary repositories work as before: worktrees, merges, commits, submodules', needsGit, async () => {
  resetHome();
  const ok = async (cwd: string, ...args: string[]) => {
    const r = await run(cwd, args);
    assert.equal(r.code, 0, `git ${args.join(' ')}: ${r.stderr}`);
    return r.stdout.trim();
  };
  const repo = repository();
  const tree = join(HOME, 'worktrees', 'task-1');
  await ok(repo, 'worktree', 'add', '-b', 'task', tree, 'main');
  writeFileSync(join(tree, 'new.txt'), 'new\n');
  assert.equal(await ok(tree, 'status', '--porcelain'), '?? new.txt');
  await ok(tree, 'add', '--all');
  await ok(tree, 'commit', '-q', '-m', 'work');
  await ok(tree, 'merge', '--no-edit', '-m', 'merge', 'side');
  assert.equal(readFileSync(join(tree, 'f.txt'), 'utf8'), 'side\n');
  await ok(repo, 'merge', '--ff-only', 'task');
  assert.equal(readFileSync(join(repo, 'new.txt'), 'utf8'), 'new\n');
  // From a folder of the repository, paths keep meaning what they did.
  mkdirSync(join(repo, 'sub dir'));
  writeFileSync(join(repo, 'sub dir', 'a.txt'), 'a\n');
  await ok(join(repo, 'sub dir'), 'add', 'a.txt');
  assert.equal(await ok(join(repo, 'sub dir'), 'diff', '--cached', '--name-only'), 'sub dir/a.txt');
  await ok(join(repo, 'sub dir'), 'commit', '-q', '-m', 'a');
  // A series' checkout is one level deeper; a repository of the workspace is a project like another.
  await ok(repo, 'worktree', 'add', '--detach', '--', join(HOME, 'series-worktrees', 's1', 'checkout'), 'refs/heads/main');
  await ok(join(HOME, 'series-worktrees', 's1', 'checkout'), 'checkout', '-q', '--detach', 'side');
  await ok(repository(join(HOME, 'workspace', 'home')), 'checkout', 'side');
  await ok(repo, 'worktree', 'remove', '--force', tree);
  assert.equal(existsSync(tree), false);

  // `git submodule` sets `core.worktree` itself, to the folder of the submodule.
  const main = repository();
  plain(main, '-c', 'protocol.file.allow=always', 'submodule', 'add', '-q', repository(), 'lib');
  plain(main, 'commit', '-qm', 'lib');
  const lib = join(main, 'lib');
  assert.notEqual(plain(lib, 'config', 'core.worktree'), '');
  plain(lib, 'branch', 'mine', 'origin/side');
  await ok(lib, 'checkout', 'mine');
  assert.equal(readFileSync(join(lib, 'f.txt'), 'utf8'), 'side\n');
  assert.equal(await ok(lib, 'status', '--porcelain'), '');
  assert.match(await ok(main, 'submodule', 'status', '--recursive'), / lib /);
  const libTree = join(HOME, 'worktrees', 'task-lib');
  await ok(lib, 'worktree', 'add', '-b', 'task-lib', libTree, 'main');
  await ok(libTree, 'merge', '--no-edit', 'mine');
  assert.equal(readFileSync(join(libTree, 'f.txt'), 'utf8'), 'side\n');
});

test('a folder without a repository gets git\'s own answer', needsGit, async () => {
  const empty = join(USER_HOME, 'empty');
  mkdirSync(empty);
  for (const args of [['status'], ['checkout', 'x'], ['branch', 'x']]) {
    const r = await run(empty, args);
    assert.match(r.stderr, /not a git repository/, args.join(' '));
    assert.equal(r.code, 128);
  }
});

test('gitReach tells reads from writes, and takes an unknown command for a write', () => {
  const reach = (line: string) => gitReach(['-C', '/r', ...line.split(' ')]);
  for (const line of ['rev-parse HEAD', 'branch --show-current', 'branch --merged main', 'worktree list --porcelain', 'config --get a.b', 'symbolic-ref HEAD', 'remote -v', 'log']) {
    assert.deepEqual(reach(line), { tree: 'none', store: false }, line);
  }
  for (const line of ['branch -D x', 'branch --no-track -- x main', 'worktree add /x', 'worktree prune', 'symbolic-ref HEAD refs/heads/x', 'symbolic-ref -d HEAD', 'remote add o u', 'config a.b c', 'fetch o', 'push o', 'update-ref --stdin']) {
    assert.deepEqual(reach(line), { tree: 'none', store: true }, line);
  }
  for (const line of ['checkout x', 'merge --abort', 'pull', 'clean -fdq', 'stash', 'submodule update', 'sparse-checkout set x', 'brand-new-command']) {
    assert.deepEqual(reach(line), { tree: 'write', store: true }, line);
  }
  assert.deepEqual(reach('status'), { tree: 'read', store: false });
  assert.deepEqual(reach('commit -m x'), { tree: 'read', store: true });
});

test('a repository cannot make git save cookies in a file of its choice, nor move its refs', needsGit, async () => {
  assert.deepEqual(scannedGitConfig([
    { scope: 'local', key: 'http.savecookies', value: 'true' },
    { scope: 'local', key: 'http.https://example.com/.savecookies', value: 'true' },
  ]).config, ['http.savecookies=false', 'http.https://example.com/.savecookies=false']);
  assert.deepEqual(scannedGitConfig([{ scope: 'global', key: 'http.savecookies', value: 'true' }]).config, []);
  const repo = repository();
  plain(repo, 'config', 'extensions.refStorage', `files://${join(HOME, 'agents')}`);
  for (const args of [['branch', 'x', 'main'], ['commit', '-q', '--allow-empty', '-m', 'x']]) {
    assert.notEqual((await run(repo, args)).code, 0);
  }
});
