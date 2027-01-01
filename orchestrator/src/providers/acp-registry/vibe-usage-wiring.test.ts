/**
 * Which registry agent gets a usage gauge: the real registration (`defaultRegister`) and the real
 * catalogue. The agent's program is a fake that speaks ACP in memory: nothing is started.
 */
import '../../test-home.js';
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ChildProcessWithoutNullStreams } from 'node:child_process';
import { buildTarGzWithModes } from './archive-fixtures.js';

await import('../../../tests/helpers/paid-license.js');

const { AcpRegistryService, profileIdOf } = await import('./service.js');
const { REGISTRY_URL } = await import('./schema.js');
const { getHost } = await import('../../host/index.js');
const { getBackend, backendCatalog } = await import('../../backends/index.js');
const { registerFileProfile } = await import('../../backends/registry.js');
const { collectUsageFor } = await import('../../usage.js');

const archive = buildTarGzWithModes([
  { path: 'dist/', type: '5', mode: 0o755 },
  { path: 'dist/agent.exe', data: 'never run\n', mode: 0o755 },
]);
const ARCHIVE_URL = 'https://downloads.example.com/agent.tar.gz';
const build = {
  archive: ARCHIVE_URL, cmd: './dist/agent.exe', args: [], sha256: createHash('sha256').update(archive).digest('hex'),
};
const registryDoc = Buffer.from(JSON.stringify({
  version: '1.0.0',
  agents: ['mistral-vibe', 'other-agent'].map((id) => ({
    id, name: id, version: '1.0.0',
    distribution: { binary: { 'linux-x86_64': build, 'darwin-x86_64': build, 'windows-x86_64': build } },
  })),
}));
const served = new Map<string, Buffer>([[REGISTRY_URL, registryDoc], [ARCHIVE_URL, archive]]);

const home = mkdtempSync(join(tmpdir(), 'timon-vibe-wiring-'));
const service = new AcpRegistryService({
  home,
  fetchFn: async (url) => {
    const hit = served.get(url);
    return hit ? new Response(new Uint8Array(hit), { status: 200 }) : new Response('nope', { status: 404 });
  },
  arch: 'x64',
  inspect: async () => [],
});
await service.install('mistral-vibe');
await service.install('other-agent');
after(() => {
  service.dispose();
  rmSync(home, { recursive: true, force: true });
});

const vibe = profileIdOf('mistral-vibe');
const other = profileIdOf('other-agent');
const entry = (id: string) => backendCatalog().find((backend) => backend.id === id)!;

/** A child process that answers as Vibe does. */
function fakeVibeChild(): ChildProcessWithoutNullStreams {
  const child = new EventEmitter() as ChildProcessWithoutNullStreams;
  Object.assign(child, { pid: undefined, stdin: new PassThrough(), stdout: new PassThrough(), stderr: new PassThrough() });
  child.kill = (() => { child.emit('exit', 0, null); return true; }) as ChildProcessWithoutNullStreams['kill'];
  const say = (message: object): void => { child.stdout.push(`${JSON.stringify({ jsonrpc: '2.0', ...message })}\n`); };
  const update = (body: object): void => say({ method: 'session/update', params: { sessionId: 's-1', update: body } });
  child.stdin.on('data', (data: Buffer) => {
    for (const line of data.toString().split('\n').filter(Boolean)) {
      const m = JSON.parse(line) as { id: number; method: string };
      if (m.method === 'session/new') {
        say({ id: m.id, result: { sessionId: 's-1' } });
        update({ sessionUpdate: 'available_commands_update', availableCommands: [{ name: 'usage', description: 'Show Vibe plan usage and when it resets' }] });
      } else if (m.method === 'session/prompt') {
        update({ sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'Vibe plan: 25% used.' } });
        say({ id: m.id, result: { stopReason: 'end_turn' } });
      } else {
        say({ id: m.id, result: { protocolVersion: 1, agentCapabilities: {}, authMethods: [] } });
      }
    }
  });
  return child;
}

test('Mistral Vibe announces a usage gauge, another registry agent does not', () => {
  assert.equal(entry(vibe).accountUsage, true);
  assert.equal(typeof getBackend(vibe).accountUsage, 'function');
  assert.equal(entry(other).accountUsage, false);
  assert.equal(getBackend(other).accountUsage, undefined);
});

test('the gauge reads the installed program', async () => {
  const host = getHost();
  const original = host.spawn;
  let spawns = 0;
  host.spawn = (() => { spawns += 1; return fakeVibeChild(); }) as typeof host.spawn;
  try {
    const usage = await collectUsageFor(entry(vibe));
    assert.deepEqual(usage.usage, { windows: { monthly: { utilization: 25, resets_at: null } }, extra: null }, usage.error);
    assert.equal(usage.connected, true);
    assert.equal(spawns, 1);
  } finally {
    host.spawn = original;
  }
});

test('a profile of the person\'s own on Vibe\'s dialect gets no gauge: it may sign in elsewhere', async () => {
  const off = registerFileProfile('test', {
    id: 'vibe-elsewhere', dialect: vibe, label: 'Vibe elsewhere', vendor: 'x', cmd: 'x', custom: true, defaultModel: null, models: [],
  });
  try {
    assert.equal(entry('vibe-elsewhere').accountUsage, false);
    assert.equal(await getBackend('vibe-elsewhere').accountUsage!(), null);
  } finally {
    off();
  }
});
