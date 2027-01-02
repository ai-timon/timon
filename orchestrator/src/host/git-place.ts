/**
 * Where the daemon's own `git` may write, and read.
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
 * - **Files inside the git directory that name a place**: a symbolic ref is a
 *   path git creates, and may climb out of the folder with `..`, without any
 *   link; `commondir` says where the refs of a linked worktree are.
 * - **Paths that lead elsewhere for each process** (`/proc/self/cwd`): what the
 *   daemon finds behind one is not what git would. None is followed.
 *
 * Reading goes the same ways, and shows one thing: git prints what a ref holds
 * when it looks like an object id. Nothing Timon keeps has the 40 digits of an
 * ordinary repository, but its token has the 64 of a SHA-256 one. Only the
 * reads of those repositories are checked (`mayHaveLongIds`).
 *
 * The Timon home is judged by `timon-home-files.ts`, like the file routes.
 *
 * Left open: a file or a link swapped between the check and the call, and a
 * link to a place outside the Timon home (`git-new-workdir` makes such
 * repositories).
 */
import { closeSync, constants, fstatSync, lstatSync, openSync, readdirSync, readFileSync, readlinkSync, readSync, realpathSync, type Dirent } from 'node:fs';
import { basename, dirname, isAbsolute, join, parse, resolve, sep } from 'node:path';
import { sameFolder, timonHomeTreeWritable, timonHomeWritable } from '../timon-home-files.js';
import { gitWorkDir, parseCall, type GitConfigEntry } from './git-neutral.js';
import { configFiles } from './git-config-files.js';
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

/** What Node shows for the bytes of a name that is no text. Git opens the real
 *  name, which nothing here can. */
export const UNREADABLE = '\uFFFD';

/** As many links as Linux follows in one path. */
const MOST_LINKS = 40;

/**
 * Whether `path` goes through a folder that leads elsewhere for each process:
 * `/proc/self/cwd` is where the program asking runs, `/dev/fd` what it has open.
 * The system would answer for the daemon, not for git: the links are followed by
 * hand. Windows has no such folder.
 */
function dependsOnProcess(path: string): boolean {
  if (process.platform === 'win32') return false;
  const left = path.split('/').reverse();
  let at = '/';
  for (let links = 0; left.length > 0;) {
    const part = left.pop()!;
    if (part === '' || part === '.') continue;
    if (part === '..') { at = dirname(at); continue; }
    at = join(at, part);
    const known = at.toLowerCase();
    if (known === '/proc') return true;
    // The empty device and the folder kept in memory are the same for all.
    if (dirname(known) === '/dev' && known !== '/dev/null' && known !== '/dev/shm') return true;
    if (!isLink(at)) continue;
    if (++links > MOST_LINKS) return true;
    let link: string;
    try { link = readlinkSync(at); } catch { return true; }
    at = link.startsWith('/') ? '/' : dirname(at);
    left.push(...link.split('/').reverse());
  }
  return false;
}

/** Where a write to `path` lands: every link followed, a dangling one included,
 *  since writing through it creates what it names. `UNREADABLE` when that
 *  cannot be told: `steps` is shared by all the links on the way, which may
 *  name each other many times. */
export function landing(path: string, steps = { left: 256 }): string {
  if (dependsOnProcess(path)) return UNREADABLE;
  try { return realpathSync.native(path); } catch { /* something on the way does not exist */ }
  const parent = dirname(path);
  if (parent === path) return path;
  if (steps.left-- <= 0) return UNREADABLE;
  const at = join(landing(parent, steps), basename(path));
  let link: string;
  try { link = readlinkSync(at); } catch { return at; }
  return follow(dirname(at), link, steps);
}

/** Where `target`, as a link or a file of git's spells it, leads from the real
 *  folder `base`. Step by step: after a link, `..` is the parent of where it
 *  leads, which `resolve` does not know. */
export function follow(base: string, target: string, steps = { left: 256 }): string {
  const { root } = parse(target);
  let at = root ? resolve(base, root) : base;
  for (const part of target.slice(root.length).split(sep === '\\' ? /[\\/]/ : '/')) {
    if (part === '' || part === '.') continue;
    at = part === '..' ? dirname(at) : landing(join(at, part), steps);
    if (at.includes(UNREADABLE)) return UNREADABLE;
  }
  return at;
}

/** Whether git may reach `place`, a result of `landing`, and all it holds. */
function allowed(place: string): boolean {
  return !place.includes(UNREADABLE) && timonHomeTreeWritable(place);
}

/** Something has that name, a dangling link included (an old `HEAD` is one). */
export function isThere(path: string): boolean {
  try { return lstatSync(path, { throwIfNoEntry: false }) !== undefined; } catch { return false; }
}

