/**
 * `timon upgrade` as the terminal sees it: its flags, its refusal of a remote
 * daemon, and its `--json` report, wired to a fake daemon. The flow itself is
 * covered by `plugins-bundled/updates/upgrade.test.ts`.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const HOME = mkdtempSync(join(tmpdir(), 'timon-cli-upgrade-'));
process.env.TIMON_HOME = HOME;

const { cmdUpgrade, UPGRADE_USAGE } = await import('../bin/cli-upgrade.mjs');
const { timonVersion } = await import('./data-version.js');

type Raw = { ok: boolean; status: number; body: unknown };

function ctx(overrides: Partial<{ packaged: boolean; check: Raw; status: unknown }> = {}) {
  const calls: string[] = [];
  return {
    calls,
    value: {
      loadDist: (mod: string) => import(`./${mod}.js`),
      httpRaw: async (method: string, path: string): Promise<Raw> => {
        calls.push(`${method} ${path}`);
        if (path === '/api/updates/check') return overrides.check ?? { ok: true, status: 200, body: { state: 'up_to_date', available: null } };
        return { ok: true, status: 200, body: { live: 0, working: 0 } };
      },
      updateRequest: async (action: string) => {
        calls.push(`update ${action}`);
        return new Response(JSON.stringify(overrides.status ?? { status: 'ready', daemonVersion: timonVersion() }), { status: 200 });
      },
      timonHome: () => HOME,
      packaged: overrides.packaged ?? true,
    },
  };
}

/** Runs with `write` collecting what the command prints: the test runner owns the real stdout. */
async function capture(args: string[], value: ReturnType<typeof ctx>['value']): Promise<string> {
  let out = '';
  await cmdUpgrade(args, undefined, { ...value, write: (text: string) => { out += text; } });
  return out;
}

test('unknown flags and a remote daemon are refused', async () => {
  await assert.rejects(cmdUpgrade(['--yes'], undefined, ctx().value), { message: UPGRADE_USAGE });
  await assert.rejects(cmdUpgrade([], 'vps', ctx().value), /on the machine to update/);
});

test('--json from a source checkout: a failed outcome and exit code 1, nothing asked', async () => {
  const { value, calls } = ctx({ packaged: false });
  const out = await capture(['--json'], value);
  const report = JSON.parse(out) as { ok: boolean; outcome: string; message: string };
  assert.equal(report.ok, false);
  assert.equal(report.outcome, 'failed');
  assert.match(report.message, /installed Timon package/);
  assert.deepEqual(calls, []);
  assert.equal(process.exitCode, 1);
  process.exitCode = 0;
});

test('--json, nothing newer: up to date, in English, exit 0', async () => {
  const { value, calls } = ctx();
  const out = await capture(['--json'], value);
  const report = JSON.parse(out) as { ok: boolean; outcome: string; version: string; commands: string[] };
  assert.equal(report.outcome, 'up_to_date');
  assert.equal(report.ok, true);
  assert.equal(report.version, timonVersion());
  assert.deepEqual(report.commands, []);
  assert.deepEqual(calls.filter((call) => call.startsWith('POST')), ['POST /api/updates/check']);
  assert.notEqual(process.exitCode, 1);
});

test('a daemon that does not answer: its service is started, and what to check when that fails, in plain text', async () => {
  const { value, calls } = ctx();
  value.httpRaw = async () => { throw new TypeError('fetch failed'); };
  value.updateRequest = async () => { throw new TypeError('fetch failed'); };
  // This checkout has no package launcher next to it: `timon service start` cannot run.
  const out = await capture([], value);
  assert.match(out, /The Timon daemon does not answer: starting its service/);
  assert.match(out, /The Timon service could not be started/);
  assert.match(out, /^ {2}timon service status$/m);
  assert.deepEqual(calls, []);
  assert.equal(process.exitCode, 1);
  process.exitCode = 0;
});
