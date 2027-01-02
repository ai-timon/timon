/**
 * Comparing models that do the work: one copy of the project each, never the project itself.
 * Real repositories in temporary folders, real launches behind a recording host
 * (`tests/helpers/compare-models.ts`): no CLI runs, the test writes what a model would.
 */
import '../../test-home.js';
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const {
  AGENT, PAIRS, answer, asThePerson, call, compare, conversation, launches, launchOf, other, owner,
} = await import('../../../tests/helpers/compare-models.js');
const { waitUntil } = await import('../../../tests/helpers/wait-until.js');
const { dbApi } = await import('../../db.js');
const agent = await import('../../agent.js');
const { backendNames } = await import('../../backends/index.js');
const { gitWritableRoots } = await import('../../backends/provider-git.js');
const { compareCopyBranch, compareCopyName } = await import('../../compare-missions.js');
const { forgetProjectRoots, outsideProjectPaths } = await import('../../cross-project-writes.js');
const { getHost } = await import('../../host/index.js');
const { missionPermissionState } = await import('../../mission-permission-mode.js');
const { listPending, resolvePermission } = await import('../../permissions.js');
const { writeMeta } = await import('../../projects.js');
const { comparedWorkRefusal } = await import('../../read-only-mission.js');
const { setSetting } = await import('../../settings.js');
const { RESTRICTED } = await import('../../users/privileged-overrides.js');
const { WORKTREES_ROOT, createWorktree } = await import('../../worktree.js');
const { reconcileStaleWorktrees } = await import('../../worktree-gc.js');

type Changes = {
  files: { path: string; status: string; added: number | null; removed: number | null }[]; total: number; truncated: boolean;
} | null;
type WorkComparison = {
  group: string; mode: string; message: string; code?: string;
  candidates: { mission_id: string; backend: string; model: string; state: string; changes?: Changes }[];
};
type Availability = { work: { available: boolean; backends: string[]; reason: { code: string; error: string } | null } };

const ROOT = realpathSync.native(mkdtempSync(join(tmpdir(), 'timon-compare-work-')));
after(() => rmSync(ROOT, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }));

const git = (cwd: string, ...args: string[]): string => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();

/** Makes `cwd` the folder of the agent the conversations belong to. */
function workIn(cwd: string): void {
  agent.upsertAgent({
    name: AGENT,
    system_prompt: 'Test agent.',
    config: {
      backend: 'claude', cwd, skills: [], mcp_servers: ['timon'], memory_scope: 'NONE',
      permission_mode: 'bypassPermissions', allowed_tools: ['Bash', 'Write', 'Edit'],
    },
  });
}

/** A project with a package whose dependencies are installed and ignored by git. */
function project(): string {
  const repo = join(ROOT, randomUUID());
  mkdirSync(join(repo, 'src'), { recursive: true });
  mkdirSync(join(repo, 'pkg', 'node_modules', 'dep'), { recursive: true });
  git(repo, 'init', '-q', '-b', 'main');
  for (const [key, value] of [['user.email', 't@example.test'], ['user.name', 'T'], ['core.autocrlf', 'false'], ['commit.gpgsign', 'false']] as const) {
    git(repo, 'config', key, value);
  }
  writeFileSync(join(repo, '.gitignore'), 'node_modules\n*.log\n');
  writeFileSync(join(repo, 'README.md'), 'one\ntwo\n');
  writeFileSync(join(repo, 'src', 'app.txt'), 'app\n');
  writeFileSync(join(repo, 'src', 'old.txt'), 'a\nb\nc\n');
  writeFileSync(join(repo, 'pkg', 'package.json'), '{}\n');
  writeFileSync(join(repo, 'pkg', 'node_modules', 'dep', 'index.js'), 'dep\n');
  git(repo, 'add', '.');
  git(repo, 'commit', '-q', '-m', 'one');
  workIn(repo);
  return repo;
}

/** Every file of the project with its bytes, and what git says of it. */
function snapshot(repo: string): Record<string, string> {
  const files: Record<string, string> = { HEAD: git(repo, 'rev-parse', 'HEAD', 'main'), status: git(repo, 'status', '--porcelain') };
  for (const entry of readdirSync(repo, { recursive: true, withFileTypes: true })) {
    const path = join(entry.parentPath, entry.name);
    if (entry.isFile() && !path.startsWith(join(repo, '.git') + (path[repo.length] ?? ''))) files[path] = readFileSync(path, 'base64');
  }
  return files;
}

