/**
 * What the file routes of an agent, and the daemon's own git, may touch under
 * the Timon home.
 *
 * An agent's folder can hold the Timon home (a project registered on the
 * user's home) or lie inside it (a worktree, the shared workspace). Everything
 * else there is the daemon's own state, each part of it written by routes that
 * judge what they are given: a raw file access is no way around them, whoever
 * asks. An allow-list, like the mission fence (`MISSION_TIMON_ZONES`), so a
 * private file added tomorrow is refused without being named here.
 */
import { lstatSync, realpathSync, statSync, type BigIntStats } from 'node:fs';
import { dirname, relative, resolve, sep } from 'node:path';
import { SERIES_WORKTREES_ENTRY } from './host/isolation.js';
import { TIMON_HOME } from './paths.js';

/** Folders of the Timon home that hold working folders. */
const WORKING_ENTRIES: readonly string[] = ['worktrees', SERIES_WORKTREES_ENTRY, 'workspace', 'workflows'];
/** Folders that are read besides: what describes agents, skills and projects. */
const READABLE_ENTRIES: readonly string[] = ['agents', 'skills', 'projects'];

type Stat = (path: string) => BigIntStats | undefined;
const followed: Stat = (path) => {
  try { return statSync(path, { bigint: true, throwIfNoEntry: false }); } catch { return undefined; }
};
const entry: Stat = (path) => {
  try { return lstatSync(path, { bigint: true, throwIfNoEntry: false }); } catch { return undefined; }
};

/**
 * The same folder under two spellings. Compared by identity and not only by
 * path: another case, a Windows short name or a macOS `/System/Volumes/Data`
 * path all resolve to a string that differs.
 */
function same(a: string, b: string, stat: Stat): boolean {
  if (a === b) return true;
  const [one, two] = [stat(a), stat(b)];
  return one !== undefined && two !== undefined && one.ino !== 0n && one.ino === two.ino && one.dev === two.dev;
}

/** The same existing folder, whatever its two spellings. */
export function sameFolder(a: string, b: string): boolean {
  return same(a, b, followed);
}

/** `path` and every folder above it, deepest first. */
function lineage(path: string): string[] {
  const out = [resolve(path)];
  for (let at = out[0]!; dirname(at) !== at;) out.push(at = dirname(at));
  return out;
}

/** Where `target` sits below the Timon home (`[]` for the home itself), or `null` outside it. */
function segmentsInTimonHome(target: string): string[] | null {
  const home = resolve(TIMON_HOME);
  const root = lineage(target).find((at) => same(at, home, followed));
  return root === undefined ? null : relative(root, resolve(target)).split(sep).filter(Boolean);
}

/** Whether the file routes may read `target`, a path whose links are already resolved. */
export function timonHomeReadable(target: string): boolean {
  const segments = segmentsInTimonHome(target);
  // The home itself may be listed: that gives the names in it, no content.
  if (segments === null || segments.length === 0) return true;
  return WORKING_ENTRIES.includes(segments[0]!) || READABLE_ENTRIES.includes(segments[0]!);
}

/** Whether the file routes may create, change or remove `target`, whose parent's links are already resolved. */
export function timonHomeWritable(target: string): boolean {
  const segments = segmentsInTimonHome(target);
  // A working zone holds the folders of many: only what is inside it is written.
  if (segments !== null) return segments.length > 1 && WORKING_ENTRIES.includes(segments[0]!);
  return !holdsTimonHome(target);
}

/** Whether git may write anything below `root`, a path whose links are already resolved (`host/git-place.ts`). */
export function timonHomeTreeWritable(root: string): boolean {
  const segments = segmentsInTimonHome(root);
  return segments === null ? !holdsTimonHome(root) : WORKING_ENTRIES.includes(segments[0] ?? '');
}

/** Removing or moving `target` would take the Timon home with it, by its real place or by a link leading to it. */
function holdsTimonHome(target: string): boolean {
  const home = resolve(TIMON_HOME);
  let real = home;
  try { real = realpathSync.native(home); } catch { /* not created yet: its name is enough */ }
  return [...lineage(home), ...lineage(real)].some((at) => same(at, resolve(target), entry));
}
