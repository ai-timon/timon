/**
 * Putting the work of a compared model in the project: the only part of a
 * comparison that writes the person's files.
 *
 * The files arrive uncommitted, for the person to read and commit. Their branch,
 * their index and their history are not touched: git writes the files from an
 * index of its own (`GIT_INDEX_FILE`), kept in a folder of Timon's home.
 *
 * All or nothing. Everything is worked out, and every refusal given, before the
 * first write. Then what is about to change is saved, with a journal that says how
 * to put it back: a write that fails is undone at once, and one cut by the end of
 * the daemon is undone at the next start (`undoInterruptedKeeps`).
 */
import { randomUUID } from 'node:crypto';
import { existsSync, lstatSync, readdirSync, readFileSync, readlinkSync, writeFileSync } from 'node:fs';
import { copyFile, lstat, mkdir, readFile, rename, rm, rmdir, symlink, utimes } from 'node:fs/promises';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { apiError, type ApiErrorBody } from './api-error.js';
import { assertGitMayWrite, copyRoot, filesChanged, gitRefusal, type ChangedFile } from './compare-copies.js';
import type { CompareWork } from './compare-missions.js';
import { canonical, gitPorcelain } from './git.js';
import { parseMergeTree } from './host/forge-scratch.js';
import { isDirectoryLink } from './host/directory-link.js';
import { execFileHost, getHost } from './host/index.js';
import { TIMON_HOME } from './paths.js';

/** One folder per candidate being kept: its journal, the saved files and git's working index. */
const UNDO_ROOT = join(TIMON_HOME, 'compare-undo');
/** What putting a project back found in the place of a file it did not write. Never emptied by Timon. */
const SET_ASIDE = join(TIMON_HOME, 'compare-set-aside');
const JOURNAL = 'journal.json';

const GIT_OPTS = { timeout: 120_000, maxBuffer: 64 * 1024 * 1024 };
/** Names given to one command: Windows takes 32,767 characters in all. */
const MAX_ARGS_LENGTH = 20_000;
/** Files named in a refusal. */
const MAX_NAMED = 200;
const SUBMODULE = '160000';
/** Nobody's commits: they only carry trees to `merge-tree`, and no branch ever holds them. */
const SCRATCH_IDENTITY = {
  GIT_AUTHOR_NAME: 'Timon', GIT_AUTHOR_EMAIL: 'timon@localhost', GIT_COMMITTER_NAME: 'Timon', GIT_COMMITTER_EMAIL: 'timon@localhost',
};

/** Why an answer, or the work that comes with it, cannot be kept. */
export class KeepRefusedError extends Error {
  constructor(readonly status: number, readonly body: ApiErrorBody & { files?: string[] }) { super(body.error); }
}

const refused = (body: KeepRefusedError['body']): KeepRefusedError => new KeepRefusedError(409, body);

/** `files`: how many arrived in the project, 0 when the model changed none. */
export type AppliedWork = { files: number; undo: () => Promise<void>; finish: () => Promise<void> };

type Change = { path: string; added: boolean; deleted: boolean };

type Saved = { path: string; deleted: boolean; mode: number; mtimeMs: number } & ({ file: string } | { link: string });

type Journal = {
  root: string;
  repo: string;
  /** The tree whose files were being written. */
  tree: string;
  /** Files that were not there. */
  added: string[];
  saved: Saved[];
  /** Folders that were not there, parents first. */
  folders: string[];
};

const git = async (cwd: string, args: string[], index?: string): Promise<string> =>
  (await execFileHost('git', ['-C', cwd, ...args], {
    ...GIT_OPTS, ...(index ? { env: { ...process.env, GIT_INDEX_FILE: index } } : {}),
  })).stdout;

/** `args` followed by every path, in as many commands as their length asks for. */
async function gitOnPaths(cwd: string, args: string[], paths: readonly string[], index: string): Promise<void> {
  for (let start = 0; start < paths.length;) {
    let end = start;
    for (let length = 0; end < paths.length && (end === start || length + paths[end]!.length < MAX_ARGS_LENGTH); end += 1) {
      length += paths[end]!.length + 3;
    }
    await git(cwd, [...args, '--', ...paths.slice(start, end)], index);
    start = end;
  }
}

