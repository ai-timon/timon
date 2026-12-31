/**
 * What the bridge of the mobile app keeps between two starts: the identity of
 * this computer (private key in the vault, public key in the store) and the
 * address the person agreed to.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBridge, loadIdentity, relayOrigin, setIdentityAside } from '../../../plugins/mobile-app/src/host/bridge.js';
import type { BridgeOptions, Secrets } from '../../../plugins/mobile-app/src/host/bridge.js';
import { b64 } from '../../../plugins/mobile-app/src/protocol/index.js';

const quiet = { info() {}, warn() {} };
const offline: BridgeOptions['fetch'] = async () => {
  throw new Error('offline');
};

/** `vault.closed`: Timon's vault is off, or its key is no longer the one that sealed the values. */
function memory() {
  const values = new Map<string, unknown>();
  const sealed = new Map<string, string>();
  const vault = { closed: false };
  const opened = <T>(run: () => T): T => {
    if (vault.closed) throw new Error('vault closed');
    return run();
  };
  const secrets: Secrets = {
    get: async (k) => opened(() => sealed.get(k)),
    set: async (k, v) => {
      opened(() => sealed.set(k, v));
    },
    delete: async (k) => {
      sealed.delete(k);
    },
  };
  return { values, sealed, vault, secrets, store: { get: (k: string) => values.get(k), set: (k: string, v: unknown) => values.set(k, v) } };
}

/** Starts and stops a bridge, and gives what the page would have shown. */
async function look({ store, secrets }: ReturnType<typeof memory>, relay = '') {
  const bridge = createBridge({ relay, port: 1, store, secrets, fetch: offline, log: quiet });
  await bridge.init();
  bridge.close();
  return bridge.state();
}

test('only canonical HTTPS relay origins fitting both the scanner and QR are accepted', () => {
  for (const bad of [
    null,
    '',
    'not a URL',
    'http://127.0.0.1:8799',
    'https://a.example/path',
    'https://a.example?key=1',
    'https://a.example#secret',
    'https://me:password@relay.example',
    'https://' + 'a'.repeat(105) + '.example',
    'https://a.example@b.example',
  ]) {
    assert.equal(relayOrigin(bad), null);
  }
  assert.equal(relayOrigin(' https://RELAY.example/ '), 'https://relay.example');
});

test('setup is offline, consent belongs to one origin and never follows a settings change', async () => {
  const { values, store, secrets } = memory();
  values.set('enabled', true);
  const seen: unknown[] = [];
  async function open(relay: string) {
    const bridge = createBridge({
      relay,
      port: 1,
      store,
      secrets,
      log: quiet,
      fetch: async (url, init) => {
        seen.push([new URL(url).origin, init.redirect]);
        return new Promise((_, reject) => init.signal?.addEventListener('abort', () => reject(new Error('stop'))));
      },
    });
    await bridge.init();
    return bridge;
  }
  const offline = await open('');
  const id = offline.state().machine;
  assert.match(id ?? '', /^[\w-]{43}$/);
  await assert.rejects(offline.setEnabled(true), { code: 'relay_invalid' });
  offline.close();
  const cf = await open('https://worker.example');
  assert.equal(cf.state().enabled, false);
  assert.deepEqual(seen, []);
  await cf.setEnabled(true);
  cf.close();
  const again = await open('https://worker.example');
  assert.equal(again.state().enabled, true);
  again.close();
  const vps = await open('https://vps.example');
  assert.equal(vps.state().machine, id);
  assert.equal(vps.state().enabled, false);
  // The page can say why nothing works any more, and offer the way back.
  assert.equal(vps.state().problem, 'relay_changed');
  assert.equal(vps.state().previous, 'https://worker.example');
  assert.deepEqual(seen, Array(2).fill(['https://worker.example', 'error']));
  await vps.setEnabled(false);
  assert.equal(vps.state().problem, null);
  assert.equal(vps.state().previous, null);
  vps.close();
});

test('the private key is in the vault only, the public key in the store', async () => {
  const kept = memory();
  const { machine } = await look(kept);
  assert.ok(machine);
  const identity = await loadIdentity(kept.store, kept.secrets);
  assert.deepEqual(kept.values.get('identity'), { v: 2, pk: b64(identity.publicKey) });
  assert.deepEqual([...kept.sealed.keys()], [`identity.${machine}`]);
  const [scalar = ''] = kept.sealed.values();
  assert.ok(scalar && !JSON.stringify([...kept.values]).includes(scalar));
  assert.equal((await look(kept)).machine, machine);
});

