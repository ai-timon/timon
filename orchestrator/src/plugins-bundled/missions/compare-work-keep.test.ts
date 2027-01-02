/**
 * Keeping the work of a compared model, or throwing it away: its files arrive in the
 * project with its answer, or neither does, and nothing of the person's is ever lost.
 * Every refusal and every failure is checked against the project byte for byte, with
 * what git says of it.
 */
import '../../test-home.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import {
  chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, symlinkSync, writeFileSync,
} from 'node:fs';
import { join } from 'node:path';

const { answer, asThePerson, call, compare, conversation, launchOf, other } = await import('../../../tests/helpers/compare-models.js');
const { ROOT, branches, copyOf, detail, git, snapshot, underWay, workIn } = await import('../../../tests/helpers/compare-work.js');
type WorkComparison = import('../../../tests/helpers/compare-work.js').WorkComparison;
const { waitUntil } = await import('../../../tests/helpers/wait-until.js');
const agent = await import('../../agent.js');
const { applyWork, undoInterruptedKeeps } = await import('../../compare-apply.js');
const { compareWorkOf } = await import('../../compare-missions.js');
const { dbApi } = await import('../../db.js');
const { getHost, linkDirectory } = await import('../../host/index.js');
const { TIMON_HOME } = await import('../../paths.js');
const { setSetting } = await import('../../settings.js');
const { reconcileStaleWorktrees } = await import('../../worktree-gc.js');

const windows = process.platform === 'win32';
/** Spaces, and a letter git quotes when it prints it. */
const ACCENTED = 'new folder/new file \u00e9.txt';
const keep = (origin: string, group: string, missionId: string, as?: string | null) =>
  call<WorkComparison>('POST', `/api/missions/${origin}/compare/${group}/keep`, { mission_id: missionId }, as);
const discard = (origin: string, group: string, as?: string | null) =>
  call<WorkComparison>('POST', `/api/missions/${origin}/compare/${group}/discard`, undefined, as);
const thread = (origin: string) => dbApi.listEvents(origin).map(({ type, payload }) => `${type} ${payload}`);
const put = (root: string, path: string, content: string | Buffer): void => {
  mkdirSync(join(root, path, '..'), { recursive: true });
  writeFileSync(join(root, path), content);
};
const read = (root: string, path: string): string => readFileSync(join(root, path), 'utf8');
/** Folders Timon works in, which must be gone once a gesture is over. */
const undoFolders = (): string[] => {
  const root = join(TIMON_HOME, 'compare-undo');
  return existsSync(root) ? readdirSync(root) : [];
};

type Bench = Awaited<ReturnType<typeof underWay>>;
/** The first model finished, after `work` in its copy. */
async function worked(work: (copy: string, bench: Bench) => void): Promise<Bench> {
  const bench = await underWay();
  work(copyOf(bench.ids[0]), bench);
  answer(bench.ids[0], 'Done.');
  return bench;
}

/** Keeping the first model is refused, and nothing moved: the project, the conversation, the copies. */
async function keepRefused({ repo, origin, ids, group }: Bench, status: number, code: string) {
  const state = () => JSON.stringify([snapshot(repo), thread(origin), snapshotOfCopies(ids)]);
  const before = state();
  const r = await keep(origin, group, ids[0]);
  assert.deepEqual([r.status, r.json.code], [status, code], JSON.stringify(r.json));
  assert.equal(state(), before);
  assert.deepEqual(undoFolders(), []);
  const view = await detail(origin, group);
  assert.deepEqual([view.kept, view.applied, view.discarded], [null, null, false]);
  return r.json;
}
const snapshotOfCopies = (ids: readonly string[]) => ids.map((id) => (existsSync(copyOf(id)) ? git(copyOf(id), 'status', '--porcelain') : 'gone'));