const copyOf = (missionId: string): string => join(WORKTREES_ROOT, compareCopyName(missionId));
const compareWork = (id: string, models: unknown = PAIRS, message = 'Rename the app.') =>
  call<WorkComparison>('POST', `/api/missions/${id}/compare`, { message, models, mode: 'work' });
const detail = async (origin: string, group: string) =>
  (await call<WorkComparison>('GET', `/api/missions/${origin}/compare/${group}`)).json;
const copiesLeft = (): string[] => (existsSync(WORKTREES_ROOT) ? readdirSync(WORKTREES_ROOT).filter((name) => name.startsWith('compare-')) : []);
const comparedRows = (origin: string): number => dbApi.listMissions(1000).filter((one) => one.forked_from === origin).length;
const branches = (repo: string): string => git(repo, 'branch', '--list', 'timon/compare/*');

/** A work comparison under way: the project, the conversation, the two models at work. */
async function underWay(models?: unknown) {
  const repo = project();
  const origin = conversation();
  const r = await compareWork(origin, models);
  assert.equal(r.status, 201, JSON.stringify(r.json));
  const ids = r.json.candidates.map((one) => one.mission_id) as [string, string];
  return { repo, origin, ids, group: r.json.group, json: r.json };
}

test('each model works in a copy of its own, on its own branch, from the last commit, and edits without bypassing permissions', async () => {
  const { repo, ids, json } = await underWay();
  assert.equal(json.mode, 'work');
  const prompts = new Set<string>();
  for (const id of ids) {
    const { opts, args, config, token } = launchOf(id);
    const row = dbApi.getMission(id)!;
    assert.equal(row.cwd_override, copyOf(id));
    assert.equal(opts.cfg.cwd, copyOf(id));
    assert.equal(git(copyOf(id), 'rev-parse', '--abbrev-ref', 'HEAD'), compareCopyBranch(id));
    assert.equal(git(copyOf(id), 'rev-parse', 'HEAD'), git(repo, 'rev-parse', 'main'));
    assert.equal(opts.cfg.permission_mode, 'acceptEdits');
    assert.equal(opts.readOnlyTools, undefined, 'not a read-only mission');
    assert.deepEqual(opts.cfg.allowed_tools ?? [], [], 'the agent\'s grants stay behind');
    assert.deepEqual(opts.cfg.mcp_servers ?? [], []);
    assert.equal(opts.extraDirs, undefined);
    assert.doesNotMatch(`${args.join(' ')}\n${config}`, /bypassPermissions|danger-full-access|yolo/i);
    // The project in writing would undo the copy: no git directory of it is opened either.
    assert.deepEqual(gitWritableRoots(copyOf(id)), []);
    assert.deepEqual(agent.missionWriteScope(id)?.projects, []);
    if (opts.timonMcp === false) assert.ok(!token, 'nothing to reach the board with');
    else assert.ok(opts.cfg.disallowed_tools?.includes('mcp__timon'));
    prompts.add(opts.message);
  }
  assert.equal(prompts.size, 1, 'the same request and the same context for both');
  const [prompt] = [...prompts];
  assert.match(prompt!, /The plan is ready\.[\s\S]*Rename the app\.[\s\S]*Your copy of the project[\s\S]*node_modules[\s\S]*npm ci/);
  assert.equal(json.message, 'Rename the app.', 'the person reads their own words');
});

test('without a mode, or with `answer`, the models answer read-only and no copy is made', async () => {
  project();
  const before = copiesLeft();
  const plain = await compare(conversation());
  const named = await call<WorkComparison>('POST', `/api/missions/${conversation()}/compare`, { message: 'Why?', models: PAIRS, mode: 'answer' });
  for (const r of [plain, named]) {
    assert.equal(r.status, 201);
    const view = r.json as unknown as WorkComparison;
    assert.equal(view.mode, 'answer');
    for (const one of view.candidates) {
      assert.ok(!('changes' in one));
      assert.equal(launchOf(one.mission_id).opts.cfg.permission_mode, one.backend === 'claude' ? 'dontAsk' : 'plan');
    }
  }
  assert.deepEqual(copiesLeft(), before);
  assert.equal((await call('POST', `/api/missions/${conversation()}/compare`, { message: 'Why?', models: PAIRS, mode: 'other' })).json.code, 'invalid_body');
});

