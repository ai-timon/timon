/**
 * `TIMON_HOME` guard: under the runner, never the real home, never ~/.pkos. public-name-ok: the archive guard
 *
 * `paths.ts` freezes at import: the module is probed in a child process
 * so as not to pollute the TIMON_HOME already set by `test-home.ts`.
 */
import './test-home.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { homedir, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TIMON_HOME, expandPath, portablePath } from './paths.js';

const orchestrator = join(dirname(fileURLToPath(import.meta.url)), '..');

function probe(patch: Record<string, string | null>) {
  const env: NodeJS.ProcessEnv = { ...process.env, NODE_TEST_CONTEXT: '1' };
  for (const [k, v] of Object.entries(patch)) {
    if (v === null) delete env[k];
    else env[k] = v;
  }
  return spawnSync(
    process.execPath,
    ['--import', 'tsx', '-e', "await import('./src/paths.ts')"],
    { encoding: 'utf8', cwd: orchestrator, env },
  );
}

// public-name-ok: the archive guard refuses it by name
test('the home of the test process is neither ~/.pkos nor ~/.timon', () => {
  assert.notEqual(TIMON_HOME, join(homedir(), '.pkos'));
  assert.notEqual(TIMON_HOME, join(homedir(), '.timon'));
  assert.ok(
    TIMON_HOME.startsWith(tmpdir()) || TIMON_HOME.includes('timon-test-home-'),
    `home de test inattendu : ${TIMON_HOME}`,
  );
});

test('without TIMON_HOME, the runner refuses to load paths.ts', () => {
  const r = probe({ TIMON_HOME: null });
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /TIMON_HOME is required/);
});

// public-name-ok: the archive guard refuses it by name
test('TIMON_HOME=~/.pkos is refused (home of the daily PKOS)', () => {
  const r = probe({ TIMON_HOME: join(homedir(), '.pkos') });
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /~\/\.pkos/); // public-name-ok: the refusal names the archive
});

test('TIMON_HOME=the real ~/.timon is refused under the runner', () => {
  const r = probe({ TIMON_HOME: join(homedir(), '.timon') });
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /the real ~\/\.timon/);
});

// The host is passed explicitly, so both families are checked on every system.
const WINDOWS = { home: 'C:\\Users\\alice', windows: true };
const POSIX = { home: '/home/alice', windows: false };

test('portablePath on Windows accepts both separators and any casing', () => {
  for (const p of [
    'C:\\Users\\alice\\proj\\app',
    'C:/Users/alice/proj/app',
    'C:\\Users/alice\\proj/app',
    'c:\\users\\alice\\proj\\app',
    'C:\\USERS\\ALICE\\proj\\app',
  ]) {
    assert.equal(portablePath(p, WINDOWS), '~/proj/app', p);
  }
  assert.equal(portablePath('c:/users/alice/Proj/App', WINDOWS), '~/Proj/App', 'the rest keeps its casing');
});

test('portablePath on Windows turns the home itself into ~, trailing separator or not', () => {
  for (const p of ['C:\\Users\\alice', 'C:\\Users\\alice\\', 'C:/Users/alice', 'C:/Users/alice/', 'c:\\USERS\\alice']) {
    assert.equal(portablePath(p, WINDOWS), '~', p);
  }
});

test('portablePath on Windows leaves what is outside the home untouched', () => {
  for (const p of [
    'C:\\Users\\alice-other\\proj',
    'C:/Users/alice-other/proj',
    'c:\\users\\alice2',
    'D:\\Users\\alice\\proj',
    'C:\\Users',
    'proj\\app',
    '~/proj',
    '',
  ]) {
    assert.equal(portablePath(p, WINDOWS), p, p);
  }
});

test('portablePath on POSIX stays case-sensitive and keeps backslashes, legal in a file name', () => {
  assert.equal(portablePath('/home/alice', POSIX), '~');
  assert.equal(portablePath('/home/alice/', POSIX), '~');
  assert.equal(portablePath('/home/alice/proj/app', POSIX), '~/proj/app');
  assert.equal(portablePath('/home/alice/a\\b', POSIX), '~/a\\b');
  for (const p of ['/home/Alice/proj', '/home/alice-other/proj', '/home/alice\\proj', '/opt/proj']) {
    assert.equal(portablePath(p, POSIX), p, p);
  }
});

test('portablePath uses the current host by default', () => {
  assert.equal(portablePath(homedir()), '~');
  assert.equal(portablePath(join(homedir(), 'proj', 'app')), '~/proj/app');
  assert.equal(portablePath(`${homedir()}-other`), `${homedir()}-other`);
});

test('expandPath accepts ~/ and ~\\ and nests the rest under the home', () => {
  assert.equal(expandPath('~'), homedir());
  assert.equal(expandPath('~/proj'), join(homedir(), 'proj'));
  assert.equal(expandPath('~\\proj'), join(homedir(), 'proj'));
  assert.equal(expandPath('~/a/b'), join(homedir(), 'a', 'b'));
  assert.equal(expandPath('~\\a\\b'), join(homedir(), 'a', 'b'));
});

test('expandPath leaves another user, and any path without a leading ~, unchanged', () => {
  for (const p of ['~other\\proj', '~other/proj', '~other', 'a\\~\\b', '/opt/proj', 'C:\\proj', '']) {
    assert.equal(expandPath(p), p, p);
  }
});