/** Runs `run` while the git calls `match` picks go through `instead`. */
async function withGit<T>(
  match: (args: string[]) => boolean, instead: (real: () => Promise<{ code: number; stdout: string; stderr: string }>) => Promise<{ code: number; stdout: string; stderr: string }>,
  run: () => Promise<T>,
): Promise<T> {
  const host = getHost();
  const real = host.execAsync;
  host.execAsync = ((...call: Parameters<typeof real>) =>
    (call[0] === 'git' && match(call[1]) ? instead(() => real.apply(host, call)) : real.apply(host, call))) as typeof real;
  try { return await run(); } finally { host.execAsync = real; }
}
const writes = (args: string[]): boolean => args.includes('read-tree') && args.includes('-u') && !args.includes('-n');

test('the kept work arrives in the project, uncommitted, with its answer; then every copy goes', async () => {
  const bench = await worked((copy) => {
    writeFileSync(join(copy, 'README.md'), 'one\nTWO\n');
    git(copy, 'commit', '-q', '-a', '-m', 'committed by the model');
    put(copy, `src/${ACCENTED}`, 'x\n');
    put(copy, 'src/picture.bin', Buffer.from([1, 0, 2, 255]));
    put(copy, 'noise.log', 'ignored');
    rmSync(join(copy, 'src', 'old.txt'));
    // A folder becomes a file, and a file a folder.
    rmSync(join(copy, 'pkg', 'package.json'));
    rmSync(join(copy, 'src', 'app.txt'));
    put(copy, 'src/app.txt/inside.txt', 'in\n');
  });
  const { repo, origin, ids, group } = bench;
  put(copyOf(ids[1]), 'other.txt', 'not wanted');
  // Hooks of the person's would run on a checkout or an index written.
  for (const hook of ['post-checkout', 'post-index-change', 'pre-commit', 'post-merge', 'reference-transaction']) {
    writeFileSync(join(repo, '.git', 'hooks', hook), `#!/bin/sh\necho ran >> "${join(ROOT, 'hooked').replaceAll('\\', '/')}"\n`, { mode: 0o755 });
  }
  rmSync(join(ROOT, 'hooked'), { force: true });
  const before = snapshot(repo);
  rmSync(join(ROOT, 'hooked'), { force: true });
  const length = thread(origin).length;

  const r = await keep(origin, group, ids[0]);
  assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.ok(!existsSync(join(ROOT, 'hooked')), 'no hook ran');

  const after = snapshot(repo);
  for (const fact of ['HEAD', 'branch', 'index']) assert.equal(after[fact], before[fact], fact);
  assert.deepEqual(git(repo, '-c', 'core.quotepath=off', 'status', '--porcelain', '-uall').split('\n').map((line) => line.trim()).sort(), [
    `?? "src/${ACCENTED}"`,'?? src/app.txt/inside.txt', '?? src/picture.bin', 'D pkg/package.json', 'D src/app.txt', 'D src/old.txt',
    'M README.md',
  ].sort());
  assert.equal(read(repo, 'README.md'), 'one\nTWO\n');
  assert.equal(read(repo, `src/${ACCENTED}`), 'x\n');
  assert.deepEqual(readFileSync(join(repo, 'src', 'picture.bin')), Buffer.from([1, 0, 2, 255]));
  assert.ok(!existsSync(join(repo, 'noise.log')) && !existsSync(join(repo, 'other.txt')));
  assert.equal(read(repo, 'pkg/node_modules/dep/index.js'), 'dep\n', 'the packages behind the links of the copies');

  assert.deepEqual(thread(origin).slice(length).filter((line) => /^(user|assistant) /.test(line)).length, 2);
  assert.deepEqual([r.json.kept, r.json.applied, r.json.discarded], [ids[0], 7, true]);
  assert.deepEqual(r.json.candidates.map((one) => [one.copy, one.changes, one.state]), [[false, null, 'done'], [false, null, 'stopped']]);
  assert.equal(branches(repo), '');
  assert.equal(git(repo, 'worktree', 'list').split('\n').length, 1);
  assert.deepEqual(undoFolders(), []);
  assert.equal((await keep(origin, group, ids[0])).json.code, 'compare_already_kept');
  assert.equal((await discard(origin, group)).status, 200, 'nothing left to throw away is no error');
});

