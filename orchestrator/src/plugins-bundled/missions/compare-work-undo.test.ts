/**
 * The work of a compared model when the gesture fails, is cut, or throws it away: the
 * project and the conversation are as they were, and removing the copies reaches
 * nothing behind their links. What arrives when it goes well is in
 * `compare-work-keep.test.ts`.
 */
import '../../test-home.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { chmodSync, existsSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const { compare, conversation } = await import('../../../tests/helpers/compare-models.js');
const {
  ROOT, branches, broad, copyOf, detail, discard, git, keep, keepRefused, put, read, snapshot, thread, undoFolders, worked,
} = await import('../../../tests/helpers/compare-work.js');
const agent = await import('../../agent.js');
const { applyWork, undoInterruptedKeeps } = await import('../../compare-apply.js');
const { compareWorkOf } = await import('../../compare-missions.js');
const { dbApi } = await import('../../db.js');
const { getHost, linkDirectory } = await import('../../host/index.js');
const { TIMON_HOME } = await import('../../paths.js');
const { setSetting } = await import('../../settings.js');
const { reconcileStaleWorktrees } = await import('../../worktree-gc.js');

const windows = process.platform === 'win32';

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
