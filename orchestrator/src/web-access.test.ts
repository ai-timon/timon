import assert from 'node:assert/strict';
import test from 'node:test';
import type { NetworkInterfaceInfo } from 'node:os';
import {
  hostAddresses,
  isLoopbackHost,
  parseTailscaleServe,
  parseTailscaleStatus,
  tailscaleReport,
  unreadableOutput,
} from './web-access.js';
import type { ExecResult } from './host/types.js';

/** `networkInterfaces()` shape, minus the fields this module never reads. */
function iface(address: string, family: 'IPv4' | 'IPv6', internal = false): NetworkInterfaceInfo {
  return { address, family, internal, netmask: '', mac: '00:00:00:00:00:00', cidr: null } as NetworkInterfaceInfo;
}

test('loopback hosts are recognised, wildcards are not', () => {
  assert.equal(isLoopbackHost('127.0.0.1'), true);
  assert.equal(isLoopbackHost('::1'), true);
  // `0.0.0.0` means every interface — the opposite answer, and mistaking it
  // for the loopback would advertise an exposed listener as local-only.
  assert.equal(isLoopbackHost('0.0.0.0'), false);
  assert.equal(isLoopbackHost('192.168.1.20'), false);
});

test('a loopback host is recognised however the config spells it', () => {
  for (const host of ['localhost', '[::1]', 'LOCALHOST', ' 127.0.0.1 ', ' [::1] ']) {
    assert.equal(isLoopbackHost(host), true, JSON.stringify(host));
  }
});

test('normalising a host never turns an exposed one into a loopback', () => {
  const exposed = [
    '0.0.0.0', '::', '[::]', ' [::] ', '192.168.1.5', 'example.com', '', ' ', '[]',
    'localhost.evil.com', '127.0.0.1.evil.com', '[::1', '::1]', '[[::1]]',
  ];
  for (const host of exposed) {
    assert.equal(isLoopbackHost(host), false, JSON.stringify(host));
  }
});

test('only addresses a browser could try survive', () => {
  const rows = hostAddresses({
    lo: [iface('127.0.0.1', 'IPv4', true)],
    eth0: [iface('192.168.1.20', 'IPv4'), iface('fe80::1', 'IPv6'), iface('2a01:e0a::1', 'IPv6')],
    docker0: [iface('172.17.0.1', 'IPv4')],
    'br-4f2': [iface('172.20.0.1', 'IPv4')],
    tailscale0: [iface('100.64.0.1', 'IPv4')],
    // A tailnet address on a normally-named interface still belongs to the
    // tailscale section, which carries its DNS name.
    wlan0: [iface('100.64.1.2', 'IPv4'), iface('169.254.7.7', 'IPv4')],
  });
  assert.deepEqual(rows, [
    { iface: 'eth0', address: '192.168.1.20', family: 'ipv4' },
    { iface: 'eth0', address: '2a01:e0a::1', family: 'ipv6' },
  ]);
});

test('tailscale status yields the node name without its trailing dot', () => {
  const parsed = parseTailscaleStatus({
    BackendState: 'Running',
    Self: { DNSName: 'my-laptop.tail0000.ts.net.', TailscaleIPs: ['100.64.0.1', 'fd7a:115c:a1e0::1'] },
  });
  assert.deepEqual(parsed, {
    state: 'Running',
    dnsName: 'my-laptop.tail0000.ts.net',
    addresses: ['100.64.0.1', 'fd7a:115c:a1e0::1'],
  });
});

test('an unreadable status degrades to nothing to show, never throws', () => {
  assert.deepEqual(parseTailscaleStatus(null), { state: null, dnsName: null, addresses: [] });
  assert.deepEqual(parseTailscaleStatus({ Self: { DNSName: 42 } }), { state: null, dnsName: null, addresses: [] });
});

test('a CLI answer that is not JSON keeps its first line for the tab to show', () => {
  assert.equal(
    unreadableOutput('\nThe Tailscale GUI failed to start: (Tailscale.CLIError error 3.)\nmore\n', ''),
    'The Tailscale GUI failed to start: (Tailscale.CLIError error 3.)',
  );
  assert.equal(unreadableOutput('', 'only on stderr'), 'only on stderr');
  assert.equal(unreadableOutput('  \n', ''), null);
});

test('serve handlers are flattened to host → target', () => {
  const rows = parseTailscaleServe({
    TCP: { 443: { HTTPS: true } },
    Web: {
      'my-laptop.tail0000.ts.net:443': {
        Handlers: { '/': { Proxy: 'http://127.0.0.1:80' }, '/files': { Path: '/srv/files' } },
      },
    },
  });
  assert.deepEqual(rows, [
    { host: 'my-laptop.tail0000.ts.net:443', target: 'http://127.0.0.1:80' },
    { host: 'my-laptop.tail0000.ts.net:443/files', target: '/srv/files' },
  ]);
});