function isLink(path: string): boolean {
  try { return lstatSync(path, { throwIfNoEntry: false })?.isSymbolicLink() ?? false; } catch { return false; }
}

/** The folder whose files the repository of `from` tracks: the nearest one
 *  holding a `.git` git would accept. Null inside a bare repository or none. */
export function workRoot(from: string): string | null {
  for (let dir = from; ; dir = dirname(dir)) {
    const dotGit = join(dir, '.git');
    try {
      // git stops at a `.git` file, and walks past a folder that is no repository.
      if (!lstatSync(realpathSync.native(dotGit)).isDirectory() || isThere(join(dotGit, 'HEAD'))) return dir;
    } catch { /* no `.git` here */ }
    if (dirname(dir) === dir) return null;
  }
}

/** Read of every file at first. No system takes a longer path, but git drops the
 *  blanks around the one a file holds: the file itself may be longer. */
const LONGEST_PATH = 4096;
const head = Buffer.alloc(LONGEST_PATH + 1);
/** Largest file searched for a place or a setting. */
const LARGEST_FILE = 1024 * 1024;
// A pipe with nobody at the other end would stop the daemon.
const READ_NOW = constants.O_RDONLY | (constants.O_NONBLOCK ?? 0);

/** The text of a file that may name a place, `latin1` so that no byte is lost.
 *  Null for any other long file, unless it is `wanted`, and for one that cannot
 *  be read: git runs under the same account and reads no better. Throws when
 *  nothing can be told. */
export function placeText(path: string, wanted = false): string | null {
  let fd: number | undefined;
  try {
    fd = openSync(path, READ_NOW);
    const size = readSync(fd, head, 0, head.length, 0);
    const start = head.toString('latin1', 0, size);
    if (size <= LONGEST_PATH) return start;
    const stat = fstatSync(fd);
    if (!stat.isFile() || !(wanted || start.startsWith('ref:'))) return null;
    if (stat.size > LARGEST_FILE) throw Object.assign(new Error('file too large'), { code: 'EFBIG' });
    return readFileSync(fd, 'latin1');
  } catch (err) {
    // Out of descriptors, or a failing disk: nothing is known of the file.
    if (['EMFILE', 'ENFILE', 'ENOMEM', 'EIO', 'EFBIG'].includes((err as NodeJS.ErrnoException).code ?? '')) throw err;
    return null;
  } finally {
    if (fd !== undefined) closeSync(fd);
  }
}

/** A symbolic ref whose target climbs: git makes a path of it as it stands.
 *  Windows splits it on both bars, and drops what ends a folder's name. */
function climbs(text: string): boolean {
  if (!text.startsWith('ref:')) return false;
  const target = text.slice('ref:'.length).trim();
  return target.length <= LONGEST_PATH && target.split(/[\\/]/).some((part) => /^\.\.[. ]*$/.test(part));
}

/** The path a `commondir` or a `.git` file holds. */
export const named = (text: string) => Buffer.from(text, 'latin1').toString().replace(/[\r\n]+$/, '');

/**
 * Why git must not work in `gitDir`, or null: a link, a ref or a `commondir` in
 * it leads where git must not go, or a folder hides what it holds.
 *
 * Everything is read to the bottom, every file opened, with nothing left out:
 * a symbolic ref may name any file of the git directory, so git may reach each
 * of them. Each list of what to read, then of what to skip, missed some
 * (`rr-cache`, `objects/pack`, `objects/<2 hex>`).
 *
 * `settings`: the files the configuration was read from. Git must find no other
 * name for one of them, such as a `MERGE_MSG` that leads there.
 */
function strayPlace(gitDir: string, seen = new Set<string>(), settings: readonly string[] = []): string | null {
  const visit = (dir: string, prefix: string): string | null => {
    if (seen.has(dir)) return null;
    seen.add(dir);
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
      const folder = entry.isDirectory();
      if ((linked || folder) && name.includes(UNREADABLE)) return `"${name}" in the git directory has a name that is no text, so Timon cannot tell where it leads`;
      const real = linked ? landing(join(dir, entry.name)) : join(dir, entry.name);
      if (linked && !allowed(real)) return `"${name}" in the git directory is a link to a place git must not reach, ${OWN_DATA}`;
      if (linked && settings.includes(real)) return `"${name}" in the git directory is a link to the settings of this repository`;
      const isCommon = entry.name.toLowerCase() === 'commondir';
      const text = linked || entry.isFile() ? placeText(real, isCommon) : null;
      if (text !== null && climbs(text)) return `"${name}" in the git directory is a ref that leads out of it`;
      let found = linked || folder ? visit(real, `${name}/`) : null;
      if (!found && text !== null && isCommon) {
        const common = follow(dir, named(text));
        found = allowed(common) ? visit(common, `${name}/`) : `"${name}" in the git directory names a place git must not reach, ${OWN_DATA}`;
      }
      if (found) return found;
    }
    return null;
  };
  try {
    return visit(gitDir, '');
  } catch (err) {
    return `the git directory cannot be read (${(err as NodeJS.ErrnoException).code ?? 'error'}), so Timon cannot tell where git would write`;
  }
}

