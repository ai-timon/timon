import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { TestContext } from 'node:test';
import { linkDirectory } from '../../src/host/directory-link.js';

export { linkDirectory };

export const FILE_SYMLINK_SKIP_REASON =
  'symbolic links require Developer Mode or SeCreateSymbolicLinkPrivilege on Windows';

let fileSymlinkSupport: boolean | undefined;

/**
 * Whether this process can create a file symbolic link on disk.
 * Probed once: Windows refuses `symlinkSync(..., 'file')` with EPERM unless
 * Developer Mode or SeCreateSymbolicLinkPrivilege is enabled.
 */
export function canCreateFileSymlink(): boolean {
  if (fileSymlinkSupport !== undefined) return fileSymlinkSupport;
  const dir = mkdtempSync(join(tmpdir(), 'timon-symlink-probe-'));
  try {
    const target = join(dir, 'target');
    writeFileSync(target, '');
    symlinkSync(target, join(dir, 'link'), 'file');
    fileSymlinkSupport = true;
  } catch (err) {
    if (process.platform === 'win32' && (err as NodeJS.ErrnoException).code === 'EPERM') {
      fileSymlinkSupport = false;
    } else {
      throw err;
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  return fileSymlinkSupport;
}

/**
 * Value for `node:test`'s `{ skip }` option when a test requires a real
 * symbolic link (file symlink, relative symlink, or non-junction link).
 */
export function skipWithoutFileSymlinks(): string | false {
  return canCreateFileSymlink() ? false : FILE_SYMLINK_SKIP_REASON;
}

/**
 * Creates a symbolic link (`file` by default). On Windows without symlink
 * privileges (EPERM), skips the current test with a stated reason and returns
 * `false`. Any other error is rethrown.
 */
export function linkFileOrSkip(
  t: TestContext,
  target: string,
  destination: string,
  type: 'file' | 'dir' = 'file',
): boolean {
  try {
    symlinkSync(target, destination, type);
    return true;
  } catch (err) {
    if (process.platform === 'win32' && (err as NodeJS.ErrnoException).code === 'EPERM') {
      t.skip(FILE_SYMLINK_SKIP_REASON);
      return false;
    }
    throw err;
  }
}

/**
 * Links a directory using a junction on Windows (no privileges required) and a
 * directory symlink elsewhere. Ignores EEXIST only, never EPERM or other errors.
 */
export function linkDirectoryIfMissing(target: string, destination: string): void {
  try {
    linkDirectory(target, destination);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'EEXIST') throw err;
  }
}