test('nothing served is an empty list, not an error', () => {
  assert.deepEqual(parseTailscaleServe(null), []);
  assert.deepEqual(parseTailscaleServe({ TCP: {} }), []);
});

const APP_CLI = '/Applications/Tailscale.app/Contents/MacOS/Tailscale';
/** What the host answers when macOS kills the sandboxed App Store build before it runs. */
const CRASHED: ExecResult = { code: 1, stdout: '', stderr: 'process killed by SIGTRAP' };
const VPN_CONNECTED: ExecResult = {
  code: 0, stderr: '',
  stdout: '* (Connected)      0A1B2C3D-0000-4000-8000-000000000000 VPN (io.tailscale.ipn.macos) "Tailscale"   [VPN:io.tailscale.ipn.macos]\n',
};
const json = (value: unknown, code = 0): ExecResult => ({ code, stdout: JSON.stringify(value), stderr: '' });

/** A machine whose CLI answers `status` and whose macOS lists `vpn`; `ran` keeps the commands it was asked. */
function machine(status: ExecResult, opts: { vpn?: ExecResult; platform?: NodeJS.Platform } = {}) {
  const ran: string[] = [];
  const host = {
    exec: (file: string, args: string[]): ExecResult => {
      ran.push([file === APP_CLI ? 'tailscale' : file, ...args].join(' '));
      if (file !== APP_CLI) return opts.vpn ?? VPN_CONNECTED;
      return args[0] === 'status' ? status : json({ Web: { 'my-mac.tail0000.ts.net:443': { Handlers: { '/': { Proxy: 'http://127.0.0.1:3100' } } } } });
    },
  };
  return { ran, report: () => tailscaleReport(APP_CLI, host, opts.platform ?? 'darwin') };
}

test('a CLI that crashes on a connected Mac reports the VPN, and nothing it could not read', () => {
  const { ran, report } = machine(CRASHED);
  const { installed, vpnConnected, state, dnsName, addresses, serve, funnel, error } = report();
  assert.deepEqual(
    { installed, vpnConnected, state, dnsName, addresses, serve, funnel, error },
    { installed: true, vpnConnected: true, state: null, dnsName: null, addresses: [], serve: [], funnel: [], error: null },
  );
  assert.deepEqual(ran, ['tailscale status --json', '/usr/sbin/scutil --nc list']);
});

test('a CLI that crashes without a connected Tailscale VPN stays unknown', () => {
  for (const stdout of [VPN_CONNECTED.stdout.replace('(Connected)', '(Disconnected)'), VPN_CONNECTED.stdout.replaceAll('io.tailscale.ipn.macos', 'com.example.vpn'), '']) {
    const report = machine(CRASHED, { vpn: { code: 0, stdout, stderr: '' } }).report();
    assert.equal(report.vpnConnected, false);
    assert.equal(report.state, null);
  }
});

test('whatever the CLI answered is authoritative: the VPN is not even asked', () => {
  const up = machine(json({ BackendState: 'Running', Self: { DNSName: 'my-mac.tail0000.ts.net.' } }));
  const running = up.report();
  assert.equal(running.state, 'Running');
  assert.equal(running.vpnConnected, false);
  assert.deepEqual(running.serve, [{ host: 'my-mac.tail0000.ts.net:443', target: 'http://127.0.0.1:3100' }]);
  assert.deepEqual(up.ran, ['tailscale status --json', 'tailscale serve status --json']);
  for (const answer of [
    json({ BackendState: 'NeedsLogin' }), json({ BackendState: 'Stopped' }),
    // Logged out, some versions print the JSON and still exit non-zero.
    json({ BackendState: 'NeedsLogin' }, 1),
    { code: 0, stdout: 'The Tailscale GUI failed to start', stderr: '' },
    { code: 0, stdout: '', stderr: 'only on stderr' },
  ]) {
    const { ran, report } = machine(answer);
    assert.equal(report().vpnConnected, false, answer.stdout);
    assert.deepEqual(ran, ['tailscale status --json'], answer.stdout);
  }
});

test('a CLI that fails on another system changes nothing there', () => {
  for (const platform of ['linux', 'win32'] as const) {
    const { ran, report } = machine(CRASHED, { platform });
    assert.equal(report().vpnConnected, false);
    assert.deepEqual(ran, ['tailscale status --json']);
  }
});