test('an executable file stays one, line endings and a name changed by its case alone follow the project', async () => {
  const bench = await worked((copy, { repo }) => {
    for (const root of [repo, copy]) git(root, 'config', 'core.autocrlf', 'true');
    writeFileSync(join(copy, 'src', 'app.txt'), 'app\r\nmore\r\n');
    git(copy, 'mv', 'README.md', 'readme.md');
    put(copy, 'run.sh', '#!/bin/sh\n');
    if (!windows) chmodSync(join(copy, 'run.sh'), 0o755);
  });
  const { repo, origin, ids, group } = bench;
  const r = await keep(origin, group, ids[0]);
  assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.equal(read(repo, 'src/app.txt'), 'app\r\nmore\r\n');
  assert.match(git(repo, 'diff', '--numstat', '--', 'src/app.txt'), /^1\t0\t/);
  assert.deepEqual(readdirSync(repo).filter((name) => /^readme/i.test(name)), ['readme.md']);
  if (!windows) assert.ok(statSync(join(repo, 'run.sh')).mode & 0o100);
});

test('a project that moved on is merged with the work, never with what else its branches hold', async () => {
  const bench = await worked((copy) => {
    writeFileSync(join(copy, 'src', 'old.txt'), 'a\nb\nc\nd by the model\n');
    put(copy, 'new.txt', 'new\n');
  });
  const { repo, origin, ids, group } = bench;
  // Another branch, without the commit the copies started from.
  git(repo, 'checkout', '-q', '--orphan', 'elsewhere');
  rmSync(join(repo, 'README.md'));
  writeFileSync(join(repo, 'src', 'old.txt'), 'a by me\nb\nc\n');
  git(repo, 'add', '-A');
  git(repo, 'commit', '-q', '-m', 'mine');
  const head = git(repo, 'rev-parse', 'HEAD');
  const r = await keep(origin, group, ids[0]);
  assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.equal(read(repo, 'src/old.txt'), 'a by me\nb\nc\nd by the model\n');
  assert.equal(git(repo, 'rev-parse', 'HEAD'), head);
  assert.equal(git(repo, 'status', '--porcelain'), 'M src/old.txt\n?? new.txt', 'README.md does not come back');
  assert.equal(r.json.applied, 2);
});

test('a conflict writes nothing, names the files and keeps the copies; solved, the same work can be kept', async () => {
  const bench = await worked((copy) => {
    writeFileSync(join(copy, 'README.md'), 'one\nTWO\n');
    rmSync(join(copy, 'src', 'old.txt'));
    put(copy, 'fine.txt', 'fine\n');
  });
  const { repo, origin, ids, group } = bench;
  writeFileSync(join(repo, 'README.md'), 'one\n2\n');
  writeFileSync(join(repo, 'src', 'old.txt'), 'a\nb\nmine\n');
  git(repo, 'commit', '-q', '-a', '-m', 'mine');
  const body = await keepRefused(bench, 409, 'compare_work_conflict');
  assert.deepEqual(body.files, ['README.md', 'src/old.txt']);
  git(repo, 'reset', '-q', '--hard', 'HEAD~1');
  assert.equal((await keep(origin, group, ids[0])).status, 200);
  assert.equal(read(repo, 'README.md'), 'one\nTWO\n');
});