/** The git directories a command run in `from` may find: a folder that looks
 *  like one and is not sends git further up, so each one on the way counts. */
export function* gitDirsAbove(from: string): Generator<string> {
  for (let dir = from; ; dir = dirname(dir)) {
    yield dir;
    const dotGit = join(dir, '.git');
    const text = placeText(dotGit, true) ?? '';
    const at = landing(dotGit);
    yield text.startsWith('gitdir:') && !at.includes(UNREADABLE) ? follow(dir, named(text.slice('gitdir:'.length).trimStart())) : at;
    if (dirname(dir) === dir) return;
  }
}

/**
 * Whether the repository of `from` may have object ids of 64 digits. Asked
 * before every read, so without starting a git: that format is only set in the
 * `config` file itself, never through an `include`.
 */
function mayHaveLongIds(from: string): boolean {
  try {
    for (const gitDir of gitDirsAbove(from)) {
      const common = placeText(join(gitDir, 'commondir'), true);
      const dir = common === null ? gitDir : follow(gitDir, named(common));
      if (dir.includes(UNREADABLE) || /objectformat/i.test(placeText(join(dir, 'config'), true) ?? '')) return true;
    }
    return false;
  } catch {
    return true;
  }
}

/** Whether Git LFS may store files away from where a plain repository keeps
 *  them. It runs as a filter, on reads (`status`) as well. */
function lfsMayBeElsewhere(root: string, entries: readonly GitConfigEntry[]): boolean {
  if (!entries.some((entry) => entry.key.startsWith('filter.lfs.'))) return false;
  if (entries.some((entry) => entry.key === 'lfs.storage')) return true;
  // Git walks past a `.git` that is no repository: those above count as well.
  for (let dir = root; ; dir = dirname(dir)) {
    const dotGit = join(dir, '.git');
    // Without `HEAD`, `.git` is a file: the folder it names is not known yet.
    if (isThere(dotGit) && (isThere(join(dotGit, 'lfs')) || !isThere(join(dotGit, 'HEAD')))) return true;
    if (dirname(dir) === dir) return false;
  }
}

/**
 * Why `git worktree` must not run, or null. It starts a git in another
 * worktree, under the configuration of that one, and only the folders
 * `worktreeFolders` names were read beforehand.
 *
 * `add`: nothing can be read in a worktree that does not exist, so git writes
 * no file there (`--no-checkout`). A later git still updates its refs there,
 * which may run a hook of the configuration. Nothing makes that configuration
 * another one: a repository that includes a file runs no command that writes
 * (`git-config-files.ts`).
 *
 * `remove`: git first takes its argument for the END of a worktree's path, and
 * those paths are files a mission writes. Another one it may pick is refused.
 */