test('what a model changes stays in its copy: the project is intact to the byte, and the other model sees nothing', async () => {
  const repo = project();
  const before = snapshot(repo);
  const origin = conversation();
  const { json } = await compareWork(origin);
  const [one, two] = json.candidates.map((each) => each.mission_id) as [string, string];
  writeFileSync(join(copyOf(one), 'README.md'), 'one\nTWO\nthree\n');
  writeFileSync(join(copyOf(one), 'src', 'new file.txt'), 'x\ny');
  writeFileSync(join(copyOf(one), 'src', 'picture.bin'), Buffer.from([1, 0, 2]));
  writeFileSync(join(copyOf(one), 'noise.log'), 'ignored');
  rmSync(join(copyOf(one), 'src', 'old.txt'));
  writeFileSync(join(copyOf(two), 'src', 'app.txt'), 'other\n');
  git(copyOf(two), 'add', '.');
  git(copyOf(two), 'commit', '-q', '-m', 'committed all the same');

  assert.deepEqual(snapshot(repo), before);
  assert.equal(readFileSync(join(copyOf(two), 'README.md'), 'utf8'), 'one\ntwo\n');
  const [first, second] = (await detail(origin, json.group)).candidates;
  assert.deepEqual(first!.changes, {
    files: [
      { path: 'README.md', status: 'modified', added: 2, removed: 1 },
      { path: 'src/new file.txt', status: 'added', added: 2, removed: 0 },
      { path: 'src/old.txt', status: 'deleted', added: 0, removed: 3 },
      { path: 'src/picture.bin', status: 'added', added: null, removed: null },
    ],
    total: 4, truncated: false,
  });
  assert.deepEqual(second!.changes, {
    files: [{ path: 'src/app.txt', status: 'modified', added: 1, removed: 1 }], total: 1, truncated: false,
  });
});

test('a long list of changed files is cut, and says so', async () => {
  const { origin, ids, group } = await underWay();
  for (let i = 0; i < 205; i += 1) writeFileSync(join(copyOf(ids[0]), `f${i}.txt`), 'x\n');
  const { changes } = (await detail(origin, group)).candidates[0]!;
  assert.deepEqual([changes!.files.length, changes!.total, changes!.truncated], [200, 205, true]);
});

test('the work is refused before anything is created, each reason under its own code, and the conversation says it in advance', async () => {
  const launchedBefore = copiesLeft();
  const refused = async (code: string, status = 409): Promise<void> => {
    const origin = conversation();
    const r = await compareWork(origin);
    assert.deepEqual([r.status, r.json.code], [status, code]);
    assert.equal(comparedRows(origin), 0);
    const { work } = (await call<Availability>('GET', `/api/missions/${origin}/compare`)).json;
    assert.deepEqual([work.available, work.reason?.code], [false, code]);
  };
  const plain = join(ROOT, 'plain');
  mkdirSync(plain);
  workIn(plain);
  await refused('compare_work_no_git');
  git(plain, 'init', '-q');
  await refused('compare_work_no_git');

  const repo = project();
  writeFileSync(join(repo, 'draft.txt'), 'not committed');
  await refused('compare_work_unsaved');
  rmSync(join(repo, 'draft.txt'));

  setSetting('TIMON_DISK_MIN_FREE_MB', String(1024 ** 3));
  try {
    await refused('compare_work_disk');
  } finally {
    setSetting('TIMON_DISK_MIN_FREE_MB', '0');
  }

  const origin = conversation();
  const r = await compareWork(origin, [PAIRS[0], { backend: 'llmtr', model: 'x' }]);
  assert.deepEqual([r.status, r.json.code], [400, 'compare_work_backend_refused']);
  assert.equal(comparedRows(origin), 0);
  assert.equal(branches(repo), '');
  assert.equal(launches.length, 0);
  assert.deepEqual(copiesLeft(), launchedBefore);
  const { work } = (await call<Availability>('GET', `/api/missions/${origin}/compare`)).json;
  assert.deepEqual([work.available, work.reason], [true, null]);
  assert.deepEqual([...work.backends].sort(), backendNames().filter((name) => comparedWorkRefusal(name) === null).sort());
});

