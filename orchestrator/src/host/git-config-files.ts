/**
 * Which files git takes its settings from, in the repository of a call.
 *
 * `git-neutral.ts` reads the configuration once, makes it neutral, then lets git
 * start. That holds as long as git, and any git it starts, reads those same
 * settings again. A repository chooses where part of them lie, so two things
 * are asked of it here:
 *
 * - **No file of settings that depends on who reads it, or when.** `config` and
 *   `config.worktree` are ordinary files, never links. Neither they, the git
 *   directory nor a file they include are reached through a folder that leads
 *   elsewhere for each process (`/proc/self/cwd`, `/dev/fd`), nor are a pipe,
 *   which answers a different text each time.
 * - **No file of settings the command may write.** A merge brings files, then
 *   starts a git that reads the configuration again. What a command writes, and
 *   where, is not a list anyone can keep: a command that writes runs only when
 *   the repository includes no file at all, when its git directory is not among
 *   the files a branch may bring, and when its settings have no second name.
 *
 * A read keeps the includes (`include.path = ../.gitconfig`): it writes none of
 * them. The user's own configuration may include what it likes.
 *
 * Nothing here starts a git: it is asked before each call that reads settings.
 * More folders are looked at than git would use, never fewer. Left open: a file
 * swapped between this check, the read and the call.
 */
import { lstatSync, statSync, type Stats } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { gitWorkDir, parseCall, TRUSTED_SCOPES, type GitConfigEntry } from './git-neutral.js';
import { follow, gitDirsAbove, gitReach, isThere, landing, named, placeText, UNREADABLE, workRoot, worktreeFolders } from './git-place.js';

/** The settings of a repository: `config` in the common folder, `config.worktree` in both. */
type Repository = { gitDir: string; commonDir: string };

const UNTOLD = 'so Timon cannot tell which settings git would read';
const TERMINAL = 'Git in a terminal still does it';

/** The folders the call reads settings in. */
function folders(args: readonly string[], cwd: string | undefined): string[] {
  const from = resolve(gitWorkDir(args, cwd) ?? '.');
  return [from, ...worktreeFolders(args).map((folder) => resolve(from, folder)).filter(isThere)].map((folder) => landing(folder));
}

/** The value of `--git-dir`, which the daemon's own throwaway repositories use. */
function givenGitDir(args: readonly string[]): string | null {
  const { location } = parseCall(args);
  const at = location.findIndex((arg) => arg === '--git-dir' || arg.startsWith('--git-dir='));
  if (at < 0) return null;
  return location[at] === '--git-dir' ? location[at + 1] ?? null : location[at]!.slice('--git-dir='.length);
}

/** Every repository git may find from `from`, or why that cannot be told. */
function repositories(args: readonly string[], from: string): Repository[] | string {
  const out: Repository[] = [];
  const given = givenGitDir(args);
  for (const gitDir of given === null ? gitDirsAbove(from) : [follow(from, given)]) {
    if (gitDir.includes(UNREADABLE)) return `the git directory of "${from}" is behind a path that changes with each program, ${UNTOLD}`;
    const pointer = join(gitDir, 'commondir');
    const linked = isThere(pointer);
    if (!isThere(join(gitDir, 'HEAD')) || !(linked || isThere(join(gitDir, 'objects')))) continue;
    if (linked && !lstatSync(pointer).isFile()) return `"${pointer}" is not an ordinary file, ${UNTOLD}`;
    const commonDir = linked ? follow(gitDir, named(placeText(pointer, true) ?? '')) : gitDir;
    if (commonDir.includes(UNREADABLE)) return `"${pointer}" names a path that changes with each program, ${UNTOLD}`;
    out.push({ gitDir, commonDir });
  }
  return out;
}

export function configFiles({ gitDir, commonDir }: Repository): string[] {
  return [join(commonDir, 'config'), join(commonDir, 'config.worktree'), join(gitDir, 'config.worktree')];
}

/** Whether a branch may bring files in `dir`: git writes none below a `.git`, and anywhere else. */
function tracked(root: string, dir: string): boolean {
  const path = relative(root, dir);
  const parts = path.split(sep);
  return !isAbsolute(path) && parts[0] !== '..' && !parts.includes('.git');
}

const told = (check: () => string | null): string | null => {
  try {
    return check();
  } catch (err) {
    return `the git directory cannot be read (${(err as NodeJS.ErrnoException).code ?? 'error'}), ${UNTOLD}`;
  }
};