test('nothing is written over what git does not hold: an unsaved file, an ignored one, one it was told to overlook', async () => {
  const bench = await worked((copy) => {
    writeFileSync(join(copy, 'README.md'), 'one\nTWO\n');
    put(copy, 'settings.local', 'from the model');
    put(copy, 'out/made.txt', 'from the model');
  });
  const { repo, origin, ids, group } = bench;
  for (const [path, content] of [['README.md', 'draft'], ['draft.txt', 'draft']] as const) {
    const was = existsSync(join(repo, path)) ? read(repo, path) : null;
    put(repo, path, content);
    await keepRefused(bench, 409, 'compare_work_unsaved');
    if (was === null) rmSync(join(repo, path)); else put(repo, path, was);
  }

  const conflictOn = async (...files: string[]) => assert.deepEqual((await keepRefused(bench, 409, 'compare_work_conflict')).files, files);
  // The copy shares what the project ignores: the model had to add them by force.
  git(copyOf(ids[0]), 'add', '-f', 'settings.local', 'out/made.txt');
  writeFileSync(join(repo, '.git', 'info', 'exclude'), 'settings.local\n/out\n');
  put(repo, 'settings.local', 'mine');
  await conflictOn('settings.local');
  rmSync(join(repo, 'settings.local'));
  put(repo, 'out', 'a file where a folder goes');
  await conflictOn('out/made.txt');
  rmSync(join(repo, 'out'));
  const outside = join(ROOT, randomUUID());
  mkdirSync(outside);
  linkDirectory(outside, join(repo, 'out'));
  await conflictOn('out/made.txt');
  assert.deepEqual(readdirSync(outside), [], 'the link is not followed');
  rmSync(join(repo, 'out'), { recursive: true });

  git(repo, 'update-index', '--skip-worktree', 'README.md');
  put(repo, 'README.md', 'my own version');
  await conflictOn('README.md');
  git(repo, 'update-index', '--no-skip-worktree', 'README.md');
  git(repo, 'checkout', '-q', '--', 'README.md');
  assert.equal((await keep(origin, group, ids[0])).status, 200);
});

const broad = (copy: string): void => {
  writeFileSync(join(copy, 'README.md'), 'one\nTWO\n');
  rmSync(join(copy, 'src', 'old.txt'));
  put(copy, 'deep/er/new.txt', 'new\n');
};

test('a write that fails, before, in the middle or once done, leaves the project as it was, and the work can still be kept', async () => {
  const bench = await worked(broad);
  const { repo, origin, ids, group } = bench;
  const failed = { code: 1, stdout: '', stderr: 'disk full' };
  await withGit(writes, async () => failed, () => keepRefused(bench, 500, 'compare_work_keep_failed'));
  await withGit(writes, async () => {
    rmSync(join(repo, 'src', 'old.txt'));
    writeFileSync(join(repo, 'README.md'), 'one\nT');
    put(repo, 'deep/er/new.txt', '');
    return failed;
  }, () => keepRefused(bench, 500, 'compare_work_keep_failed'));
  await withGit(writes, async (real) => { await real(); return failed; }, () => keepRefused(bench, 500, 'compare_work_keep_failed'));
  // Git says all went well, and it did not.
  await withGit(writes, async (real) => {
    const r = await real();
    writeFileSync(join(repo, 'src', 'old.txt'), 'a\nb\nc\n');
    return r;
  }, () => keepRefused(bench, 500, 'compare_work_keep_failed'));
  assert.equal((await keep(origin, group, ids[0])).status, 200);
  assert.equal(read(repo, 'deep/er/new.txt'), 'new\n');
});

test('when the answer cannot join the conversation, the files are put back', async () => {
  const bench = await worked(broad);
  const { repo, origin, ids, group } = bench;
  const clear = dbApi.clearMissionSession;
  let arrived = '';
  dbApi.clearMissionSession = () => { arrived = read(repo, 'README.md'); throw new Error('disk full'); };
  try {
    const before = JSON.stringify([snapshot(repo), thread(origin)]);
    assert.equal((await keep(origin, group, ids[0])).status, 500);
    assert.equal(arrived, 'one\nTWO\n', 'the files came first');
    assert.equal(JSON.stringify([snapshot(repo), thread(origin)]), before);
  } finally { dbApi.clearMissionSession = clear; }
  // A message that came while the files were being prepared: the conversation moved.
  await withGit(writes, async (real) => {
    dbApi.insertEvent(origin, 'user', { type: 'user', message: { role: 'user', content: 'Wait.' } });
    return real();
  }, async () => {
    const before = snapshot(repo);
    assert.equal((await keep(origin, group, ids[0])).json.code, 'compare_conversation_moved');
    assert.deepEqual(snapshot(repo), before);
  });
  const view = await detail(origin, group);
  assert.deepEqual(view.candidates.map((one) => one.copy), [true, true]);
  assert.equal(view.candidates[0]!.changes!.total, 3);
});