test('a vault that no longer opens the identity is said, never thrown nor replaced', async () => {
  const kept = memory();
  const { machine } = await look(kept);
  const saved = structuredClone(kept.values.get('identity'));
  const sealed = [...kept.sealed];
  const unreadable = async () => {
    const state = await look(kept, 'https://relay.example');
    assert.equal(state.problem, 'identity_unreadable');
    assert.equal(state.ready, false);
    assert.equal(state.machine, null);
    assert.deepEqual(kept.values.get('identity'), saved);
  };
  kept.vault.closed = true;
  await unreadable();
  kept.vault.closed = false;
  // Same answer for a key that is gone, damaged, or that of another computer.
  const [name = ''] = kept.sealed.keys();
  for (const other of [undefined, '', 'AA', 'A'.repeat(43), 'B'.repeat(43)]) {
    kept.sealed.clear();
    if (other !== undefined) kept.sealed.set(name, other);
    await unreadable();
  }
  for (const [k, v] of sealed) kept.sealed.set(k, v);
  assert.equal((await look(kept)).machine, machine);
});

test('an unreadable identity turns nothing on', async () => {
  const kept = memory();
  await look(kept);
  kept.values.set('enabledOrigin', 'https://relay.example');
  kept.vault.closed = true;
  const bridge = createBridge({
    relay: 'https://relay.example',
    port: 1,
    store: kept.store,
    secrets: kept.secrets,
    fetch: offline,
    log: quiet,
  });
  await bridge.init();
  assert.equal(bridge.state().enabled, false);
  await assert.rejects(bridge.setEnabled(true), { code: 'identity_unreadable' });
  await assert.rejects(bridge.startPairing('alice'), { code: 'not_connected' });
  bridge.retry();
  bridge.close();
});

test('the identity of the former plugin, sealed with a key from the browser, is not replaced silently', async () => {
  const kept = memory();
  const old = { v: 1, pk: 'A'.repeat(87), box: 'AAAA' };
  kept.values.set('identity', old);
  assert.equal((await look(kept)).problem, 'identity_unreadable');
  assert.deepEqual(kept.values.get('identity'), old);
  await setIdentityAside(kept.store, kept.secrets);
  assert.ok((await look(kept)).machine);
  assert.deepEqual(kept.values.get('identityAside'), old);
});

test('without a vault there is no first identity, and nothing is half saved', async () => {
  const kept = memory();
  kept.vault.closed = true;
  const state = await look(kept);
  assert.equal(state.problem, 'setup_required');
  assert.equal(state.ready, false);
  assert.equal(kept.values.get('identity'), undefined);
  kept.vault.closed = false;
  assert.equal((await look(kept)).problem, null);
});

test('starting over sets the old identity and its phones aside, and a new one takes its place', async () => {
  const kept = memory();
  const first = await look(kept);
  const old = kept.values.get('identity');
  kept.values.set('phones', [
    { id: 'p', name: 'Phone', device: 'd', pk: 'k', access: 'a', tokenHash: 't', created: 1, seen: 1, confirmed: true },
  ]);
  kept.values.set('enabledOrigin', 'https://relay.example');
  kept.vault.closed = true;
  const broken = await look(kept);
  assert.equal(broken.problem, 'identity_unreadable');
  assert.deepEqual(
    broken.phones.map((p) => p.id),
    ['p'],
  ); // the page still lists them

  kept.vault.closed = false;
  await setIdentityAside(kept.store, kept.secrets);
  const second = await look(kept, 'https://relay.example');
  assert.equal(second.problem, null);
  assert.equal(second.enabled, false);
  assert.deepEqual(second.phones, []);
  assert.ok(second.machine && second.machine !== first.machine);
  assert.deepEqual(kept.values.get('identityAside'), old);
  // The old key can still be opened if the person gets the vault back; the one before it is erased.
  assert.deepEqual([...kept.sealed.keys()].sort(), [`identity.${first.machine}`, `identity.${second.machine}`].sort());
  await setIdentityAside(kept.store, kept.secrets);
  const third = await look(kept);
  assert.deepEqual([...kept.sealed.keys()].sort(), [`identity.${second.machine}`, `identity.${third.machine}`].sort());
});
