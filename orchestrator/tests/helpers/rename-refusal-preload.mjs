/**
 * Preloaded into a forked backup worker (`NODE_OPTIONS=--import`) to reproduce
 * the short lock an antivirus takes on a fresh file, without a Windows machine.
 *
 * TIMON_TEST_RENAME_REFUSAL=<log file>: the first two renames to the backup
 * receipt, and to a backup archive, fail with EPERM. Each refusal appends the
 * destination's name to the log, so a test can tell they happened.
 */
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { basename } from 'node:path';

const log = process.env.TIMON_TEST_RENAME_REFUSAL;
if (log) {
  const refused = new Map();
  const { renameSync } = fs;
  fs.renameSync = (from, to) => {
    const name = basename(String(to));
    const count = refused.get(name) ?? 0;
    if (/^(\.nightly-backup\.receipt\.json|timon-[\d-]+\.tar\.gz)$/.test(name) && count < 2) {
      refused.set(name, count + 1);
      fs.appendFileSync(log, `${name}\n`);
      const err = new Error('EPERM: operation not permitted, rename');
      throw Object.assign(err, { errno: -1, code: 'EPERM', syscall: 'rename' });
    }
    return renameSync(from, to);
  };
  syncBuiltinESMExports();
}