test('a backend does the work only where something keeps it in its copy', () => {
  for (const fenced of [true, false]) {
    assert.equal(comparedWorkRefusal('claude', fenced), null, 'it asks: the write guard holds it');
    assert.equal(comparedWorkRefusal('codex', fenced), null, 'its own sandbox holds it');
  }
  assert.equal(comparedWorkRefusal('grok', true), null);
  assert.match(comparedWorkRefusal('grok', false)!, /cannot be kept in its copy/);
  assert.match(comparedWorkRefusal('nobody')!, /not available/);
});

test('when a launch is refused on the way, nothing is left: no mission, no copy, no branch', async () => {
  const repo = project();
  const before = copiesLeft();
  const origin = conversation();
  const create = dbApi.createMission;
  let seen = 0;
  dbApi.createMission = ((...args: Parameters<typeof create>) => {
    seen += 1;
    if (seen === 2) throw new Error('no room for the second one');
    return create.apply(dbApi, args);
  }) as typeof create;
  try {
    const r = await compareWork(origin);
    assert.ok(r.status >= 400, JSON.stringify(r.json));
  } finally {
    dbApi.createMission = create;
  }
  assert.equal(seen, 2, 'the first one had started');
  assert.equal(comparedRows(origin), 0);
  assert.equal(branches(repo), '');
  assert.deepEqual(copiesLeft(), before);
  assert.equal(git(repo, 'worktree', 'list').split('\n').length, 1);
});

test('when a copy cannot be made, those already made are removed', async () => {
  const repo = project();
  const before = copiesLeft();
  const origin = conversation();
  const host = getHost();
  const spawn = host.spawn;
  let made = 0;
  host.spawn = ((cmd: string, args: string[], options: never) => {
    if (cmd === 'git' && args.includes('add')) made += 1;
    return spawn.call(host, cmd, made === 2 ? ['no-such-command'] : args, options);
  }) as typeof host.spawn;
  const r = await compareWork(origin).finally(() => { host.spawn = spawn; });
  assert.equal(made, 2, 'the first copy was made');
  assert.deepEqual([r.status, r.json.code], [500, 'compare_work_failed'], JSON.stringify(r.json));
  assert.equal(comparedRows(origin), 0);
  assert.equal(launches.length, 0);
  assert.equal(branches(repo), '');
  assert.deepEqual(copiesLeft(), before);
});

test('the cleanup of the worktrees leaves a copy as long as its mission exists, and deleting the mission removes it', async () => {
  const { repo, origin, ids, group } = await underWay();
  const [one, two] = ids;
  const before = snapshot(repo);
  const dependency = join(repo, 'pkg', 'node_modules', 'dep', 'index.js');
  assert.ok(lstatSync(join(copyOf(one), 'pkg', 'node_modules')).isSymbolicLink(), 'linked, not copied');
  for (const id of ids) answer(id);
  writeFileSync(join(copyOf(one), 'README.md'), 'changed\n');
  // A copy whose mission never existed, as a daemon killed in between leaves it.
  const lost = randomUUID();
  await createWorktree(compareCopyName(lost), repo, 'main', compareCopyBranch(lost));
  const old = new Date(Date.now() - 24 * 3600_000);
  for (const id of [...ids, lost]) utimesSync(copyOf(id), old, old);

  setSetting('TIMON_WORKTREE_GC_ENABLED', 'true');
  try {
    await reconcileStaleWorktrees();
  } finally {
    setSetting('TIMON_WORKTREE_GC_ENABLED', 'false');
  }
  for (const id of ids) assert.ok(existsSync(join(copyOf(id), '.git')), 'kept, even with nothing changed in it');
  assert.ok(!existsSync(copyOf(lost)), 'nobody\'s copy is collected');

  await asThePerson(async () => {
    launchOf(two).child.kill();
    await waitUntil(() => !agent.isRunning(two), 'the candidate to end');
    const alone = await call<{ files_left: number }>('POST', `/api/missions/${two}/purge`, {});
    assert.equal(alone.status, 200, JSON.stringify(alone.json));
    assert.ok(!existsSync(copyOf(two)));
    assert.ok(existsSync(copyOf(one)), 'the other one stays');
    assert.equal((await detail(origin, group)).candidates.length, 1);

    const all = await call<{ files_left: number }>('POST', `/api/missions/${origin}/purge`, {});
    assert.deepEqual([all.status, all.json.files_left], [200, 0], JSON.stringify(all.json));
  });
  assert.ok(!existsSync(copyOf(one)));
  assert.equal(branches(repo), '');
  assert.equal(readFileSync(dependency, 'utf8'), 'dep\n', 'the link went, not the packages behind it');
  assert.deepEqual(snapshot(repo), before);
});

