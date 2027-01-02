/**
 * Keeping the work of a compared model: its files arrive in the project with its
 * answer, or neither does, and nothing of the person's is ever lost. Every refusal is
 * checked against the project byte for byte, with what git says of it. Failures on the
 * way and copies thrown away are in `compare-work-undo.test.ts`.
 */
import '../../test-home.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import {
  chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, symlinkSync, writeFileSync,
} from 'node:fs';
import { join } from 'node:path';

const { asThePerson, call, launchOf, other } = await import('../../../tests/helpers/compare-models.js');
const {
  ROOT, branches, broad, copyOf, discard, git, keep, keepRefused, put, read, snapshot, thread, undoFolders, workIn, worked,
} = await import('../../../tests/helpers/compare-work.js');
const { waitUntil } = await import('../../../tests/helpers/wait-until.js');
const agent = await import('../../agent.js');
const { dbApi } = await import('../../db.js');
const { linkDirectory } = await import('../../host/index.js');

const windows = process.platform === 'win32';
/** Spaces, and a letter git quotes when it prints it. */
const ACCENTED = 'new folder/new file \u00e9.txt';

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