const queues = new Map<string, Promise<unknown>>();

/** One gesture at a time on the copies of a repository and on its files: keeping, throwing away, putting back. */
export function oneAtATime<T>(repo: string, work: () => Promise<T>): Promise<T> {
  const key = canonical(repo);
  const run = (queues.get(key) ?? Promise.resolve()).then(work);
  const settled = run.then(() => undefined, () => undefined);
  queues.set(key, settled);
  void settled.then(() => { if (queues.get(key) === settled) queues.delete(key); });
  return run;
}

/** Whether `cwd` is a checkout of `repo`, and not a folder git would answer for from above. */
async function checkoutOf(cwd: string, repo: string): Promise<boolean> {
  if (!existsSync(join(cwd, '.git'))) return false;
  try {
    return canonical((await git(cwd, ['rev-parse', '--path-format=absolute', '--git-common-dir'])).trim()) === canonical(repo);
  } catch (err) {
    if (gitRefusal(err)) throw err;
    return false;
  }
}

/**
 * Whether carrying `path` would follow a link, or carry one that leaves the project:
 * what is behind it is not the model's work, and may be anybody's file.
 */
function leavesByLink(root: string, path: string): boolean {
  const parts = path.split('/');
  for (let depth = 1; depth <= parts.length; depth += 1) {
    const at = join(root, ...parts.slice(0, depth));
    if (!isDirectoryLink(at)) continue;
    if (depth < parts.length) return true;
    const target = readlinkSync(at);
    const [first = ''] = relative(root, resolve(dirname(at), target)).split(sep);
    return isAbsolute(target) || first === '..' || isAbsolute(first) || first.toLowerCase() === '.git';
  }
  return false;
}

const notCarried = (path: string): KeepRefusedError => refused(apiError(
  'compare_work_not_a_file',
  `${path} cannot be put in the project: it is a repository of its own, or a link that leaves the project`, { path },
));

/** The files of a copy as they are now, committed or not, written as a tree. `changed`: those that differ from `base`. */
async function treeOfCopy(copy: string, base: string, changed: readonly ChangedFile[], index: string): Promise<string> {
  const gone = changed.filter(({ status }) => status === 'deleted').map(({ path }) => path);
  const there = changed.filter(({ status }) => status !== 'deleted').map(({ path }) => path);
  for (const path of there) if (path.endsWith('/') || leavesByLink(copy, path)) throw notCarried(path);
  // `update-index` and not `add`: `add` runs git inside a repository the model may have made there.
  await git(copy, ['read-tree', base], index);
  await gitOnPaths(copy, ['update-index', '--force-remove'], gone, index);
  await gitOnPaths(copy, ['-c', 'core.safecrlf=false', 'update-index', '--add', '--remove', '--replace'], there, index);
  return (await git(copy, ['write-tree'], index)).trim();
}

/** The project as it is now with the changes made since `base`, worked out without touching a file of it. */
async function mergedTree(root: string, base: string, head: string, tree: string): Promise<string> {
  const commit = async (of: string, ...parents: string[]): Promise<string> =>
    (await execFileHost('git', ['-C', root, 'commit-tree', of, ...parents.flatMap((one) => ['-p', one]), '-m', 'comparison'], {
      ...GIT_OPTS, env: { ...process.env, ...SCRATCH_IDENTITY },
    })).stdout.trim();
  // Commits of their own, so that the copy's starting point is what both sides are
  // compared with: from the real history, a change of branch would bring commits along.
  const from = await commit(`${base}^{tree}`);
  const args = ['merge-tree', '--write-tree', '-z', await commit(`${head}^{tree}`, from), await commit(tree, from)];
  const r = await getHost().execAsync('git', ['-C', root, ...args], GIT_OPTS);
  const merged = r.code === 0 || r.code === 1 ? parseMergeTree(r.stdout, r.code === 0) : null;
  if (!merged) throw new Error(`git merge-tree failed (it needs git 2.38 or later): ${r.stderr.trim().slice(-300)}`);
  if (merged.clean) return merged.tree;
  const files = merged.entries.map(({ path }) => path);
  throw conflict(files.length > 0 ? files : merged.messages.flatMap(({ paths }) => paths));
}

