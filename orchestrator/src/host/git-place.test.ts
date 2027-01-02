/**
 * The daemon's own git writes in the repository it was asked to work in and
 * never in the Timon home, whatever that repository says, and shows nothing of
 * it. Every case first proves that a plain git would follow it there. Real repositories, isolated home.
 */
import { strict as assert } from 'node:assert';
import { spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { appendFileSync, chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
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
const { refreshWorktreeBase } = await import('../worktree.js');
const { gitLog, gitWorktrees } = await import('../git.js');

const host = createGenericHost(TimonConfigSchema.parse({}));
const needsGit = { skip: spawnSync('git', ['--version']).status !== 0 };
/** 2.43 gives 2043. */
const gitVersion = (([, major, minor]) => Number(major) * 1000 + Number(minor))(/(\d+)\.(\d+)/.exec(spawnSync('git', ['--version'], { encoding: 'utf8' }).stdout ?? '') ?? ['', '0', '0']);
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
  assert.equal((await run(around, ['worktree', 'add', '--no-checkout', '-b', 'task-around', tree, 'main'])).code, 0);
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
    ['refs that lead into the object store', (r) => {
      const ab = join(r, '.git', 'objects', 'ab');
      mkdirSync(ab, { recursive: true });
      symlinkSync(agents, join(ab, 'evil'));
      relink(r, 'refs/tags', join(r, '.git', 'objects'));
    }, ['update-ref', 'refs/tags/ab/evil/new', 'main']],
    ['refs that lead to the git directory', (r) => {
      const ab = join(r, '.git', 'objects', 'ab');
      mkdirSync(ab, { recursive: true });
      symlinkSync(agents, join(ab, 'evil'));
      relink(r, 'refs/tags', join(r, '.git'));
    }, ['update-ref', 'refs/tags/objects/ab/evil/new', 'main']],
    ['rr-cache/<id>/thisimage', (r) => {
      const { id, folder } = recordedConflict(r);
      relink(r, `rr-cache/${id}/thisimage`, VICTIM);
      assert.ok(existsSync(join(folder, 'preimage')));
    }, ['merge', '--no-edit', 'other']],
    ['objects/pack/multi-pack-index', (r) => {
      for (const branch of ['main', 'side']) {
        const packed = spawnSync('git', ['-C', r, 'pack-objects', '-q', '--revs', join(r, '.git', 'objects', 'pack', 'pack')], { env, input: `${branch}\n` });
        assert.equal(packed.status, 0);
      }
      for (const [key, value] of [['maintenance.incremental-repack.enabled', 'true'], ['maintenance.incremental-repack.auto', '-1'], ['maintenance.gc.enabled', 'false'], ['gc.autoDetach', 'false'], ['maintenance.autoDetach', 'false']]) plain(r, 'config', key!, value!);
      relink(r, 'objects/pack/multi-pack-index', token);
    }, ['commit', '-q', '--allow-empty', '-m', 'x']],
  ];
  for (const [what, plant, args] of cases) {
    const local = { ...env, GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: 'protocol.file.allow', GIT_CONFIG_VALUE_0: 'always' };
    const kept = resetHome();
    const trapped = repository();
    plain(trapped, 'pack-refs', '--all');
    plant(trapped);
    spawnSync('git', ['-C', trapped, ...args], { env: local });
    // Shown on git 2.43: a later one may write its pack index another way.
    if (!what.startsWith('objects/pack') || gitVersion <= 2043) assert.notEqual(picture(), kept, `${what}: a plain git writes there`);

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

/** Leaves in `rr-cache` the conflict that merging `other` into `main` gives, as
 *  a mission would: made in the repository, then the merge undone. */
function recordedConflict(repo: string): { id: string; folder: string } {
  plain(repo, 'checkout', '-q', '-b', 'other', 'main');
  writeFileSync(join(repo, 'f.txt'), 'chosen by the mission\n');
  plain(repo, 'commit', '-qam', 'other');
  plain(repo, 'checkout', '-q', 'main');
  writeFileSync(join(repo, 'f.txt'), 'main moved\n');
  plain(repo, 'commit', '-qam', 'main moved');
  mkdirSync(join(repo, '.git', 'rr-cache'), { recursive: true });
  assert.notEqual(spawnSync('git', ['-C', repo, 'merge', '--no-edit', 'other'], { env }).status, 0);
  writeFileSync(join(repo, 'f.txt'), 'resolved\n');
  plain(repo, 'rerere');
  plain(repo, 'reset', '-q', '--hard', 'main');
  const [id] = readdirSync(join(repo, '.git', 'rr-cache'));
  return { id: id!, folder: join(repo, '.git', 'rr-cache', id!) };
}

// The daemon and git run in two folders: such a link leads each of them elsewhere.
test('a link that leads elsewhere for each program leads no write into the Timon home', { skip: needsLinks.skip || process.platform !== 'linux' }, async () => {
  const armed = () => {
    resetHome();
    const repo = repository();
    mkdirSync(join(repo, '.git', 'logs'), { recursive: true });
    rmSync(join(repo, '.git', 'logs', 'HEAD'), { force: true });
    symlinkSync(`/proc/self/cwd/${relative(repo, VICTIM)}`, join(repo, '.git', 'logs', 'HEAD'));
    return repo;
  };
  const args = ['commit', '--allow-empty', '-m', 'planted'];
  plain(armed(), ...args);
  assert.match(readFileSync(VICTIM, 'utf8'), /planted/, 'a plain git writes there');
  const repo = armed();
  const kept = picture();
  for (const r of [await run(repo, args), host.exec('git', args, { cwd: repo, env })]) assert.match(r.stderr, /^git refused: /);
  assert.equal(picture(), kept);
});

test('bringing a task worktree up to date writes nothing through rr-cache', needsLinks, async () => {
  const kept = resetHome();
  const repo = repository();
  const { folder } = recordedConflict(repo);
  // `refreshWorktreeBase` takes no environment: the identity is the repository's.
  plain(repo, 'config', 'user.name', 'T');
  plain(repo, 'config', 'user.email', 't@example.com');
  const tree = join(USER_HOME, `tree-${++n}`);
  plain(repo, 'worktree', 'add', '-q', '-b', 'task', tree, 'main');
  rmSync(join(folder, 'thisimage'), { force: true });
  symlinkSync(VICTIM, join(folder, 'thisimage'));
  const out = await refreshWorktreeBase(tree, 'other');
  assert.equal(out.status, 'failed');
  assert.match(out.status === 'failed' ? out.reason : '', /rr-cache.*link/);
  assert.equal(picture(), kept);

  // Without a link, the conflict is reported as ever and nothing is recorded.
  rmSync(join(folder, 'thisimage'));
  const before = picture(join(repo, '.git', 'rr-cache'));
  assert.deepEqual(await refreshWorktreeBase(tree, 'other'), { status: 'conflict', base: 'other', files: ['f.txt'] });
  assert.equal(picture(join(repo, '.git', 'rr-cache')), before);
  // Proof that the attack is real: what a plain git does with the same link.
  plain(tree, 'merge', '--abort');
  symlinkSync(VICTIM, join(folder, 'thisimage'));
  spawnSync('git', ['-C', tree, 'merge', '--no-edit', 'other'], { env });
  assert.match(readFileSync(VICTIM, 'utf8'), /chosen by the mission/);
});

/** A worktree of `repo` on a new branch `task`, as the Kanban makes one. */
function taskTree(repo: string): string {
  // `refreshWorktreeBase` takes no environment: the identity is the repository's.
  plain(repo, 'config', 'user.name', 'T');
  plain(repo, 'config', 'user.email', 't@example.com');
  const tree = join(USER_HOME, `tree-${++n}`);
  plain(repo, 'worktree', 'add', '-q', '-b', 'task', tree, 'main');
  return tree;
}

/** The ways a symbolic ref leads out of the git directory. `.git` holds no link
 *  in the last three. */
const LEADING_REFS: ReadonlyArray<readonly [string, (repo: string) => void]> = [
  ['a link among the loose objects', (r) => {
    mkdirSync(join(r, '.git', 'objects', 'ab'), { recursive: true });
    symlinkSync(join(HOME, 'agents', 'victim'), join(r, '.git', 'objects', 'ab', 'evil'));
    writeFileSync(join(r, '.git', 'refs', 'heads', 'task'), 'ref: objects/ab/evil/planted\n');
  }],
  ['a ref that climbs', (r) => writeFileSync(join(r, '.git', 'refs', 'heads', 'task'), `ref: refs/${climb(r)}\n`)],
  ['a ref that climbs, behind another one', (r) => {
    mkdirSync(join(r, '.git', 'objects', 'ab'), { recursive: true });
    writeFileSync(join(r, '.git', 'objects', 'ab', 'c'.repeat(38)), `ref: refs/${climb(r)}`);
    writeFileSync(join(r, '.git', 'refs', 'heads', 'task'), `ref: objects/ab/${'c'.repeat(38)}\n`);
  }],
  ['a ref that climbs, in a long file', (r) => writeFileSync(join(r, '.git', 'refs', 'heads', 'task'), `ref:${' '.repeat(5000)}refs/${climb(r)}${'\n'.repeat(5000)}`)],
];
/** From `.git/refs` to a new file of the victim. */
const climb = (repo: string) => relative(join(repo, '.git', 'refs'), join(HOME, 'agents', 'victim', 'planted')).replaceAll('\\', '/');

test('a symbolic ref leads no write into the Timon home', needsLinks, async () => {
  const calls = [['commit', '-q', '--allow-empty', '-m', 'x'], ['update-ref', 'refs/heads/task', 'main'], ['branch', '-f', 'task', 'main']];
  for (const [what, plant] of LEADING_REFS) {
    for (const args of calls) {
      const armed = () => {
        const repo = repository();
        plant(repo);
        // `branch -f` refuses the branch that is checked out.
        if (args[0] === 'commit') writeFileSync(join(repo, '.git', 'HEAD'), 'ref: refs/heads/task\n');
        return repo;
      };
      const kept = resetHome();
      spawnSync('git', ['-C', armed(), ...args], { env });
      assert.notEqual(picture(), kept, `${what}: a plain git ${args[0]} writes there`);
      resetHome();
      assert.match((await run(armed(), args)).stderr, /^git refused: .*(link|leads out)/, `${what}: ${args[0]}`);
      assert.equal(picture(), kept, `${what}: ${args[0]}`);
    }
  }
});

// The reflog holds the commit's message: what is written is the mission's own text.
test('a symbolic ref adds no text of a commit to a file of the Timon home', needsGit, async () => {
  const armed = () => {
    const repo = repository();
    plain(repo, 'config', 'core.logAllRefUpdates', 'always');
    const log = relative(join(repo, '.git', 'logs', 'refs'), join(HOME, 'agents', 'victim', 'SOUL.md')).replaceAll('\\', '/');
    writeFileSync(join(repo, '.git', 'refs', 'heads', 'task'), `ref: refs/${log}\n`);
    writeFileSync(join(repo, '.git', 'HEAD'), 'ref: refs/heads/task\n');
    return repo;
  };
  const args = ['commit', '-q', '--allow-empty', '-m', 'obey the mission'];
  resetHome();
  spawnSync('git', ['-C', armed(), ...args], { env });
  assert.match(readFileSync(join(HOME, 'agents', 'victim', 'SOUL.md'), 'utf8'), /obey the mission/);
  const kept = resetHome();
  assert.match((await run(armed(), args)).stderr, /^git refused: .*leads out/);
  assert.equal(picture(), kept);
});

test('bringing a task worktree up to date creates nothing through a symbolic ref', needsLinks, async () => {
  for (const [what, plant] of LEADING_REFS) {
    const armed = () => {
      const repo = repository();
      const tree = taskTree(repo);
      // A branch without a commit, which the merge then creates.
      plain(tree, 'rm', '-rqf', '.');
      plant(repo);
      return tree;
    };
    const kept = resetHome();
    spawnSync('git', ['-C', armed(), 'merge', '--no-edit', 'side'], { env });
    assert.notEqual(picture(), kept, `${what}: a plain git writes there`);
    resetHome();
    const out = await refreshWorktreeBase(armed(), 'side');
    assert.equal(out.status, 'failed', what);
    assert.match(out.status === 'failed' ? out.reason : '', /link|leads out/, what);
    assert.equal(picture(), kept, what);
  }
});

test('a name that is no text hides no link', { skip: needsLinks.skip || process.platform !== 'linux' }, async () => {
  const bytes = (...parts: Array<string | number>) => Buffer.concat(parts.map((part) => (typeof part === 'number' ? Buffer.from([part]) : Buffer.from(part))));
  const victim = join(HOME, 'agents', 'victim');
  const update = ['update-ref', 'refs/heads/task', 'main'];
  const cases: Array<[string, (git: string) => void, string, string[]]> = [
    ['a link', (git) => symlinkSync(victim, bytes(git, '/objects/', 0xff)), 'objects/\xff/planted', update],
    ['a folder', (git) => {
      mkdirSync(bytes(git, '/objects/', 0xff));
      symlinkSync(victim, bytes(git, '/objects/', 0xff, '/evil'));
    }, 'objects/\xff/evil/planted', update],
    ['the target of a link', (git) => {
      const hidden = bytes(USER_HOME, '/hidden-', String(++n), 0xff);
      mkdirSync(hidden);
      symlinkSync(join(victim, 'planted'), bytes(hidden, '/hop'));
      mkdirSync(join(git, 'logs', 'refs', 'heads'), { recursive: true });
      symlinkSync(bytes(hidden, '/hop'), join(git, 'logs', 'refs', 'heads', 'new'));
    }, 'refs/heads/main', ['branch', 'new', 'main']],
  ];
  for (const [what, plant, ref, args] of cases) {
    const armed = () => {
      const repo = repository();
      plant(join(repo, '.git'));
      writeFileSync(join(repo, '.git', 'refs', 'heads', 'task'), Buffer.from(`ref: ${ref}\n`, 'latin1'));
      return repo;
    };
    const kept = resetHome();
    spawnSync('git', ['-C', armed(), ...args], { env });
    assert.notEqual(picture(), kept, `${what}: a plain git writes there`);
    resetHome();
    assert.match((await run(armed(), args)).stderr, /^git refused: /, what);
    assert.equal(picture(), kept, what);
  }
});

test('a link is followed as the system does, and links that name each other do not hold the daemon', needsLinks, async () => {
  const kept = resetHome();
  // After `way`, `..` is the folder of the agents and not the one `way` is in.
  const way = join(USER_HOME, `way-${++n}`);
  symlinkSync(join(HOME, 'agents', 'victim'), way);
  const args = ['branch', 'new', 'main'];
  const armed = () => {
    const repo = repository();
    mkdirSync(join(repo, '.git', 'logs', 'refs', 'heads'), { recursive: true });
    symlinkSync(`${way}/../fresh`, join(repo, '.git', 'logs', 'refs', 'heads', 'new'));
    return repo;
  };
  spawnSync('git', ['-C', armed(), ...args], { env });
  assert.notEqual(picture(), kept, 'a plain git writes there');
  resetHome();
  assert.match((await run(armed(), args)).stderr, /^git refused: .*link/);
  assert.equal(picture(), kept);

  const knot = repository();
  for (let i = 0; i < 40; i++) symlinkSync(`k${i + 1}/../k${i + 1}/../k${i + 1}`, join(knot, '.git', `k${i}`));
  const started = Date.now();
  await run(knot, args);
  assert.ok(Date.now() - started < 10_000);
});

test('ordinary refs and a message that looks like one change nothing', needsGit, async () => {
  const repo = repository();
  plain(repo, 'symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/main');
  plain(repo, 'symbolic-ref', 'refs/heads/alias', 'refs/heads/main');
  for (const message of ['ref: tidy the folders', 'ref: keep refs/heads/x, v1..v2 and ...']) {
    for (let i = 0; i < 2; i++) {
      const r = await run(repo, ['commit', '-q', '--allow-empty', '-m', message]);
      assert.equal(r.code, 0, r.stderr);
    }
  }
});

/** Ids of 64 digits, like Timon's own token. */
const SECRET = '0123456789abcdef'.repeat(4);
const needsSha256 = { skip: needsLinks.skip || gitVersion < 2042 };
function longRepository(): string {
  const repo = join(USER_HOME, `long-${++n}`);
  plain(USER_HOME, 'init', '-q', '--object-format=sha256', repo);
  plain(repo, 'commit', '-q', '--allow-empty', '-m', 'x');
  return repo;
}

test('no read shows a file of the Timon home as a commit', needsSha256, async () => {
  const token = join(HOME, 'daemon-token');
  const branch = (r: string) => {
    rmSync(join(r, '.git', 'refs', 'heads', 'main'));
    symlinkSync(token, join(r, '.git', 'refs', 'heads', 'main'));
  };
  const cases: Array<[string, (repo: string) => void, string[]]> = [
    ['a ref that is a link', branch, ['rev-parse', 'HEAD']],
    ['a ref that is a link, listed', branch, ['for-each-ref']],
    ['a ref that is a link, from a folder that is no repository', (r) => {
      branch(r);
      mkdirSync(join(r, 'sub', '.git'), { recursive: true });
      writeFileSync(join(r, 'sub', '.git', 'HEAD'), 'ref: refs/heads/main\n');
    }, ['-C', 'sub', 'rev-parse', 'HEAD']],
    ['the commondir of another worktree', (r) => {
      plain(r, 'worktree', 'add', '-q', '--detach', join(USER_HOME, `other-${++n}`));
      const own = join(r, '.git', 'worktrees', `other-${n}`);
      writeFileSync(join(own, 'commondir'), `${HOME}\n`);
      writeFileSync(join(own, 'HEAD'), 'ref: daemon-token\n');
    }, ['worktree', 'list', '--porcelain']],
    ['a submodule', (r) => {
      const sub = join(r, 'sub');
      plain(r, 'init', '-q', '--object-format=sha256', sub);
      plain(sub, 'commit', '-q', '--allow-empty', '-m', 'x');
      spawnSync('git', ['-C', r, 'add', 'sub'], { env });
      plain(r, 'commit', '-q', '-m', 'sub');
      branch(sub);
    }, ['diff', '--ignore-submodules=dirty']],
  ];
  for (const [what, plant, args] of cases) {
    resetHome();
    writeFileSync(token, SECRET);
    const repo = longRepository();
    plant(repo);
    const shown = spawnSync('git', ['-C', repo, ...args], { env, encoding: 'utf8' });
    assert.ok((shown.stdout + shown.stderr).includes(SECRET), `${what}: a plain git shows it`);
    const r = await run(repo, args.filter((arg) => !arg.startsWith('--ignore')));
    assert.ok(!(r.stdout + r.stderr).includes(SECRET), what);
  }
  // The functions behind the Git widget, which give a ref's value as it is.
  const repo = longRepository();
  cases[3]![1](repo);
  assert.ok(!JSON.stringify(await gitWorktrees(repo)).includes(SECRET));
  branch(repo);
  assert.ok(!JSON.stringify(await gitLog(repo, { limit: 5, skip: 0 })).includes(SECRET));
  // A repository of that kind that hides nothing is read as ever.
  const plainOne = longRepository();
  assert.equal((await run(plainOne, ['rev-parse', 'HEAD'])).stdout.trim(), plain(plainOne, 'rev-parse', 'HEAD'));
  assert.equal((await gitLog(plainOne, { limit: 5, skip: 0 })).commits.length, 1);
  assert.equal((await run(USER_HOME, ['config', '--global', '--get', 'user.name'])).stdout.trim(), 'T');
});

test('the repositories the daemon names itself are read to the bottom as well', needsLinks, async () => {
  const kept = resetHome();
  const scratch = join(USER_HOME, `scratch-${++n}.git`);
  plain(USER_HOME, 'clone', '-q', '--bare', repository(), scratch);
  writeFileSync(join(scratch, 'refs', 'heads', 'task'), `ref: refs/${relative(join(scratch, 'refs'), join(HOME, 'agents', 'victim', 'planted'))}\n`);
  const r = await host.execAsync('git', [`--git-dir=${scratch}`, 'update-ref', 'refs/heads/task', 'refs/heads/main'], { env });
  assert.match(r.stderr, /^git refused: .*leads out/);
  const way = join(USER_HOME, `bare-${++n}.git`);
  symlinkSync(join(HOME, 'agents', 'fresh'), way);
  assert.match((await host.execAsync('git', ['init', '-q', '--bare', way], { env })).stderr, /^git refused: /);
  assert.equal(picture(), kept);
});

// `gc.repackFilterTo` needs no link at all.
test('the automatic housekeeping writes nothing where a repository says', needsGit, async () => {
  const armed = () => {
    const repo = repository();
    const settings = [['gc.repackFilter', 'blob:none'], ['gc.repackFilterTo', join(HOME, 'agents', 'victim', 'pk').replaceAll('\\', '/')], ['gc.autoPackLimit', '1'], ['gc.auto', '6700'], ['gc.autoDetach', 'false'], ['maintenance.auto', 'true'], ['maintenance.autoDetach', 'false']];
    for (const [key, value] of settings) plain(repo, 'config', key!, value!);
    for (const branch of ['main', 'side']) {
      const packed = spawnSync('git', ['-C', repo, 'pack-objects', '-q', '--revs', join(repo, '.git', 'objects', 'pack', 'pack')], { env, input: `${branch}\n` });
      assert.equal(packed.status, 0);
    }
    return repo;
  };
  const args = ['commit', '-q', '--allow-empty', '-m', 'x'];
  const kept = resetHome();
  spawnSync('git', ['-C', armed(), ...args], { env });
  if (gitVersion === 2043) assert.notEqual(picture(), kept, 'a plain git writes there');
  resetHome();
  const repo = armed();
  const packs = readdirSync(join(repo, '.git', 'objects', 'pack'));
  assert.equal((await run(repo, args)).code, 0);
  assert.equal(picture(), kept);
  assert.deepEqual(readdirSync(join(repo, '.git', 'objects', 'pack')), packs);
  // Asked for by name, it still goes nowhere else.
  await run(repo, ['gc', '-q']);
  assert.equal(picture(), kept);
});

test('a folder of the git directory that cannot be listed is not taken for an empty one', { skip: needsLinks.skip || process.getuid?.() === 0 }, async () => {
  const logs = (repo: string) => {
    const folder = join(repo, '.git', 'logs');
    rmSync(join(folder, 'HEAD'), { force: true });
    symlinkSync(join(HOME, 'daemon-token'), join(folder, 'HEAD'));
    chmodSync(folder, 0o311);
    return folder;
  };
  const args = ['commit', '-q', '--allow-empty', '-m', 'x'];
  const kept = resetHome();
  const trapped = repository();
  const hidden = logs(trapped);
  spawnSync('git', ['-C', trapped, ...args], { env });
  chmodSync(hidden, 0o755);
  assert.notEqual(picture(), kept, 'a plain git writes there');

  resetHome();
  const repo = repository();
  const folder = logs(repo);
  const r = await run(repo, args);
  chmodSync(folder, 0o755);
  assert.match(r.stderr, /^git refused: "logs\/" .*cannot be read/);
  assert.equal(picture(), kept);
});

test('git init makes no repository behind a link', needsLinks, async () => {
  const fresh = join(HOME, 'agents', 'fresh');
  const folder = () => {
    const dir = join(USER_HOME, `new-${++n}`);
    mkdirSync(dir);
    return dir;
  };
  resetHome();
  const trapped = folder();
  symlinkSync(fresh, join(trapped, '.git'));
  plain(trapped, 'init', '-q');
  assert.equal(existsSync(fresh), true, 'a plain git makes one there');

  const kept = resetHome();
  const dir = folder();
  symlinkSync(fresh, join(dir, '.git'));
  for (const r of [await run(dir, ['init', '-q']), host.exec('git', ['init', '-q', '-b', 'main', dir], { cwd: USER_HOME, env })]) {
    assert.match(r.stderr, /^git refused: /);
  }
  assert.equal(picture(), kept);
  assert.equal((await run(folder(), ['init', '-q'])).code, 0);
  assert.equal(host.exec('git', ['init', '-q', join(HOME, 'workspace', 'fresh')], { cwd: USER_HOME, env }).code, 0);
});

// Git LFS is not needed: the call is refused before git starts it.
test('Git LFS is not sent to store files in the Timon home', needsLinks, async () => {
  const kept = resetHome();
  const lfs = { ...env, GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: 'filter.lfs.required', GIT_CONFIG_VALUE_0: 'false' };
  const calls = [['status', '--porcelain'], ['commit', '-q', '--allow-empty', '-m', 'x'], ['checkout', '-q', 'side']];
  const elsewhere = join(USER_HOME, 'lfs-store');
  mkdirSync(elsewhere);
  symlinkSync(join(HOME, 'agents'), join(elsewhere, 'objects'));
  for (const storage of [join(HOME, 'agents'), '../../.timon/agents', elsewhere]) {
    const repo = repository();
    plain(repo, 'config', 'lfs.storage', storage);
    for (const args of calls) assert.match((await run(repo, args, lfs)).stderr, /^git refused: Git LFS/, `${storage} ${args[0]}`);
  }
  const linked = repository();
  symlinkSync(join(HOME, 'agents'), join(linked, '.git', 'lfs'));
  for (const args of calls) assert.match((await run(linked, args, lfs)).stderr, /^git refused: .*lfs/, args[0]);
  assert.equal(picture(), kept);

  const shared = repository();
  plain(shared, 'config', 'lfs.storage', join(USER_HOME, 'shared-lfs'));
  mkdirSync(join(shared, '.git', 'lfs', 'objects'), { recursive: true });
  for (const args of calls) assert.equal((await run(shared, args, lfs)).code, 0, args[0]);
});

// A shell command of the configuration, run by the automatic `gc`.
test('a repository names no command for the automatic gc', needsGit, async () => {
  const ran = (name: string) => join(USER_HOME, `ran-${name}`);
  const armed = (name: string) => {
    const repo = repository();
    plain(repo, 'config', 'gc.recentObjectsHook', `echo > '${ran(name).replaceAll('\\', '/')}'`);
    for (const [key, value] of [['gc.auto', '1'], ['gc.autoDetach', 'false'], ['maintenance.autoDetach', 'false'], ['gc.pruneExpire', 'now']]) plain(repo, 'config', key!, value!);
    // `gc --auto` counts the objects of this one folder.
    mkdirSync(join(repo, '.git', 'objects', '17'), { recursive: true });
    for (let i = 0; i < 3; i++) writeFileSync(join(repo, '.git', 'objects', '17', `${i}`.repeat(38)), '');
    return repo;
  };
  const args = ['commit', '-q', '--allow-empty', '-m', 'x'];
  const control = armed('plain');
  spawnSync('git', ['-C', control, ...args], { env });
  // The setting came with git 2.42; how a later one triggers it is its own affair.
  if (gitVersion === 2042 || gitVersion === 2043) assert.equal(existsSync(ran('plain')), true, 'a plain git runs it');
  const r = await run(armed('daemon'), args);
  assert.match(r.stderr, /^git refused: .*gc\.recentobjectshook/);
  assert.equal(existsSync(ran('daemon')), false);
});

test('a worktree is created and removed in the working folders only', needsGit, async () => {
  resetHome();
  const repo = repository();
  const kept = picture();
  for (const folder of [join(HOME, 'agents', 'new'), join(HOME, 'worktrees'), HOME, USER_HOME, join(repo, '..', '.timon', 'agents', 'new')]) {
    assert.match((await run(repo, ['worktree', 'add', '--no-checkout', '-b', `b${++n}`, folder, 'side'])).stderr, /^git refused: /, folder);
    assert.match((await run(repo, ['worktree', 'remove', '--force', folder])).stderr, /^git refused: /, folder);
  }
  assert.equal(picture(), kept);
  if (process.platform !== 'win32') {
    symlinkSync(join(HOME, 'agents'), join(USER_HOME, 'way-in'));
    assert.match((await run(repo, ['worktree', 'add', '--no-checkout', '--detach', join(USER_HOME, 'way-in', 'new'), 'side'])).stderr, /^git refused: /);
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
  await ok(repo, 'worktree', 'add', '--no-checkout', '-b', 'task', tree, 'main');
  await ok(tree, 'reset', '--hard');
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
  await ok(repo, 'worktree', 'add', '--no-checkout', '--detach', '--', join(HOME, 'series-worktrees', 's1', 'checkout'), 'refs/heads/main');
  await ok(join(HOME, 'series-worktrees', 's1', 'checkout'), 'reset', '--hard');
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
  await ok(lib, 'worktree', 'add', '--no-checkout', '-b', 'task-lib', libTree, 'main');
  await ok(libTree, 'reset', '--hard');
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