/** Why the settings of the call cannot be read, or null. Asked before the read. */
export function gitConfigFilesProblem(args: readonly string[], cwd: string | undefined): string | null {
  const reach = gitReach(args);
  const writes = reach.store || reach.tree === 'write';
  return told(() => {
    for (const from of folders(args, cwd)) {
      if (from.includes(UNREADABLE)) return `the folder git would work in changes with each program, ${UNTOLD}`;
      const found = repositories(args, from);
      if (typeof found === 'string') return found;
      const root = reach.tree === 'write' ? workRoot(from) : null;
      for (const repository of found) {
        for (const file of configFiles(repository)) {
          const stat = lstatSync(file, { throwIfNoEntry: false });
          if (stat?.isSymbolicLink()) return `"${file}" is a link, ${UNTOLD}`;
          if (stat && !stat.isFile()) return `"${file}" is not an ordinary file, ${UNTOLD}`;
          if (writes && stat && stat.nlink > 1) return `"${file}" has a second name on the disk (a hard link), which git could write through; ${TERMINAL}`;
        }
        if (root !== null && [repository.gitDir, repository.commonDir].some((dir) => tracked(root, dir))) {
          return `the git directory of "${root}" is among the files a branch may change; ${TERMINAL}`;
        }
      }
    }
    return null;
  });
}

/** A path Windows reads from the folder a drive is at, or hands to a device. */
const WINDOWS_ODD_PATH = /^([A-Za-z]:(?![\\/])|[\\/]{2}[.?][\\/])/;
/** More folders than any repository spreads its settings over. */
const MOST_FOLDERS = 64;

/**
 * Why the files the repository includes rule the call out, or null. Asked once
 * its settings are read.
 *
 * The listing does not say which file holds an `include.path`, which a relative
 * one depends on: each is followed from every folder that holds settings.
 */
export function gitIncludeProblem(
  args: readonly string[],
  cwd: string | undefined,
  entries: readonly GitConfigEntry[],
  // Git for Windows takes the user's folder when `HOME` is not set.
  home: string | undefined = process.platform === 'win32' ? homedir() : undefined,
): string | null {
  const paths = entries.filter((entry) => entry.key === 'include.path' && !TRUSTED_SCOPES.has(entry.scope)).map((entry) => entry.value ?? '');
  if (paths.length === 0) return null;
  const reach = gitReach(args);
  if (reach.store || reach.tree === 'write') {
    return `the repository configuration includes another file (include.path), which this command could change while it runs; such a setting belongs in your own ~/.gitconfig, and ${TERMINAL}`;
  }
  return told(() => {
    const bases = new Set<string>();
    for (const from of folders(args, cwd)) {
      const found = repositories(args, from);
      if (typeof found === 'string') return found;
      for (const { gitDir, commonDir } of found) bases.add(gitDir).add(commonDir);
    }
    // A set is walked to its end, what is added on the way included.
    for (const base of bases) {
      for (const path of paths) {
        const refused = `the repository configuration includes "${path}", ${UNTOLD}`;
        // `~user/` and `%(prefix)/` are git's to expand.
        if (/^(~[^/\\]|%\()/.test(path) || WINDOWS_ODD_PATH.test(path) || (path.startsWith('~') && !home)) return refused;
        const spelled = path.startsWith('~') ? `${home}${path.slice(1)}` : path;
        const place = follow(base, spelled);
        if (place.includes(UNREADABLE)) return refused;
        let stat: Stats | undefined;
        try { stat = statSync(place, { throwIfNoEntry: false }); } catch { /* git reads no better */ }
        if (!stat) continue;
        if (!stat.isFile()) return refused;
        // What that file includes is relative to the folder it was named in.
        bases.add(follow(base, dirname(spelled)));
        if (bases.size > MOST_FOLDERS) return refused;
      }
    }
    return null;
  });
}

/** The folder a call is made to work in, so that its settings are read from
 *  there too; `gitPlace` gives the same to the call itself. */
export function gitScanTree(args: readonly string[], cwd: string | undefined): string | null {
  const { location, commandIndex } = parseCall(args);
  if (gitReach(args).tree === 'none' || args[commandIndex] === 'submodule' || location.some((arg) => /^--(git-dir|work-tree)(=|$)/.test(arg))) return null;
  return workRoot(landing(resolve(gitWorkDir(args, cwd) ?? '.')));
}

/** Why the submodules of the worktree at `toplevel` cannot be named before the
 *  call, or null: its `.gitmodules` is read again by git. */
export function gitmodulesProblem(toplevel: string): string | null {
  const file = join(toplevel, '.gitmodules');
  const stat = lstatSync(file, { throwIfNoEntry: false });
  return stat && !stat.isFile() ? `"${file}" is not an ordinary file, so Timon cannot tell which submodules git would find` : null;
}
