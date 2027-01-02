/**
 * Where the daemon's own `git` may write.
 *
 * `git-neutral.ts` keeps git from RUNNING what a repository names. This module
 * keeps it from WRITING where a repository points: a mission writes its
 * project's `.git`, the daemon is in no fence, and git follows several things
 * out of the project:
 *
 * - **`core.worktree`** puts the checked-out files in any folder. The folder
 *   git works in is fixed here instead: the one holding the `.git` found from
 *   where the call runs. Git gets it as `GIT_WORK_TREE`, which outranks the
 *   configuration, so a value changed after the check is not read. A
 *   repository that says otherwise is refused, not overruled: git would act on
 *   files its owner never put there. A submodule's `core.worktree` names that
 *   very folder and passes, and a linked worktree ignores the setting.
 * - **The place of the repository itself**: its folder may hold the Timon home,
 *   or be a part of it that is not a working folder.
 * - **Symbolic links inside the git directory**: git writes refs, logs,
 *   `FETCH_HEAD`, recorded conflicts and pack indexes through them, and makes
 *   a repository behind a `.git` that is one. Git LFS adds the folder
 *   `lfs.storage` names.
 *
 * The Timon home is judged by `timon-home-files.ts`, like the file routes.
 *
 * Left open: a link swapped between the check and the call, and a link to a
 * place outside the Timon home (`git-new-workdir` makes such repositories).
 */
import { lstatSync, readdirSync, readlinkSync, realpathSync, type Dirent } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { sameFolder, timonHomeTreeWritable, timonHomeWritable } from '../timon-home-files.js';
import { gitWorkDir, parseCall, type GitConfigEntry } from './git-neutral.js';
import type { ExecResult } from './types.js';

/** What a command does to the files of the working folder, and whether it
 *  writes in the git directory. */
export type GitReach = { tree: 'none' | 'read' | 'write'; store: boolean };

const NOTHING: GitReach = { tree: 'none', store: false };
const STORE: GitReach = { tree: 'none', store: true };
const TREE_READ: GitReach = { tree: 'read', store: false };

/** Commands that read objects, refs or settings, whatever their arguments. */
const READ_COMMANDS: ReadonlySet<string> = new Set([
  'rev-parse', 'rev-list', 'merge-base', 'for-each-ref', 'show-ref', 'ls-tree', 'var', 'version', 'check-ignore',
  'check-ref-format', 'log', 'show', 'cat-file', 'ls-remote', 'count-objects', 'diff-tree', 'name-rev', 'shortlog',
]);
/** Commands that compare or list the files of the working folder. `status` and
 *  `diff` may save a refreshed index: only over a file that is an index already. */
const TREE_READ_COMMANDS: ReadonlySet<string> = new Set(['status', 'diff', 'diff-index', 'diff-files', 'ls-files', 'describe', 'blame', 'grep']);
/** Commands that write in the git directory and never in the working folder. */
const STORE_COMMANDS: ReadonlySet<string> = new Set([
  'update-ref', 'fetch', 'push', 'tag', 'gc', 'maintenance', 'pack-refs', 'prune', 'repack', 'reflog', 'notes',
  'merge-tree', 'commit-tree', 'write-tree', 'hash-object', 'mktree',
]);
/** The options that make `branch` a listing, whatever goes with them. */
const BRANCH_LISTING = /^(--show-current|--list|-l|--merged|--no-merged|--contains|--no-contains|--points-at)(=|$)/;
const CONFIG_READING = /^(--get|--get-all|--get-regexp|--get-urlmatch|--list|-l|get|list)$/;

/**
 * What the command of `args` may touch. Anything this does not know writes
 * everywhere, so a command added tomorrow is checked without being named.
 */
export function gitReach(args: readonly string[]): GitReach {
  const { commandIndex } = parseCall(args);
  if (commandIndex < 0) return NOTHING;
  const command = args[commandIndex]!;
  const rest = args.slice(commandIndex + 1);
  const positional = rest.filter((arg) => !arg.startsWith('-'));
  if (READ_COMMANDS.has(command)) return NOTHING;
  if (TREE_READ_COMMANDS.has(command)) return TREE_READ;
  if (STORE_COMMANDS.has(command)) return STORE;
  switch (command) {
    // A new repository: it has no configuration yet, and the daemon names its
    // place. `gitPlace` looks at a `.git` already there.
    case 'init':
    case 'clone': return NOTHING;
    case 'add':
    case 'commit': return { tree: 'read', store: true };
    case 'branch': return rest.length === 0 || rest.some((arg) => BRANCH_LISTING.test(arg)) ? NOTHING : STORE;
    case 'config': return rest.some((arg) => CONFIG_READING.test(arg)) ? NOTHING : STORE;
    case 'symbolic-ref': return positional.length < 2 && !rest.some((arg) => arg === '-d' || arg === '--delete') ? NOTHING : STORE;
    case 'remote': return positional.length === 0 || positional[0] === 'get-url' ? NOTHING : STORE;
    case 'worktree': return positional[0] === 'list' ? NOTHING : STORE;
    case 'submodule': return positional[0] === 'status' ? TREE_READ : { tree: 'write', store: true };
    case 'stash': return positional[0] === 'list' || positional[0] === 'show' ? NOTHING : { tree: 'write', store: true };
    default: return { tree: 'write', store: true };
  }
}

