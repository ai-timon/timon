/**
 * The agent's extra folders (`BuildSpawnOpts.extraDirs`) as an ACP session takes them:
 * `additionalDirectories` of `session/new`, absolute paths the agent adds to its workspace.
 *
 * Only the `write` folders, never a `read` one. Kimi Code 2.10.1, the agent that announces the field,
 * makes no difference between reading and writing there: the folders join its workspace ("You can read,
 * write, search, and glob files in these directories"), and its own `git-cwd-write-approve` policy
 * approves a Write or an Edit anywhere in that workspace, without sending `session/request_permission`,
 * when the working directory is a git work tree. A `read` folder handed to it would become writable
 * without a card on every system the fence does not cover (Windows), and on the others the fence alone
 * would stand. Left out, a `read` folder is a path outside the session's workspace like any other: the
 * agent reaches it by its absolute path, under its own rules for such paths, and the fence keeps it
 * read-only where it applies.
 */
import * as nodePath from 'node:path';
import type { AcpRecord } from './transport.js';

/** The part of `node:path` the folders are normalised with: `path.win32` or `path.posix` in a test. */
export type AcpDirPath = Pick<typeof nodePath, 'isAbsolute' | 'resolve'>;

/**
 * `agentCapabilities.sessionCapabilities.additionalDirectories` of `initialize`, read as announced: an agent
 * that does not know the field may refuse the whole `session/new` for it.
 */
export function announcedAdditionalDirectories(init: AcpRecord): boolean {
  const caps = init.agentCapabilities;
  const session = caps !== null && typeof caps === 'object' && !Array.isArray(caps) ? (caps as AcpRecord).sessionCapabilities : null;
  const field = session !== null && typeof session === 'object' && !Array.isArray(session) ? (session as AcpRecord).additionalDirectories : null;
  return field !== null && typeof field === 'object' && !Array.isArray(field);
}

/**
 * The `write` folders of `extraDirs`, absolute and normalised by `path` (the host's by default), each once.
 * A relative path is dropped: the daemon checked every folder at this launch, so one would be a bug, and an
 * agent would resolve it against its own working directory.
 */
export function acpAdditionalDirectories(
  extraDirs: ReadonlyArray<{ path: string; mode: 'read' | 'write' }> | undefined,
  path: AcpDirPath = nodePath,
): string[] {
  const dirs: string[] = [];
  for (const dir of extraDirs ?? []) {
    if (dir.mode !== 'write' || !path.isAbsolute(dir.path)) continue;
    const resolved = path.resolve(dir.path);
    if (!dirs.includes(resolved)) dirs.push(resolved);
  }
  return dirs;
}
