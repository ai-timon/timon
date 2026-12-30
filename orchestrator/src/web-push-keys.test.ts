/**
 * Where the VAPID keys come from. The private key is read from the
 * env, then from the vault where SECRETS.md tells the operator to store it —
 * never from whatever `.env` sits next to the daemon's working directory.
 */
// Isolates TIMON_HOME BEFORE any module touching Timon state (see test-home.ts).
import './test-home.js';
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import webpush from 'web-push';
import { getVapidPublicKey, isPushConfigured, resolveVapidKeys, sendWebPush } from './web-push-sender.js';
import { createSecret, deleteSecret, listSecrets } from './secrets/store.js';
import { setSetting } from './settings.js';
import { setActiveModules, resetActiveModules } from './kernel/module-state.js';

const KEYS = ['TIMON_VAPID_PUBLIC_KEY', 'TIMON_VAPID_PRIVATE_KEY', 'TIMON_VAPID_SUBJECT'] as const;
for (const key of KEYS) delete process.env[key];

const cwd = process.cwd();
after(() => {
  process.chdir(cwd);
  resetActiveModules();
  for (const key of KEYS) delete process.env[key];
});

test('a .env above or beside the working directory is never read', () => {
  // The layout the old fallback looked at: `<cwd>/../.env` and `<cwd>/.env`.
  const root = mkdtempSync(join(tmpdir(), 'timon-vapid-env-'));
  const work = join(root, 'orchestrator');
  mkdirSync(work);
  const planted = 'TIMON_VAPID_PUBLIC_KEY=planted-public\nTIMON_VAPID_PRIVATE_KEY=planted-private\n';
  writeFileSync(join(root, '.env'), planted);
  writeFileSync(join(work, '.env'), planted);
  process.chdir(work);
  try {
    assert.equal(resolveVapidKeys(), null);
    assert.equal(process.env.TIMON_VAPID_PRIVATE_KEY, undefined, 'nothing copied into the environment');
  } finally {
    process.chdir(cwd);
  }
});

test('the env alone is enough, with the default subject', () => {
  process.env.TIMON_VAPID_PUBLIC_KEY = 'env-public';
  process.env.TIMON_VAPID_PRIVATE_KEY = 'env-private';
  try {
    assert.deepEqual(resolveVapidKeys(), {
      publicKey: 'env-public', privateKey: 'env-private', subject: 'mailto:timon@localhost',
    });
  } finally {
    delete process.env.TIMON_VAPID_PUBLIC_KEY;
    delete process.env.TIMON_VAPID_PRIVATE_KEY;
  }
});

test('a private key stored in the vault (daemon only, no grant) completes the pair', () => {
  process.env.TIMON_VAPID_PUBLIC_KEY = 'env-public';
  createSecret({ name: 'TIMON_VAPID_PRIVATE_KEY', value: 'vault-private' });
  assert.equal(resolveVapidKeys()?.privateKey, 'vault-private');

  // The env still wins over the vault.
  process.env.TIMON_VAPID_PRIVATE_KEY = 'env-private';
  assert.equal(resolveVapidKeys()?.privateKey, 'env-private');
  delete process.env.TIMON_VAPID_PRIVATE_KEY;

  // A vault switched off hands nothing out.
  setActiveModules([]);
  assert.equal(resolveVapidKeys(), null);
  resetActiveModules();
  delete process.env.TIMON_VAPID_PUBLIC_KEY;
});

/** Installs a pair the way an operator does: the setting, then the vault. */
function storePair(pair: { publicKey: string; privateKey: string }): void {
  assert.deepEqual(setSetting('TIMON_VAPID_PUBLIC_KEY', pair.publicKey), { ok: true });
  removePrivateKey();
  createSecret({ name: 'TIMON_VAPID_PRIVATE_KEY', value: pair.privateKey });
}

function removePrivateKey(): void {
  for (const secret of listSecrets()) {
    if (secret.name === 'TIMON_VAPID_PRIVATE_KEY') deleteSecret(secret.id);
  }
}

test('keys added, rotated, then removed are followed without a restart', (t) => {
  const setDetails = t.mock.method(webpush, 'setVapidDetails');
  t.after(() => { setSetting('TIMON_VAPID_PUBLIC_KEY', null); removePrivateKey(); });
  removePrivateKey();

  assert.equal(isPushConfigured(), false);
  assert.equal(getVapidPublicKey(), null);
  assert.equal(setDetails.mock.callCount(), 0);

  const first = webpush.generateVAPIDKeys();
  storePair(first);
  assert.equal(isPushConfigured(), true);
  assert.equal(getVapidPublicKey(), first.publicKey);
  assert.equal(setDetails.mock.callCount(), 1, 'unchanged keys are applied once');

  const second = webpush.generateVAPIDKeys();
  storePair(second);
  assert.equal(getVapidPublicKey(), second.publicKey);
  assert.equal(isPushConfigured(), true);
  assert.equal(setDetails.mock.callCount(), 2);
  assert.deepEqual(setDetails.mock.calls[1]?.arguments, ['mailto:timon@localhost', second.publicKey, second.privateKey]);

  removePrivateKey();
  assert.equal(isPushConfigured(), false);
  assert.equal(getVapidPublicKey(), null);

  // The same pair put back is applied again.
  storePair(second);
  assert.equal(getVapidPublicKey(), second.publicKey);
  assert.equal(setDetails.mock.callCount(), 3);
});

test('an invalid pair is refused, reported once, and replaced without a restart', async (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  t.after(() => { setSetting('TIMON_VAPID_PUBLIC_KEY', null); removePrivateKey(); });
  const refusals = () => warn.mock.calls.filter((c) => String(c.arguments[0]).includes('invalid VAPID keys')).length;

  storePair(webpush.generateVAPIDKeys());
  assert.equal(isPushConfigured(), true);

  storePair({ publicKey: 'not-a-key', privateKey: 'not-a-key-either' });
  assert.equal(isPushConfigured(), false);
  assert.equal(getVapidPublicKey(), null, 'the previous public key is no longer served');
  await assert.rejects(sendWebPush({ endpoint: 'https://push.invalid/x', p256dh: '', auth: '' }, {}), /not configured/);
  assert.equal(refusals(), 1);

  const valid = webpush.generateVAPIDKeys();
  storePair(valid);
  assert.equal(getVapidPublicKey(), valid.publicKey);
});
