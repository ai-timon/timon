/**
 * The copies of a comparison whose models do the work: one git worktree per
 * candidate, cut from the last commit of the agent's folder, on a branch of its
 * own. A candidate works there, and its copy is all Timon opens to it in writing
 * (`inCompareCopy`, `missionWriteScope`); past it, its permission mode decides.
 *
 * A copy lives as long as its mission: the cleanup of the worktrees leaves it
 * (`worktree-gc.ts`), and deleting the mission for good removes it. Its name and
 * its branch come from the mission's id, never from a request.
 */
import { existsSync, lstatSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { apiError, type ApiErrorBody } from './api-error.js';
import { compareCopyBranch, compareCopyName, compareWorkOf, type CompareWork } from './compare-missions.js';
import { diskGateMessage } from './disk-gate.js';
import { gitPorcelain } from './git.js';
import { execFileHost } from './host/index.js';
import { WORKTREES_ROOT, createWorktree, discardWorktree, sharedDependenciesDirective, worktreeDiskGate } from './worktree.js';

/** Files listed per copy, and the largest new file whose lines are counted. */
const MAX_FILES = 200;
const MAX_COUNTED_BYTES = 1024 * 1024;

const GIT_OPTS = { timeout: 30_000, maxBuffer: 16 * 1024 * 1024 };

/** The project the copies are made from. */
export type CopySource = CompareWork & {
  /** The agent's folder inside it, '' when it is the top one. */
  folder: string;
};

const noGit = (): ApiErrorBody =>
  apiError('compare_work_no_git', 'the agent\'s folder is not tracked by git, or has no commit yet: no copy of it can be made');

/** What kept Timon from running git in a repository (`host/git-neutral.ts`), in its words; `null` for any other failure. */
export function gitRefusal(err: unknown): ApiErrorBody | null {
  const detail = /^git refused: ([\s\S]+)/.exec((err as { stderr?: string }).stderr ?? '')?.[1]?.trim();
  return detail ? apiError('compare_work_git_refused', `Timon does not change this repository: ${detail}`, { detail }) : null;
}

/**
 * Throws when Timon may not write in the repository of `cwd`. Asked before the first
 * write, by a command that writes the files it is given, and is given none.
 */
export async function assertGitMayWrite(cwd: string): Promise<void> {
  await execFileHost('git', ['-C', cwd, 'checkout-index'], GIT_OPTS);
}

/** What the copies of a project would be made from, or why none can be made. Writes nothing. */
export async function copySource(cwd: string | null): Promise<CopySource | ApiErrorBody> {
  if (!cwd || !existsSync(cwd)) return noGit();
  let source: CopySource;
  try {
    const { stdout } = await execFileHost('git', [
      '-C', cwd, 'rev-parse', '--path-format=absolute', '--show-toplevel', '--git-common-dir', '--show-prefix', 'HEAD',
    ], GIT_OPTS);
    const [root = '', repo = '', folder = '', base = ''] = stdout.split(/\r?\n/);
    source = { root: resolve(root), repo: resolve(repo), folder, base };
    // A folder git ignores has nothing in the last commit: its copy would not exist.
    if (folder) await execFileHost('git', ['-C', cwd, 'cat-file', '-e', `${base}:${folder.replace(/\/$/, '')}`], GIT_OPTS);
    // A copy could still be made where the work could never be kept: said before the models start.
    await assertGitMayWrite(cwd);
  } catch (err) {
    return gitRefusal(err) ?? noGit();
  }
  const pending = await gitPorcelain(source.root, false);
  if (pending === null) return noGit();
  if (pending) return apiError('compare_work_unsaved', 'the project has changes that are not committed: the copies would not hold them');
  const room = worktreeDiskGate();
  if (!room.ok) return apiError('compare_work_disk', `no copy of the project can be made: ${diskGateMessage(room)}`);
  return source;
}

export const copyRoot = (missionId: string): string => join(WORKTREES_ROOT, compareCopyName(missionId));

/** Where a candidate works: the agent's folder, in its copy. */
export const copyFolder = (source: CopySource, missionId: string): string => resolve(copyRoot(missionId), source.folder);

/** One copy per mission, all of them or none. */
export async function createCopies(source: CopySource, missionIds: readonly string[]): Promise<void> {
  try {
    for (const id of missionIds) await createWorktree(compareCopyName(id), source.root, source.base, compareCopyBranch(id));
  } catch (err) {
    await discardCopies(source, missionIds);
    throw err;
  }
}

/** Removes copies with what they hold. One that could not go is said, and never stops the others. */
export async function discardCopies(work: CompareWork, missionIds: readonly string[]): Promise<boolean> {
  let gone = true;
  for (const id of missionIds) {
    try {
      await discardWorktree(work.repo, copyRoot(id), compareCopyBranch(id));
    } catch (err) {
      gone = false;
      console.warn(`[compare] the copy of ${id.slice(0, 8)} could not be removed: ${(err as Error).message}`);
    }
  }
  return gone;
}

/** Removes the copy of a mission being deleted for good; true when none is left. */
export async function discardCopyOf(mission: { id: string; source_channel: string | null; source_meta: string | null }): Promise<boolean> {
  const work = compareWorkOf(mission);
  return !work || discardCopies(work, [mission.id]);
}

/** What every model is told after the request: the same words for each, so that none has an advantage. */
export function copyDirective(source: CopySource): string {
  return '\n\n## Your copy of the project\n\n'
    + 'You work in a copy of the project made for you, in your current folder. Change files there only: '
    + 'never write anywhere else, the original project included. '
    + 'Leave your changes in the files, do not commit them. Timon\'s own tools (board, missions) are not available here.'
    + sharedDependenciesDirective(source.root);
}

export type ChangedFile = {
  path: string;
  status: 'added' | 'modified' | 'deleted';
  /** Lines, `null` where there is no count: a binary file, a link, a new file over 1 MB. */
  added: number | null;
  removed: number | null;
};

export type CopyChanges = { files: ChangedFile[]; total: number; truncated: boolean };

/** Lines of a file git does not follow yet, counted as git does. */
function linesOf(path: string): number | null {
  try {
    const stat = lstatSync(path);
    if (!stat.isFile() || stat.size > MAX_COUNTED_BYTES) return null;
    const content = readFileSync(path);
    if (content.includes(0)) return null;
    let lines = 0;
    for (const byte of content) if (byte === 10) lines += 1;
    return lines + (content.length > 0 && content[content.length - 1] !== 10 ? 1 : 0);
  } catch {
    return null;
  }
}

const gitFields = async (root: string, ...args: string[]): Promise<string[]> =>
  (await execFileHost('git', ['-C', root, ...args], GIT_OPTS)).stdout.split('\0').filter(Boolean);

/** Every file of a copy that differs from `base`, its lines not counted. `fresh`: those git does not follow yet. */
export async function filesChanged(root: string, base: string): Promise<{ files: Map<string, ChangedFile>; fresh: Set<string> }> {
  const [states, untracked] = await Promise.all([
    gitFields(root, 'diff', '--name-status', '-z', '--no-renames', base, '--'),
    gitFields(root, 'ls-files', '-z', '--others', '--exclude-standard'),
  ]);
  const files = new Map<string, ChangedFile>();
  for (let i = 0; i + 1 < states.length; i += 2) {
    const path = states[i + 1]!;
    const status = states[i] === 'A' ? 'added' : states[i] === 'D' ? 'deleted' : 'modified';
    files.set(path, { path, status, added: null, removed: null });
  }
  const fresh = new Set(untracked);
  for (const path of fresh) {
    const known = files.get(path);
    // Taken out of the index but still there: changed, not deleted.
    if (known) known.status = 'modified';
    else files.set(path, { path, status: 'added', added: null, removed: null });
  }
  return { files, fresh };
}

/** What a candidate changed since its copy was made, committed or not; `null` when the copy cannot be read. */
export async function copyChanges(missionId: string, work: CompareWork): Promise<CopyChanges | null> {
  const root = copyRoot(missionId);
  // Without its `.git`, git would answer for a repository around the folder.
  if (!existsSync(join(root, '.git'))) return null;
  try {
    const [{ files, fresh }, counts] = await Promise.all([
      filesChanged(root, work.base),
      gitFields(root, 'diff', '--numstat', '-z', '--no-renames', work.base, '--'),
    ]);
    for (const count of counts) {
      const [, added = '-', removed = '-', path = ''] = /^(\d+|-)\t(\d+|-)\t([\s\S]*)$/.exec(count) ?? [];
      const file = files.get(path);
      if (file && added !== '-') Object.assign(file, { added: Number(added), removed: Number(removed) });
    }
    const sorted = [...files.values()].sort((a, b) => (a.path < b.path ? -1 : 1));
    const listed = sorted.slice(0, MAX_FILES);
    for (const file of listed) {
      if (!fresh.has(file.path)) continue;
      file.added = linesOf(join(root, file.path));
      file.removed ??= file.added === null ? null : 0;
    }
    return { files: listed, total: sorted.length, truncated: sorted.length > listed.length };
  } catch (err) {
    console.warn(`[compare] the changes of ${missionId.slice(0, 8)} could not be read: ${(err as Error).message}`);
    return null;
  }
}