test('a gesture cut by the end of the daemon is undone at its next start, unless the answer had joined', async () => {
  const bench = await worked(broad);
  const { repo, ids } = bench;
  const before = snapshot(repo);
  const work = compareWorkOf(dbApi.getMission(ids[0])!)!;
  await applyWork(ids[0], work);
  assert.notDeepEqual(snapshot(repo), before);
  await undoInterruptedKeeps(() => false);
  assert.deepEqual(snapshot(repo), before);
  assert.deepEqual(undoFolders(), []);

  // A file the person changed since is put back too, and what they wrote is set aside.
  await applyWork(ids[0], work);
  writeFileSync(join(repo, 'README.md'), 'written since');
  await undoInterruptedKeeps(() => false);
  assert.deepEqual(snapshot(repo), before);
  const aside = join(TIMON_HOME, 'compare-set-aside');
  assert.deepEqual(readdirSync(aside).map((name) => read(aside, name)).filter((text) => text === 'written since').length, 1);

  await applyWork(ids[0], work);
  await undoInterruptedKeeps(() => true);
  assert.equal(read(repo, 'README.md'), 'one\nTWO\n');
  assert.deepEqual(undoFolders(), []);
});

test('a model that changed no file has its answer kept alone, whatever state the project is in', async () => {
  const bench = await worked(() => undefined);
  const { repo, origin, ids, group } = bench;
  put(repo, 'draft.txt', 'mine');
  const before = snapshot(repo);
  const r = await keep(origin, group, ids[0]);
  assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.deepEqual([r.json.kept, r.json.applied], [ids[0], 0]);
  assert.deepEqual(snapshot(repo), before);
  assert.deepEqual(r.json.candidates.map((one) => one.copy), [false, false]);
});

test('two results kept at once: one arrives, whole', async () => {
  const bench = await worked((copy) => put(copy, 'first.txt', '1'));
  const { repo, origin, ids, group } = bench;
  put(copyOf(ids[1]), 'second.txt', '2');
  dbApi.insertEvent(ids[1], 'assistant', { type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text: 'Done too.' }] } });
  dbApi.insertEvent(ids[1], 'result', { type: 'result', subtype: 'success', is_error: false });
  launchOf(ids[1]).child.kill();
  await waitUntil(() => !agent.isRunning(ids[1]), 'the second model to end');
  const both = await Promise.all([keep(origin, group, ids[0]), keep(origin, group, ids[1])]);
  assert.deepEqual(both.map((one) => one.status).sort(), [200, 409], JSON.stringify(both.map((one) => one.json)));
  const won = both[0]!.status === 200 ? 'first.txt' : 'second.txt';
  assert.equal(git(repo, 'status', '--porcelain'), `?? ${won}`);
  assert.equal(thread(origin).filter((line) => line.includes('timon_compare')).length, 1);
});