function conflict(paths: readonly string[]): KeepRefusedError {
  const files = [...new Set(paths)].sort();
  return refused({
    ...apiError('compare_work_conflict', 'the project changed since the copies were made, in files this model changed too', { count: files.length }),
    files: files.slice(0, MAX_NAMED),
  });
}

/** What differs between two trees of the project, file by file. */
async function changesBetween(root: string, from: string, to: string): Promise<Change[]> {
  const fields = (await git(root, ['diff-tree', '-r', '-z', '--raw', '--no-renames', from, to])).split('\0').filter(Boolean);
  const changes: Change[] = [];
  for (let i = 0; i + 1 < fields.length; i += 2) {
    const [before = '', after = '', , , status = ''] = fields[i]!.slice(1).split(' ');
    const path = fields[i + 1]!;
    if (before === SUBMODULE || after === SUBMODULE) throw notCarried(path);
    changes.push({ path, added: status === 'A', deleted: status === 'D' });
  }
  return changes;
}

const at = (root: string, path: string): string => join(root, ...path.split('/'));

/** The folders above a path of the project, from the top. */
function foldersAbove(path: string): string[] {
  const parts = path.split('/');
  return parts.slice(1).map((_part, i) => parts.slice(0, i + 1).join('/'));
}

const stat = (path: string) => lstatSync(path, { bigint: true, throwIfNoEntry: false });

/**
 * The changes that would write over something git does not hold: a file it ignores,
 * a link, or a file it was told not to look at. Git itself would replace the first ones.
 */
async function inTheWay(root: string, changes: readonly Change[], index: string): Promise<string[]> {
  const found: string[] = [];
  const leaving = new Map(changes.filter(({ deleted }) => deleted).map(({ path }) => [path.toLowerCase(), path]));
  const leaves = (path: string): boolean => leaving.get(path.toLowerCase()) === path;
  for (const { path, added } of changes) {
    if (!added) continue;
    const blocking = foldersAbove(path).find((folder) => {
      const entry = stat(at(root, folder));
      return entry && !entry.isDirectory();
    });
    if (blocking !== undefined) {
      if (!leaves(blocking)) found.push(path);
      continue;
    }
    const entry = stat(at(root, path));
    if (!entry) continue;
    if (entry.isDirectory()) {
      if (await git(root, ['ls-files', '-z', '--others', '--', `:(top,literal)${path}`])) found.push(path);
      continue;
    }
    // Renamed by its case alone, where both names are one file.
    const twin = leaving.get(path.toLowerCase());
    if (!twin || stat(at(root, twin))?.ino !== entry.ino) found.push(path);
  }
  const held = new Set(changes.filter(({ added }) => !added).map(({ path }) => path));
  for (const line of (await git(root, ['ls-files', '-v', '-z'], index)).split('\0')) {
    if (line && line[0] !== 'H' && held.has(line.slice(2))) found.push(line.slice(2));
  }
  return found;
}

const journalOf = (folder: string): Journal | null => {
  const file = join(folder, JOURNAL);
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) as Journal : null;
};