const WORKTREE_VALUE_OPTIONS: ReadonlySet<string> = new Set(['-b', '-B', '--reason', '--expire']);
const INIT_VALUE_OPTIONS: ReadonlySet<string> = new Set(['-b', '--initial-branch', '--template', '--separate-git-dir', '--object-format', '--ref-format']);

/** What follows the command and is neither an option nor the value of one. */
function positionals(args: readonly string[], commandIndex: number, valueOptions: ReadonlySet<string>): string[] {
  const out: string[] = [];
  let optionsDone = false;
  for (let i = commandIndex + 1; i < args.length; i++) {
    const arg = args[i]!;
    if (!optionsDone && arg === '--') optionsDone = true;
    else if (!optionsDone && arg.startsWith('-')) { if (valueOptions.has(arg)) i++; } else out.push(arg);
  }
  return out;
}

/** The folder `worktree add`, `remove`, `move`… creates, empties or writes in. */
export function worktreeFolders(args: readonly string[]): string[] {
  const { commandIndex } = parseCall(args);
  if (args[commandIndex] !== 'worktree') return [];
  const [action, ...folders] = positionals(args, commandIndex, WORKTREE_VALUE_OPTIONS);
  // `add <path> [<commit-ish>]`: what follows the path is no folder.
  return action === 'move' || action === 'repair' ? folders : folders.slice(0, 1);
}

/** Where a write to `path` lands: every link followed, a dangling one included,
 *  since writing through it creates what it names. */
function landing(path: string, hops = 40): string {
  try { return realpathSync.native(path); } catch { /* something on the way does not exist */ }
  const parent = dirname(path);
  if (parent === path || hops === 0) return path;
  const at = join(landing(parent, hops - 1), basename(path));
  let link: string;
  try { link = readlinkSync(at); } catch { return at; }
  return landing(resolve(dirname(at), link), hops - 1);
}

/** Something has that name, a dangling link included (an old `HEAD` is one). */
function isThere(path: string): boolean {
  try { return lstatSync(path, { throwIfNoEntry: false }) !== undefined; } catch { return false; }
}

/** The folder whose files the repository of `from` tracks: the nearest one
 *  holding a `.git` git would accept. Null inside a bare repository or none. */
function workRoot(from: string): string | null {
  for (let dir = from; ; dir = dirname(dir)) {
    const dotGit = join(dir, '.git');
    try {
      // git stops at a `.git` file, and walks past a folder that is no repository.
      if (!lstatSync(realpathSync.native(dotGit)).isDirectory() || isThere(join(dotGit, 'HEAD'))) return dir;
    } catch { /* no `.git` here */ }
    if (dirname(dir) === dir) return null;
  }
}

/**
 * Why git must not write in `gitDir`, or null: a link in it leads where git
 * must not go, or a folder hides what it holds.
 *
 * Everything is read to the bottom but `objects/<2 hex>`. Those hold most of
 * the folders, and git never writes through a file there: it writes a
 * temporary file of a random name, then renames it. Naming the folders to read
 * instead missed `rr-cache` and `objects/pack`, and would miss the next one.
 */
function strayLink(gitDir: string): string | null {
  const seen = new Set<string>();
  const visit = (dir: string, prefix: string): string | null => {
    const store = prefix.toLowerCase() === 'objects/';
    // `refs` may be a link to the git directory or to its object store: met
    // under another name, they are read again, with nothing left out.
    const visited = `${prefix === '' ? 'top' : store ? 'store' : ''}:${dir}`;
    if (seen.has(visited)) return null;
    seen.add(visited);
    let entries: Dirent[];
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code;
      if (code === 'ENOENT' || code === 'ENOTDIR') return null;
      // Git still writes in a folder that can be entered and not listed.
      return `"${prefix || dir}" in the git directory cannot be read (${code}), so Timon cannot tell where git would write`;
    }
    for (const entry of entries) {
      const name = prefix + entry.name;
      const linked = entry.isSymbolicLink();
      const real = linked ? landing(join(dir, entry.name)) : join(dir, entry.name);
      if (linked && !timonHomeTreeWritable(real)) return `"${name}" in the git directory is a link to a folder git must not write, ${OWN_DATA}`;
      if (!(linked || entry.isDirectory()) || (store && /^[0-9a-f]{2}$/i.test(entry.name))) continue;
      const found = visit(real, `${name}/`);
      if (found) return found;
    }
    return null;
  };
  return visit(gitDir, '');
}

/** Whether Git LFS may store files away from where a plain repository keeps
 *  them. It runs as a filter, on reads (`status`) as well. */
function lfsMayBeElsewhere(root: string, entries: readonly GitConfigEntry[]): boolean {
  if (!entries.some((entry) => entry.key.startsWith('filter.lfs.'))) return false;
  // Without `.git/HEAD`, `.git` is a file: the folder it names is not known yet.
  return entries.some((entry) => entry.key === 'lfs.storage') || isThere(join(root, '.git', 'lfs')) || !isThere(join(root, '.git', 'HEAD'));
}

