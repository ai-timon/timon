/**
 * What the arguments of a git call say: its command, the folder it works in and
 * what it may touch. Read by `git-neutral.ts`, `git-place.ts` and
 * `git-config-files.ts`, which each judge the call; nothing here looks at the disk.
 */
import { posix, win32 } from 'node:path';

type ParsedCall = {
  /** Options before the subcommand that say WHERE git works (`-C`, `--git-dir`…). */
  location: string[];
  /** Index of the subcommand in `args`, -1 when there is none (`--version`). */
  commandIndex: number;
};

const GLOBAL_WITH_VALUE: ReadonlySet<string> = new Set(['-C', '-c', '--git-dir', '--work-tree', '--namespace']);
const LOCATION_OPTIONS: ReadonlySet<string> = new Set(['-C', '--git-dir', '--work-tree', '--namespace', '--bare']);

export function parseCall(args: readonly string[]): ParsedCall {
  const location: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]!;
    if (!arg.startsWith('-')) return { location, commandIndex: i };
    const name = arg.includes('=') ? arg.slice(0, arg.indexOf('=')) : arg;
    const takesNext = !arg.includes('=') && GLOBAL_WITH_VALUE.has(arg);
    if (LOCATION_OPTIONS.has(name)) location.push(...(takesNext ? [arg, args[i + 1] ?? ''] : [arg]));
    if (takesNext) i++;
  }
  return { location, commandIndex: -1 };
}

/** The folder git works in: the last `-C`, resolved against `cwd`. */
export function gitWorkDir(args: readonly string[], cwd: string | undefined, platform: NodeJS.Platform = process.platform): string | undefined {
  const p = platform === 'win32' ? win32 : posix;
  const { location } = parseCall(args);
  let dir = cwd;
  for (let i = 0; i < location.length; i++) {
    if (location[i] === '-C' && location[i + 1]) dir = dir ? p.resolve(dir, location[i + 1]!) : location[i + 1];
  }
  return dir;
}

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

/** What follows the command and is neither an option nor the value of one. */
export function positionals(args: readonly string[], commandIndex: number, valueOptions: ReadonlySet<string>): string[] {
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
