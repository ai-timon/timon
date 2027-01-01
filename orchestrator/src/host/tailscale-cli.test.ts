/**
 * The environment the tailscale CLI is launched with. Pure: no binary runs.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tailscaleCliEnv, tailscaleCliOpts, tailscaleVpnConnected } from './tailscale-cli.js';
import type { ExecResult } from './types.js';

const APP_CLI = '/Applications/Tailscale.app/Contents/MacOS/Tailscale';

test('macOS app bundle CLI started without TERM (launchd) gets TERM=dumb, the rest of the environment kept', () => {
  const env = tailscaleCliEnv(APP_CLI, 'darwin', { PATH: '/usr/bin', HOME: '/Users/robin' });
  assert.deepEqual(env, { PATH: '/usr/bin', HOME: '/Users/robin', TERM: 'dumb' });
});

test('a TERM already set is never replaced', () => {
  assert.equal(tailscaleCliEnv(APP_CLI, 'darwin', { TERM: 'xterm-256color' }), undefined);
});

test('nothing changes outside the macOS app bundle', () => {
  assert.equal(tailscaleCliEnv('/opt/homebrew/bin/tailscale', 'darwin', {}), undefined);
  assert.equal(tailscaleCliEnv('/usr/bin/tailscale', 'linux', {}), undefined);
  assert.equal(tailscaleCliEnv('C:\\Program Files\\Tailscale\\tailscale.exe', 'win32', {}), undefined);
  // A Linux path that happens to contain `.app/` is still Linux.
  assert.equal(tailscaleCliEnv('/srv/tools.app/tailscale', 'linux', {}), undefined);
});

test('exec options: TERM added on top of the given env, options otherwise untouched', () => {
  const opts = tailscaleCliOpts(APP_CLI, { timeout: 10_000, env: { PATH: '/usr/bin' } }, 'darwin');
  assert.deepEqual(opts, { timeout: 10_000, env: { PATH: '/usr/bin', TERM: 'dumb' } });
  const linux = { timeout: 10_000 };
  assert.equal(tailscaleCliOpts('/usr/bin/tailscale', linux, 'linux'), linux);
});

/** `scutil --nc list`, with the header macOS prints and one line per VPN. */
const scutil = (...vpns: string[]): ExecResult => ({
  code: 0, stderr: '', stdout: ['Available network connection services in the current set (*=enabled):', ...vpns, ''].join('\n'),
});
const vpnLine = (status: string, bundle: string, name = 'Tailscale') =>
  `* (${status})      0A1B2C3D-0000-4000-8000-000000000000 VPN (${bundle}) "${name}"                      [VPN:${bundle}]`;
const APP_STORE = 'io.tailscale.ipn.macos';
const connected = (result: ExecResult, platform: NodeJS.Platform = 'darwin') => tailscaleVpnConnected({ exec: () => result }, platform);

test('macOS lists the VPN of the App Store Tailscale as connected', () => {
  assert.equal(connected(scutil(vpnLine('Connected', APP_STORE))), true);
  assert.equal(connected(scutil(vpnLine('Disconnected', 'com.example.vpn', 'Work'), vpnLine('Connected', APP_STORE, 'Home'))), true);
});

test('a Tailscale VPN in any other state is not connected', () => {
  for (const status of ['Disconnected', 'Connecting', 'Disconnecting', 'Invalid']) {
    assert.equal(connected(scutil(vpnLine(status, APP_STORE))), false, status);
  }
});

test('another connected VPN is never taken for Tailscale, whatever its name', () => {
  assert.equal(connected(scutil(vpnLine('Connected', 'com.example.vpn'), vpnLine('Disconnected', APP_STORE))), false);
  assert.equal(connected(scutil(vpnLine('Connected', 'com.example.vpn', `VPN (${APP_STORE}) "Tailscale"`))), false);
  assert.equal(connected(scutil(vpnLine('Connected', `${APP_STORE}.evil`))), false);
});

test('scutil missing, failing or printing something else proves nothing', () => {
  assert.equal(connected(scutil()), false);
  assert.equal(connected({ code: 0, stdout: '', stderr: '' }), false);
  assert.equal(connected({ code: 0, stdout: 'Connected io.tailscale.ipn.macos', stderr: '' }), false);
  assert.equal(connected({ ...scutil(vpnLine('Connected', APP_STORE)), code: 1 }), false);
  assert.equal(tailscaleVpnConnected({ exec: () => { throw new Error('ENOENT'); } }, 'darwin'), false);
});

test('scutil only ever runs on macOS, read-only and bounded', () => {
  const calls: unknown[] = [];
  const host = { exec: (...call: unknown[]) => { calls.push(call); return scutil(vpnLine('Connected', APP_STORE)); } };
  assert.equal(tailscaleVpnConnected(host, 'linux'), false);
  assert.equal(tailscaleVpnConnected(host, 'win32'), false);
  assert.deepEqual(calls, []);
  assert.equal(tailscaleVpnConnected(host, 'darwin'), true);
  assert.deepEqual(calls, [['/usr/sbin/scutil', ['--nc', 'list'], { timeout: 5_000 }]]);
});