export type GitPlace =
  /** The call may run, with these variables. */
  | { env: Record<string, string> }
  | { refused: string }
  /** Git itself failed to say where it works: its own answer. */
  | { failed: ExecResult };

const OWN_DATA = 'Timon keeps its own data there';

/**
 * Decides where the call works, or refuses it. A generator, so that the
 * synchronous and the asynchronous adapters share one decision: it yields the
 * git reads it needs and is given their results.
 */
export function* gitPlace(
  args: readonly string[],
  cwd: string | undefined,
  entries: readonly GitConfigEntry[] | null,
): Generator<string[], GitPlace, ExecResult> {
  const { location, commandIndex } = parseCall(args);
  const reach = gitReach(args);
  // `--git-dir` is the daemon's own choice: the throwaway repositories of `forge-scratch.ts`.
  const named = location.some((arg) => /^--(git-dir|work-tree)(=|$)/.test(arg));
  const creates = args[commandIndex] === 'init' && !args.includes('--bare');
  if (named || (reach.tree === 'none' && !reach.store && !creates)) return { env: {} };
  const from = landing(resolve(gitWorkDir(args, cwd) ?? '.'));
  const env: Record<string, string> = {};

  if (creates) {
    // The daemon names the folder, but a `.git` waiting there may be a link,
    // and git makes the repository where it leads.
    const dotGit = join(resolve(from, positionals(args, commandIndex, INIT_VALUE_OPTIONS)[0] ?? '.'), '.git');
    if (!timonHomeTreeWritable(landing(dotGit))) return { refused: `git refused: no repository can be created at "${dotGit}", ${OWN_DATA}` };
    const stray = strayLink(landing(dotGit));
    return stray ? { refused: `git refused: ${stray}` } : { env };
  }

  let lfsAway = false;
  if (reach.tree !== 'none') {
    const root = workRoot(from);
    if (root === null || entries?.some((entry) => entry.key === 'core.worktree')) {
      const top = yield [...location, 'rev-parse', '--show-toplevel'];
      if (top.code !== 0) return { failed: top };
      if (root === null || !sameFolder(root, resolve(top.stdout.replace(/\r?\n$/, '')))) {
        return { refused: 'git refused: this repository keeps its files in another folder (core.worktree)' };
      }
    }
    if (reach.tree === 'write' && !timonHomeTreeWritable(root)) {
      return { refused: `git refused: "${root}" cannot be changed by git, ${OWN_DATA}` };
    }
    // `git submodule` is a script that finds its own way, and only reads here.
    if (args[commandIndex] !== 'submodule') env.GIT_WORK_TREE = root;
    lfsAway = lfsMayBeElsewhere(root, entries ?? []);
  }

  for (const folder of worktreeFolders(args)) {
    if (!timonHomeWritable(landing(resolve(from, folder)))) {
      return { refused: `git refused: "${folder}" cannot be a worktree, ${OWN_DATA}` };
    }
  }

  if (reach.store || lfsAway) {
    const dirs = yield [...location, 'rev-parse', '--absolute-git-dir', '--git-common-dir'];
    if (dirs.code !== 0) return { failed: dirs };
    const lines = dirs.stdout.replace(/\r?\n$/, '').split(/\r?\n/);
    if (lines.length !== 2) return { refused: 'git refused: the path of this repository holds a line break' };
    const [gitDir, commonDir] = lines.map((line) => landing(resolve(from, line))) as [string, string];
    for (const dir of reach.store ? new Set([gitDir, commonDir]) : []) {
      if (!timonHomeTreeWritable(dir)) return { refused: `git refused: the repository "${dir}" cannot be written, ${OWN_DATA}` };
      const stray = strayLink(dir);
      if (stray) return { refused: `git refused: ${stray}` };
    }
    if (entries?.some((entry) => entry.key.startsWith('filter.lfs.'))) {
      const set = entries.filter((entry) => entry.key === 'lfs.storage' && entry.value).map((entry) => entry.value!);
      for (const folder of ['lfs', ...set]) {
        const at = landing(resolve(commonDir, folder));
        const moved = at !== join(commonDir, 'lfs') && !timonHomeTreeWritable(at);
        if (moved || strayLink(at)) return { refused: `git refused: Git LFS would store files outside this repository ("${folder}"), ${OWN_DATA}` };
      }
    }
    if (!reach.store) return { env };
    // Later gits take `<format>://<path>` there, which puts the refs in any
    // folder. Unset, git answers with a code of its own and no value.
    const moved = (entries ?? []).some((entry) => entry.key === 'extensions.refstorage' && entry.value?.includes(':'))
      || (entries === null && (yield [...location, 'config', '--get-all', 'extensions.refStorage']).stdout.includes(':'));
    if (moved) return { refused: 'git refused: this repository keeps its refs in another folder (extensions.refStorage)' };
  }
  return { env };
}
