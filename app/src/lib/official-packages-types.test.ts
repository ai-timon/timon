/**
 * Both halves of every official package type-check against the app and the
 * daemon. One compilation per distinct configuration, not one per package: each
 * one loads the whole app or the whole daemon, and two dozen of them outlast
 * the time a test file is given.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { officialPackages } from '../../../scripts/official-packages.mjs';

const REPO = resolve(process.cwd(), '..');
const PLUGINS = join(REPO, 'plugins');
const TSC = join(REPO, 'orchestrator', 'node_modules', 'typescript', 'bin', 'tsc');

type Group = { half: string; names: string[]; extends: string; include: Set<string> };

/** The packages whose configuration says the same thing, include aside. */
function groups(): Group[] {
  const found = new Map<string, Group>();
  for (const half of ['tsconfig.json', 'tsconfig.client.json']) {
    for (const name of officialPackages()) {
      const file = join(PLUGINS, name, half);
      if (!existsSync(file)) continue;
      const { include, ...rest } = JSON.parse(readFileSync(file, 'utf8')) as { include: string[] };
      const key = `${half} ${JSON.stringify(rest)}`;
      const group = found.get(key) ?? { half, names: [], extends: file, include: new Set<string>() };
      group.names.push(name);
      for (const path of include) group.include.add(resolve(PLUGINS, name, path));
      found.set(key, group);
    }
  }
  return [...found.values()];
}

for (const group of groups()) {
  test(`${group.half}: ${group.names.join(', ')}`, async (t) => {
    const dir = mkdtempSync(join(tmpdir(), 'timon-package-types-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const config = join(dir, 'tsconfig.json');
    writeFileSync(config, JSON.stringify({ extends: group.extends, include: [...group.include] }));
    const { stdout } = await promisify(execFile)(process.execPath, [TSC, '-p', config], { cwd: REPO, maxBuffer: 1 << 26 })
      .catch((err: { stdout?: string }) => ({ stdout: err.stdout || String(err) }));
    assert.equal(stdout.trim(), '');
  });
}