test('throwing away stops the models and removes every copy and branch; the answers stay readable, and it can be asked again', async () => {
  const bench = await worked((copy) => {
    put(copy, 'new.txt', 'new');
    git(copy, 'add', '.');
    git(copy, 'commit', '-q', '-m', 'kept by nobody');
  });
  const { repo, origin, ids, group } = bench;
  const before = JSON.stringify([snapshot(repo), thread(origin)]);
  assert.equal(agent.isRunning(ids[1]), true);
  for (let time = 0; time < 2; time += 1) {
    const r = await discard(origin, group);
    assert.equal(r.status, 200, JSON.stringify(r.json));
    assert.deepEqual([r.json.kept, r.json.applied, r.json.discarded], [null, null, true]);
    assert.deepEqual(r.json.candidates.map((one) => [one.copy, one.changes, one.state]), [[false, null, 'done'], [false, null, 'stopped']]);
  }
  assert.equal(ids.some((id) => agent.isRunning(id)), false);
  assert.equal(branches(repo), '');
  assert.equal(JSON.stringify([snapshot(repo), thread(origin)]), before);
  assert.match(thread(ids[0]).join('\n'), /Done\./);
  assert.equal((await keep(origin, group, ids[0])).json.code, 'compare_work_copy_gone');
});

test('a copy whose folder vanished is refused, and no other comparison is thrown away', async () => {
  const bench = await worked(broad);
  rmSync(join(copyOf(bench.ids[0]), 'pkg', 'node_modules'));
  rmSync(copyOf(bench.ids[0]), { recursive: true });
  await keepRefused(bench, 409, 'compare_work_copy_gone');

  const answered = await compare(conversation());
  const r = await discard(answered.json.mission_id, answered.json.group);
  assert.deepEqual([r.status, r.json.code], [409, 'compare_no_copies']);
  assert.ok(agent.isRunning(answered.json.candidates[0]!.mission_id), 'its models go on');
  assert.equal((await discard(bench.origin, randomUUID())).status, 404);
  assert.equal((await discard(bench.origin, answered.json.group)).status, 404);
});

test('a project that is no longer there receives nothing', async () => {
  const bench = await worked(broad);
  const moved = `${bench.repo}-moved`;
  renameSync(bench.repo, moved);
  // Something else in its place, with a git of its own.
  mkdirSync(bench.repo);
  git(bench.repo, 'init', '-q');
  const r = await keep(bench.origin, bench.group, bench.ids[0]);
  assert.equal(r.status, 409, JSON.stringify(r.json));
  assert.deepEqual(readdirSync(bench.repo), ['.git']);
});

test('a copy that cannot be removed does not undo what was kept, and goes at a later cleanup', async () => {
  const bench = await worked((copy) => put(copy, 'held/new.txt', 'new'));
  const { repo, origin, ids, group } = bench;
  const held = join(copyOf(ids[0]), 'held');
  // A terminal standing in it on Windows, a folder nobody may write elsewhere.
  const terminal = windows ? spawn(process.execPath, ['-e', 'console.log(1); setTimeout(() => {}, 60000)'], { cwd: held, stdio: ['ignore', 'pipe', 'ignore'] }) : null;
  if (terminal) await once(terminal.stdout!, 'data');
  else chmodSync(held, 0o500);
  const r = await keep(origin, group, ids[0]);
  assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.equal(read(repo, 'held/new.txt'), 'new');
  assert.deepEqual(r.json.candidates.map((one) => [one.copy, one.changes]), [[true, null], [false, null]]);

  if (terminal) { terminal.kill(); await once(terminal, 'exit'); } else chmodSync(held, 0o700);
  setSetting('TIMON_WORKTREE_GC_ENABLED', 'true');
  try { await reconcileStaleWorktrees(); } finally { setSetting('TIMON_WORKTREE_GC_ENABLED', 'false'); }
  assert.ok(!existsSync(copyOf(ids[0])));
  assert.equal(branches(repo), '');
});

test('removing a copy follows no link, committed or not; the packages and the folders behind them are intact', async () => {
  const outside = join(ROOT, randomUUID());
  put(outside, 'precious.txt', 'precious');
  const bench = await worked((copy) => {
    linkDirectory(outside, join(copy, 'loose.log'));
    linkDirectory(outside, join(copy, 'src', 'committed'));
    try { git(copy, 'add', '-A'); git(copy, 'commit', '-q', '-m', 'a link'); } catch { /* git may refuse a junction */ }
  });
  const { repo, origin, group, ids } = bench;
  const before = snapshot(repo);
  const body = await keepRefused(bench, 409, 'compare_work_not_a_file');
  assert.match(body.error!, /^src\/committed/);
  assert.equal((await discard(origin, group)).status, 200);
  assert.ok(ids.every((id) => !existsSync(copyOf(id))));
  assert.equal(read(outside, 'precious.txt'), 'precious');
  assert.deepEqual(snapshot(repo), before);
  assert.equal(read(repo, 'pkg/node_modules/dep/index.js'), 'dep\n');
});

