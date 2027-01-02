/**
 * One value for what a working folder holds: the commit it sits on, and every
 * change not committed yet, new files included. Two equal values mean that nothing
 * moved between them, or that it all came back.
 *
 * The contents are read here rather than asked from `git diff`: a diff says nothing
 * of an untracked file, and its size has no bound.
 */
import { createHash } from 'node:crypto';
import { lstat, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { checkCwd } from './cwd-check.js';
import { execFileHost } from './host/index.js';

const TIMEOUT_MS = 10_000;
/** Beyond either, a file counts by its size and date: an agent can leave gigabytes of output. */
const MAX_READ_BYTES = 4 * 1024 * 1024;
const MAX_READ_FILES = 2_000;

async function git(cwd: string, args: string[]): Promise<string> {
  const { stdout } = await execFileHost('git', ['-C', cwd, ...args], { timeout: TIMEOUT_MS, maxBuffer: 32 * 1024 * 1024 });
  return stdout;
}

/** The paths of `git status --porcelain=v1 -z`. A rename names two: the old one is gone, and reads as such. */
function pathsOf(status: string): string[] {
  const fields = status.split('\0').filter(Boolean);
  const paths: string[] = [];
  for (let i = 0; i < fields.length; i++) {
    const field = fields[i]!;
    paths.push(field.slice(3));
    if (/[RC]/.test(field.slice(0, 2))) i++;
  }
  return paths;
}

/** `null` outside a repository, and when git does not answer: nothing is known then. */
export async function gitWorkState(cwd: string | null | undefined): Promise<string | null> {
  if (!cwd || !checkCwd(cwd).ok) return null;
  try {
    const top = (await git(cwd, ['rev-parse', '--show-toplevel'])).replace(/\r?\n$/, '');
    // A repository without a commit has no HEAD yet.
    const head = await git(cwd, ['rev-parse', '--verify', 'HEAD']).catch(() => '');
    const status = await git(cwd, ['status', '--porcelain=v1', '-z', '--untracked-files=all']);
    const hash = createHash('sha256').update(head).update('\0').update(status);
    let read = 0;
    for (const path of pathsOf(status)) {
      const file = resolve(top, path);
      const stat = await lstat(file).catch(() => null);
      // A deleted file is told by its status, a link or a nested repository by its name.
      if (!stat?.isFile()) continue;
      hash.update('\0').update(path).update('\0');
      if (stat.size > MAX_READ_BYTES || ++read > MAX_READ_FILES) hash.update(`${stat.size}:${stat.mtimeMs}`);
      else hash.update(await readFile(file).catch(() => 'unreadable'));
    }
    return hash.digest('hex');
  } catch {
    return null;
  }
}