/** Forgets what was saved. The journal first: without it, nothing can be put back by mistake. */
async function forget(folder: string): Promise<void> {
  await rm(join(folder, JOURNAL), { force: true });
  await rm(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
}

/** Saves what `changes` is about to replace, then writes the journal: from there, the project can be put back. */
async function save(folder: string, work: CompareWork, tree: string, changes: readonly Change[]): Promise<Journal> {
  const { root, repo } = work;
  const journal: Journal = { root, repo, tree, added: [], saved: [], folders: [] };
  const folders = new Set<string>();
  for (const { path, added, deleted } of changes) {
    if (added) {
      journal.added.push(path);
      for (const above of foldersAbove(path)) if (!stat(at(root, above))?.isDirectory()) folders.add(above);
      continue;
    }
    const from = at(root, path);
    const entry = await lstat(from);
    const facts = { path, deleted, mode: entry.mode, mtimeMs: entry.mtimeMs };
    if (entry.isSymbolicLink()) {
      journal.saved.push({ ...facts, link: readlinkSync(from) });
      continue;
    }
    const file = String(journal.saved.length);
    await copyFile(from, join(folder, file));
    journal.saved.push({ ...facts, file });
  }
  journal.folders = [...folders].sort();
  writeFileSync(join(folder, JOURNAL), JSON.stringify(journal), { flush: true });
  return journal;
}

/** Whether the project holds what was saved, as it was saved. */
async function asSaved(folder: string, root: string, saved: Saved): Promise<boolean> {
  const path = at(root, saved.path);
  const entry = await lstat(path).catch(() => null);
  if (!entry) return false;
  if ('link' in saved) return entry.isSymbolicLink() && readlinkSync(path) === saved.link;
  return entry.isFile() && entry.mode === saved.mode && (await readFile(path)).equals(await readFile(join(folder, saved.file)));
}

/**
 * Puts the project back as the journal says it was. A file that is neither the saved
 * one nor the one Timon was writing is somebody's: it is set aside, never erased.
 */
async function putBack(folder: string, journal: Journal): Promise<void> {
  const { root } = journal;
  // Files whose content is not the tree's. Unknown (`null`): every one is set aside.
  const check = join(folder, 'check.index');
  const other = await git(root, ['read-tree', journal.tree], check)
    .then(() => git(root, ['diff', '--name-only', '-z', '--no-renames'], check))
    .then((names) => new Set(names.split('\0')), () => null);
  const clear = async (path: string, inTree: boolean): Promise<void> => {
    const entry = await lstat(at(root, path)).catch(() => null);
    if (!entry || entry.isDirectory()) return;
    if (entry.isFile() && !(inTree && other && !other.has(path))) {
      const kept = join(SET_ASIDE, randomUUID());
      await mkdir(SET_ASIDE, { recursive: true });
      await copyFile(at(root, path), kept);
      console.warn(`[compare] ${path} held something else in ${root}: it was set aside in ${kept}`);
    }
    await rm(at(root, path), { force: true, maxRetries: 5, retryDelay: 100 });
  };
  for (const path of journal.added) await clear(path, true);
  // Only those left empty: a folder somebody put a file in stays.
  for (const path of [...journal.folders].reverse()) await rmdir(at(root, path)).catch(() => undefined);
  for (const saved of journal.saved) {
    if (await asSaved(folder, root, saved)) continue;
    const path = at(root, saved.path);
    await clear(saved.path, !saved.deleted);
    await mkdir(dirname(path), { recursive: true });
    if ('link' in saved) {
      await symlink(saved.link, path);
      continue;
    }
    // Under another name first, the same at every try: a copy cut short never stands in for the file.
    const arriving = `${path}.timon-restoring`;
    await copyFile(join(folder, saved.file), arriving);
    await utimes(arriving, new Date(), new Date(saved.mtimeMs));
    await rename(arriving, path);
  }
  await forget(folder);
}

const undoFolder = (missionId: string): string => join(UNDO_ROOT, missionId);

/** Undoes `journal` after a failure, or says that the project could not be put back yet. */
async function undo(folder: string, journal: Journal): Promise<void> {
  try {
    await putBack(folder, journal);
  } catch (err) {
    console.error(`[compare] ${journal.root} could not be put back, what it held is in ${folder}: ${(err as Error).message}`);
    throw new KeepRefusedError(500, apiError(
      'compare_work_not_restored', 'the files could not all be put back: Timon tries again when it starts, and keeps what they held until then',
    ));
  }
}

/**
 * Puts the work of a candidate in the project it was copied from, or throws with the
 * project as it was. The caller then calls `finish`, or `undo` when it cannot go on.
 * To be run inside `oneAtATime(work.repo)`.
 */
export async function applyWork(missionId: string, work: CompareWork): Promise<AppliedWork> {
  const folder = undoFolder(missionId);
  const left = journalOf(folder);
  if (left) await undo(folder, left);
  try {
    return await apply(missionId, work, folder);
  } catch (err) {
    if (err instanceof KeepRefusedError) throw err;
    const notOurs = gitRefusal(err);
    if (notOurs) throw refused(notOurs);
    console.error(`[compare] the work of ${missionId.slice(0, 8)} could not be put in ${work.root}: ${(err as Error).message}`);
    throw new KeepRefusedError(500, apiError('compare_work_keep_failed', 'the files could not be put in the project, which is as it was'));
  } finally {
    // Nothing was written, or everything was put back.
    if (!existsSync(join(folder, JOURNAL))) await forget(folder).catch(() => undefined);
  }
}

async function apply(missionId: string, work: CompareWork, folder: string): Promise<AppliedWork> {
  const { root, base } = work;
  const nothing: AppliedWork = { files: 0, undo: async () => undefined, finish: async () => undefined };
  const copy = copyRoot(missionId);
  if (!(await checkoutOf(copy, work.repo))) {
    throw refused(apiError('compare_work_copy_gone', 'the copy of the project this model worked in no longer exists'));
  }
  const { files } = await filesChanged(copy, base);
  if (files.size === 0) return nothing;

  if (!(await checkoutOf(root, work.repo))) {
    throw refused(apiError('compare_work_project_gone', 'the project is no longer where the copies were made from'));
  }
  // Its settings may have changed since the copies were made, and the tree below is already written in its repository.
  await assertGitMayWrite(root);
  await mkdir(folder, { recursive: true });
  const tree = await treeOfCopy(copy, base, [...files.values()], join(folder, 'copy.index'));
  const atRest = async (): Promise<string> => {
    const pending = await gitPorcelain(root, false);
    if (pending === null) throw new Error('git status did not answer in the project');
    if (pending) throw refused(apiError('compare_work_unsaved', 'the project has changes that are not committed: commit them first'));
    return (await git(root, ['rev-parse', '--verify', 'HEAD^{commit}'])).trim();
  };
  const head = await atRest();
  const result = head === base ? tree : await mergedTree(root, base, head, tree);
  const changes = await changesBetween(root, head, result);
  if (changes.length === 0) return nothing;

  const index = join(folder, 'project.index');
  await copyFile((await git(root, ['rev-parse', '--path-format=absolute', '--git-path', 'index'])).trim(), index);
  const blocked = await inTheWay(root, changes, index);
  if (blocked.length > 0) throw conflict(blocked);

  const journal = await save(folder, work, result, changes);
  try {
    // What was saved is the last commit, and git finds nothing against the change: no write yet.
    if (await atRest() !== head) throw refused(apiError('compare_work_unsaved', 'the project changed while the files were being prepared'));
    await git(root, ['read-tree', '-m', '-u', '-n', head, result], index);
  } catch (err) {
    await forget(folder);
    throw err;
  }
  try {
    await git(root, ['read-tree', '-m', '-u', head, result], index);
    await verify(root, changes, index);
  } catch (err) {
    await undo(folder, journal);
    throw err;
  }
  return { files: changes.length, undo: () => undo(folder, journal), finish: () => forget(folder) };
}

/** Git only warns about a file it could not delete, as one open elsewhere on Windows. */
async function verify(root: string, changes: readonly Change[], index: string): Promise<void> {
  const wrong = new Set((await git(root, ['diff', '--name-only', '-z', '--no-renames'], index)).split('\0').filter(Boolean));
  const arrived = new Set(changes.filter(({ deleted }) => !deleted).map(({ path }) => path.toLowerCase()));
  const bad = changes.find(({ path, deleted }) => {
    if (!deleted) return wrong.has(path);
    const entry = stat(at(root, path));
    return entry && !entry.isDirectory() && !arrived.has(path.toLowerCase());
  });
  if (bad) throw new Error(`${bad.path} was not ${bad.deleted ? 'deleted' : 'written'}`);
}

/**
 * At the start of the daemon: undoes the gestures its end cut in the middle. One whose
 * answer had already joined the conversation (`kept`) was over, and its files stay.
 */
export async function undoInterruptedKeeps(kept: (missionId: string) => boolean): Promise<void> {
  if (!existsSync(UNDO_ROOT)) return;
  for (const missionId of readdirSync(UNDO_ROOT)) {
    const folder = undoFolder(missionId);
    try {
      const journal = journalOf(folder);
      if (!journal) {
        await forget(folder);
        continue;
      }
      await oneAtATime(journal.repo, async () => {
        if (!existsSync(join(folder, JOURNAL))) return;
        if (kept(missionId)) return forget(folder);
        await undo(folder, journal);
        console.warn(`[compare] ${journal.root} was put back as it was before a gesture cut in the middle`);
      });
    } catch (err) {
      console.error(`[compare] ${folder} could not be settled: ${(err as Error).message}`);
    }
  }
}