test('a request for permission reaches the person; an edit in the copy needs none, one outside is refused at once', async () => {
  const { repo, ids } = await underWay();
  writeMeta('acme', { cwd: repo });
  forgetProjectRoots();
  const ask = (tool_name: string, input: unknown) => call<{ behavior: string; message?: string }>('POST', '/api/permissions/request', {
    mission_id: ids[0], agent: AGENT, tool_name, input, tool_use_id: randomUUID(),
  });
  assert.equal((await ask('Edit', { file_path: join(copyOf(ids[0]), 'README.md') })).json.behavior, 'allow');
  // Its packages are links to those of the project: writing one would change the project.
  for (const file_path of [join(repo, 'README.md'), join(copyOf(ids[0]), 'pkg', 'node_modules', 'dep', 'index.js')]) {
    assert.equal((await ask('Edit', { file_path })).json.behavior, 'deny', file_path);
  }
  // The home of a test is in the temporary folder, which any mission may write: judged without it.
  const theirs = join(copyOf(ids[1]), 'README.md');
  const scope = agent.missionWriteScope(ids[0])!;
  assert.deepEqual(outsideProjectPaths(scope, [theirs], undefined, undefined, join(ROOT, 'no-temp')), [theirs]);

  const asked = ask('Bash', { command: 'npm test' });
  await waitUntil(() => listPending(ids[0]).length === 1, 'the card');
  const [card] = listPending(ids[0]);
  await resolvePermission(card!.id, { behavior: 'allow' });
  assert.equal((await asked).json.behavior, 'allow');
});

test('a restart loses neither the copy nor its state, and the model stays in it in the same mode', async () => {
  const { origin, ids, group } = await underWay([{ backend: 'claude', model: 'sonnet' }, { backend: 'claude', model: 'opus' }]);
  const [one] = ids;
  writeFileSync(join(copyOf(one), 'README.md'), 'changed\n');
  answer(one);
  agent.forgetRunningMissionsForTest();
  agent.sweepZombieMissions();
  const view = await detail(origin, group);
  assert.equal(view.mode, 'work');
  assert.deepEqual(view.candidates.map((each) => [each.state, each.changes?.total]), [['done', 1], ['failed', 0]]);

  assert.equal(missionPermissionState(one, RESTRICTED)?.switchable, false);
  dbApi.setMissionPermissionModeOverride(one, 'bypassPermissions');
  launches.length = 0;
  await agent.respawnWithResume(one, 'Go on.');
  assert.equal(launches[0]!.opts.cfg.permission_mode, 'acceptEdits');
  assert.equal(launches[0]!.opts.cfg.cwd, copyOf(one));
});

test('an agent working in a folder of the project works in the same folder of its copy', async () => {
  const repo = project();
  workIn(join(repo, 'src'));
  const origin = conversation();
  const { json } = await compareWork(origin);
  const id = json.candidates[0]!.mission_id;
  assert.equal(launchOf(id).opts.cfg.cwd, join(copyOf(id), 'src'));
});

test('the work of a model cannot be kept yet, and a comparison stays its owner\'s', async () => {
  const { origin, ids, group } = await underWay();
  answer(ids[0]);
  const keep = await call('POST', `/api/missions/${origin}/compare/${group}/keep`, { mission_id: ids[0] });
  assert.deepEqual([keep.status, keep.json.code], [409, 'compare_work_keep_unavailable']);
  const body = { message: 'Rename the app.', models: PAIRS, mode: 'work' };
  const before = copiesLeft();
  for (const [as, status] of [[null, 401], [other.id, 404]] as const) {
    assert.equal((await call('GET', `/api/missions/${origin}/compare`, undefined, as)).status, status);
    assert.equal((await call('GET', `/api/missions/${origin}/compare/${group}`, undefined, as)).status, status);
    assert.equal((await call('POST', `/api/missions/${origin}/compare`, body, as)).status, status);
  }
  assert.deepEqual(copiesLeft(), before);
  assert.equal(dbApi.getMission(ids[0])!.owner_user_id, owner.id);
});