test('a repository made inside a copy is not carried in silence, and its configuration never runs', async () => {
  const bench = await worked((copy) => {
    put(copy, 'inner/file.txt', 'x');
    git(join(copy, 'inner'), 'init', '-q');
    git(join(copy, 'inner'), 'config', 'core.fsmonitor', `echo ran > "${join(ROOT, 'ran').replaceAll('\\', '/')}"`);
  });
  const body = await keepRefused(bench, 409, 'compare_work_not_a_file');
  assert.match(body.error!, /^inner\//);
  assert.ok(!existsSync(join(ROOT, 'ran')));
});

test('a symbolic link that stays in the project arrives as a link', { skip: windows && 'needs a right Windows does not give' }, async () => {
  const bench = await worked((copy) => symlinkSync('app.txt', join(copy, 'src', 'same.txt')));
  assert.equal((await keep(bench.origin, bench.group, bench.ids[0])).status, 200);
  assert.equal(snapshot(bench.repo)[join(bench.repo, 'src', 'same.txt')], '-> app.txt');
});

test('a file open elsewhere on Windows stops the gesture, and the project is as it was', { skip: !windows && 'Windows locks open files' }, async () => {
  const bench = await worked(broad);
  const before = snapshot(bench.repo);
  for (const path of ['README.md', 'src\\old.txt']) {
    // Shared for reading, as an editor or a viewer does: it can be saved, not replaced nor deleted.
    const file = join(bench.repo, path);
    const holder = spawn('powershell.exe', ['-NoProfile', '-Command', `$f=[IO.File]::Open('${file}','Open','Read','Read'); 'open'; Start-Sleep 60`], { stdio: ['ignore', 'pipe', 'ignore'] });
    await once(holder.stdout!, 'data');
    const r = await keep(bench.origin, bench.group, bench.ids[0]);
    assert.deepEqual([r.status, r.json.code], [500, 'compare_work_keep_failed'], JSON.stringify(r.json));
    assert.deepEqual(snapshot(bench.repo), before);
    holder.kill();
    await once(holder, 'exit');
  }
  assert.equal((await keep(bench.origin, bench.group, bench.ids[0])).status, 200);
});

test('only who may keep an answer may keep or throw away work', async () => {
  const bench = await worked(broad);
  const { origin, group, ids } = bench;
  dbApi.addMissionShare(origin, other.id, dbApi.getMission(origin)!.owner_user_id!);
  for (const [as, status] of [[null, 401], [other.id, 404]] as const) {
    assert.equal((await keep(origin, group, ids[0], as)).status, status);
    assert.equal((await discard(origin, group, as)).status, status);
  }
  assert.ok(ids.every((id) => existsSync(copyOf(id))));
  assert.equal((await call('POST', `/api/missions/${origin}/compare/${group}/discard`, { mission_id: ids[0] })).json.code, 'invalid_body');
  // A candidate is no conversation: its own comparison is out of its reach.
  assert.equal((await discard(ids[0], group)).status, 404);
  // The project is where the copies were made, wherever the agent works by now.
  const elsewhere = join(ROOT, randomUUID());
  mkdirSync(elsewhere);
  workIn(elsewhere);
  assert.equal((await asThePerson(() => keep(origin, group, ids[0]))).status, 200);
  assert.deepEqual(readdirSync(elsewhere), []);
  assert.equal(read(bench.repo, 'README.md'), 'one\nTWO\n');
});
