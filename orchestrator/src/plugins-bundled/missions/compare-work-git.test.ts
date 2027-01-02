/**
 * Models that do the work, in a repository Timon leaves to a terminal: refused in
 * the words of the guard of every git call (`host/git-neutral.ts`), before a model
 * starts and before a result is kept, with nothing written.
 */
import { mkdirSync, mkdtempSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** The user's home stands around the Timon home, as on a real machine. */
const USER_HOME = realpathSync.native(mkdtempSync(join(tmpdir(), 'timon-compare-git-')));
process.env.TIMON_HOME = join(USER_HOME, '.timon');
mkdirSync(process.env.TIMON_HOME);

const { test } = await import('node:test');
const { default: assert } = await import('node:assert/strict');
const { randomUUID } = await import('node:crypto');
const { linkSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } = await import('node:fs');
const { call, conversation, launches } = await import('../../../tests/helpers/compare-models.js');
const {
  broad, compareWork, comparedRows, copiesLeft, git, keep, keepRefused, project, put, snapshot, workIn, worked,
} = await import('../../../tests/helpers/compare-work.js');
const { applyWork, KeepRefusedError } = await import('../../compare-apply.js');
const { copyRoot, createCopies, discardCopies } = await import('../../compare-copies.js');

const config = (repo: string): string => join(repo, '.git', 'config');
const add = (repo: string, text: string): void => writeFileSync(config(repo), `${readFileSync(config(repo), 'utf8')}\n${text}\n`);

/** What makes a repository one Timon does not change, and what the refusal names. */
const CASES: { name: string; says: RegExp; skip?: string | false; spoil: (repo: string) => void }[] = [
  {
    name: 'its configuration includes another file', says: /include\.path/,
    spoil: (repo) => add(repo, '[include]\n\tpath = ../README.md.config'),
  },
  {
    name: 'its configuration includes a file under a condition', says: /under a condition/,
    spoil: (repo) => add(repo, '[includeIf "onbranch:main"]\n\tpath = ../README.md.config'),
  },
  {
    name: 'its configuration is a link', says: /is a link/, skip: process.platform === 'win32' && 'needs a right Windows does not give',
    spoil: (repo) => {
      renameSync(config(repo), join(repo, '.git', 'config.real'));
      symlinkSync('config.real', config(repo));
    },
  },
  {
    name: 'its configuration has a second name on the disk', says: /a second name/,
    spoil: (repo) => linkSync(config(repo), join(repo, '.git', 'config.twin')),
  },
];

/** The menu says it in advance, and the request starts no model and leaves no copy. */
async function launchRefused(repo: string, says: RegExp): Promise<void> {
  const origin = conversation();
  const before = [snapshot(repo), copiesLeft(), launches.length];
  const { json } = await call<{ work: { available: boolean; reason: { code: string; params: { detail: string } } | null } }>('GET', `/api/missions/${origin}/compare?work=1`);
  assert.deepEqual([json.work.available, json.work.reason?.code], [false, 'compare_work_git_refused']);
  assert.match(json.work.reason!.params.detail, says);
  const r = await compareWork(origin);
  assert.deepEqual([r.status, r.json.code], [409, 'compare_work_git_refused'], JSON.stringify(r.json));
  assert.match(r.json.error!, says);
  assert.deepEqual([snapshot(repo), copiesLeft(), launches.length], before);
  assert.equal(comparedRows(origin), 0);
}

for (const { name, says, skip, spoil } of CASES) {
  test(`no model starts in a repository Timon does not change: ${name}`, { skip }, async () => {
    const repo = project();
    spoil(repo);
    await launchRefused(repo, says);
  });

  test(`no result is kept in a repository that became one Timon does not change: ${name}`, { skip }, async () => {
    const bench = await worked(broad);
    const settings = readFileSync(config(bench.repo));
    const objects = git(bench.repo, 'count-objects');
    spoil(bench.repo);
    const { error } = await keepRefused(bench, 409, 'compare_work_git_refused');
    assert.match(error!, says);
    assert.equal(git(bench.repo, 'count-objects'), objects, 'not even an object of the work');
    // Set right again, the same result can be kept.
    rmSync(config(bench.repo));
    rmSync(join(bench.repo, '.git', 'config.twin'), { force: true });
    writeFileSync(config(bench.repo), settings);
    assert.equal((await keep(bench.origin, bench.group, bench.ids[0])).status, 200);
  });
}

test('a repository around Timon\'s own data takes no model and no result', async () => {
  git(USER_HOME, 'init', '-q', '-b', 'main');
  for (const [key, value] of [['user.email', 't@example.test'], ['user.name', 'T'], ['core.autocrlf', 'false']] as const) git(USER_HOME, 'config', key, value);
  writeFileSync(join(USER_HOME, '.gitignore'), '.timon\n');
  writeFileSync(join(USER_HOME, 'notes.txt'), 'one\n');
  git(USER_HOME, 'add', '.gitignore', 'notes.txt');
  git(USER_HOME, 'commit', '-q', '-m', 'one');
  workIn(USER_HOME);
  const origin = conversation();
  const r = await compareWork(origin);
  assert.deepEqual([r.status, r.json.code, comparedRows(origin), copiesLeft()], [409, 'compare_work_git_refused', 0, []], JSON.stringify(r.json));
  assert.match(r.json.error!, /Timon keeps its own data there/);

  // Made before its folder held that data: the copy is there, and its work stays in it.
  const id = randomUUID();
  const source = { root: USER_HOME, repo: join(USER_HOME, '.git'), folder: '', base: git(USER_HOME, 'rev-parse', 'HEAD') };
  await createCopies(source, [id]);
  put(copyRoot(id), 'notes.txt', 'two\n');
  await assert.rejects(applyWork(id, source), (err) => err instanceof KeepRefusedError && err.status === 409 && err.body.code === 'compare_work_git_refused');
  assert.equal(readFileSync(join(USER_HOME, 'notes.txt'), 'utf8'), 'one\n');
  assert.equal(readFileSync(join(copyRoot(id), 'notes.txt'), 'utf8'), 'two\n');
  assert.ok(await discardCopies(source, [id]));
});
