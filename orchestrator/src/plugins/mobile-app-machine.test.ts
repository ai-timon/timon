/** The name of this computer: where it comes from, and who may read it. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { hostname } from 'node:os';
import express from 'express';
import { isAllowed } from '../../../plugins/mobile-app/src/host/bridge.js';
import { computerName, networkName, registerMachine } from '../../../plugins/mobile-app/src/host/machine.js';

const path = '/api/plugins/timon-remote-phone/machine';

test('the name given in the system settings wins over the network name', async () => {
  const asked: string[] = [];
  const run = async (file: string, args: string[]) => {
    asked.push([file, ...args].join(' '));
    return 'Zoe’s MacBook Pro\n';
  };
  const host = () => 'MacBook-Pro.local';
  assert.equal(await computerName({ platform: 'darwin', run, host }), 'Zoe’s MacBook Pro');
  assert.equal(await computerName({ platform: 'linux', run, host }), 'Zoe’s MacBook Pro');
  assert.equal(await computerName({ platform: 'win32', run, host }), 'MacBook-Pro');
  assert.deepEqual(asked, ['/usr/sbin/scutil --get ComputerName', 'hostnamectl --pretty']);
  assert.equal(await computerName({ platform: 'darwin', run: async () => '', host }), 'MacBook-Pro');
  const long = await computerName({ platform: 'darwin', run: async () => '\u{1F600}'.repeat(200), host });
  assert.equal([...long].length, 60);
});

test('a missing system command falls back on the network name', async () => {
  // The other system's command: absent here whatever runs the test.
  const platform = process.platform === 'darwin' ? 'linux' : 'darwin';
  assert.equal(await computerName({ platform, host: () => 'studio.example.com' }), 'studio');
});

test('this very computer gets a name when its network name says one', async () => {
  if (networkName(hostname())) assert.ok(await computerName());
});

test('a network name that says nothing is not a name', () => {
  assert.equal(networkName('studio.example.com'), 'studio');
  for (const host of ['localhost', '192.168.1.4', '3f2a9c01be77', '', undefined]) assert.equal(networkName(host), '', String(host));
});

test('only a person reads the name', async (t) => {
  let kind: 'person' | 'mission' | 'service' | undefined = 'person';
  let name = async () => 'Studio';
  const app = express();
  const router = express.Router();
  registerMachine(router, { caller: () => (kind ? { kind } : undefined) }, () => name());
  const server = createServer(app.use(router)).listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const read = async () => {
    const res = await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/machine`);
    assert.equal(res.headers.get('cache-control'), 'no-store');
    return { status: res.status, body: await res.json() };
  };
  assert.deepEqual(await read(), { status: 200, body: { name: 'Studio' } });
  for (const other of ['mission', 'service', undefined] as const) {
    kind = other;
    assert.deepEqual(await read(), { status: 403, body: { error: 'person_required' } });
  }
  kind = 'person';
  name = async () => { throw new Error('private detail'); };
  assert.deepEqual(await read(), { status: 500, body: { error: 'internal' } });
});

test('the relay lets this read through and nothing else on it', () => {
  assert.equal(isAllowed('GET', path, 'phone'), true);
  for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) assert.equal(isAllowed(method, path, 'phone'), false);
  assert.equal(isAllowed('GET', path + '/x', 'phone'), false);
});