function* worktreeProblem(
  args: readonly string[],
  location: readonly string[],
): Generator<string[], string | { failed: ExecResult } | null, ExecResult> {
  const { commandIndex } = parseCall(args);
  const action = args[commandIndex + 1];
  if (action === 'add') {
    return args[commandIndex + 2] === '--no-checkout' ? null : 'the files of a new worktree are written by a second call, once its settings can be read';
  }
  if (action !== 'remove') return null;
  const [folder] = worktreeFolders(args);
  if (folder === undefined) return null;
  const spelled = (path: string) => path.replaceAll('\\', '/').toLowerCase();
  if (!isAbsolute(folder) || spelled(folder).split('/').includes('..')) return `a worktree is removed by its full path, not "${folder}"`;
  const list = yield [...location, 'worktree', 'list', '--porcelain'];
  if (list.code !== 0) return { failed: list };
  // Every line, whatever it starts with: a path may hold a line break.
  const other = list.stdout.split('\n').some((line) => spelled(line).endsWith(`/${spelled(folder)}`));
  return other ? `another worktree of this repository has a path that ends with "${folder}", and git would take one for the other` : null;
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
  // `--git-dir` is the daemon's own choice: the throwaway repositories of
  // `forge-scratch.ts`, in a folder of the Timon home a mission may write. Their
  // place is known, what they hold is checked like the rest.
  const scratch = location.some((arg) => /^--(git-dir|work-tree)(=|$)/.test(arg));
  const command = args[commandIndex];
  // The daemon clones nothing, and git clones into an empty folder only.
  if (command === undefined || command === 'clone') return { env: {} };
  const from = landing(resolve(gitWorkDir(args, cwd) ?? '.'));
  const env: Record<string, string> = {};

  if (command === 'init') {
    // The daemon names the folder, but a `.git` waiting there may be a link,
    // and git makes the repository where it leads.
    const folder = resolve(from, positionals(args, commandIndex, INIT_VALUE_OPTIONS)[0] ?? '.');
    // The daemon's own scratch repositories are bare, in a folder just made.
    const bare = args.includes('--bare');
    const at = bare ? folder : join(folder, '.git');
    if (bare ? isLink(at) : !allowed(landing(at))) return { refused: `git refused: no repository can be created at "${at}", ${OWN_DATA}` };
    const stray = strayPlace(landing(at));
    return stray ? { refused: `git refused: ${stray}` } : { env };
  }

  const checked = reach.store || scratch || mayHaveLongIds(from);
  let lfsAway = false;
  if (reach.tree !== 'none' && !scratch) {
    const root = workRoot(from);
    if (root === null || entries?.some((entry) => entry.key === 'core.worktree')) {
      const top = yield [...location, 'rev-parse', '--show-toplevel'];
      if (top.code !== 0) return { failed: top };
      if (root === null || !sameFolder(root, resolve(top.stdout.replace(/\r?\n$/, '')))) {
        return { refused: 'git refused: this repository keeps its files in another folder (core.worktree)' };
      }
    }
    if (reach.tree === 'write' && !allowed(root)) {
      return { refused: `git refused: "${root}" cannot be changed by git, ${OWN_DATA}` };
    }
    // `git submodule` is a script that finds its own way, and only reads here.
    if (args[commandIndex] !== 'submodule') env.GIT_WORK_TREE = root;
    lfsAway = lfsMayBeElsewhere(root, entries ?? []);
  }

  if (command === 'worktree') {
    const problem = yield* worktreeProblem(args, location);
    if (typeof problem === 'string') return { refused: `git refused: ${problem}` };
    if (problem) return problem;
  }
  for (const folder of worktreeFolders(args)) {
    if (!timonHomeWritable(landing(resolve(from, folder)))) {
      return { refused: `git refused: "${folder}" cannot be a worktree, ${OWN_DATA}` };
    }
  }

  if (checked || lfsAway) {
    const dirs = yield [...location, 'rev-parse', '--absolute-git-dir', '--git-common-dir'];
    // A read that needs no repository (`config --global`, `ls-remote <url>`) goes on.
    if (dirs.code !== 0) return reach.store || lfsAway || dirs.timedOut ? { failed: dirs } : { env };
    const lines = dirs.stdout.replace(/\r?\n$/, '').split(/\r?\n/);
    if (lines.length !== 2) return { refused: 'git refused: the path of this repository holds a line break' };
    const [gitDir, commonDir] = lines.map((line) => landing(resolve(from, line))) as [string, string];
    const seen = new Set<string>();
    const settings = reach.store ? configFiles({ gitDir, commonDir }) : [];
    for (const dir of checked ? [gitDir, commonDir] : []) {
      if (reach.store && !scratch && !allowed(dir)) return { refused: `git refused: the repository "${dir}" cannot be written, ${OWN_DATA}` };
      const stray = strayPlace(dir, seen, settings);
      if (stray) return { refused: `git refused: ${stray}` };
    }
    // Git finds the repository of a worktree as `../..` from its folder there.
    const worktrees = join(commonDir, 'worktrees');
    if (command === 'worktree' && landing(worktrees) !== worktrees) return { refused: 'git refused: "worktrees" in the git directory is a link, so a worktree would belong to another repository' };
    if (entries?.some((entry) => entry.key.startsWith('filter.lfs.'))) {
      const set = entries.filter((entry) => entry.key === 'lfs.storage' && entry.value).map((entry) => entry.value!);
      // Git LFS tidies the path before it follows it, the system does not.
      for (const [folder, at] of ['lfs', ...set].flatMap((name) => [[name, landing(resolve(commonDir, name))], [name, follow(commonDir, name)]] as const)) {
        const moved = at !== join(commonDir, 'lfs') && !allowed(at);
        if (moved || strayPlace(at)) return { refused: `git refused: Git LFS would store files outside this repository ("${folder}"), ${OWN_DATA}` };
      }
    }
    if (!reach.store) return { env };
    // Later gits take `<format>://<path>` there, which puts the refs in any
    // folder. Every call that writes a ref comes with its configuration.
    if (entries?.some((entry) => entry.key === 'extensions.refstorage' && entry.value?.includes(':'))) return { refused: 'git refused: this repository keeps its refs in another folder (extensions.refStorage)' };
  }
  return { env };
}
