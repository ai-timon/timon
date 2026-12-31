/** Notifications of the phones: what is stored and how, what leaves for the push service, what an outage costs. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { createPushBroker } from '../../../plugins/mobile-app/src/host/push.js';
import { PHONE_TEXTS, phoneLanguage } from '../../../plugins/mobile-app/src/host/phone-texts.js';

const fr = PHONE_TEXTS.fr.push;
const en = PHONE_TEXTS.en.push;
const token = 'ExpoPushToken[abcdefghijklmno]';
const tablet = 'ExpoPushToken[abcdefghijklmnz]';
const event = { kind: 'reply', mission: 'm', agent: 'worker' };

type Body = { to: string; title: string; body: string; data: Record<string, unknown> };
type Reply = { ok: boolean; status: number; json: () => Promise<unknown> };
type Answer = () => Reply | Promise<Reply>;

const sent: Answer = () => ({ ok: true, status: 200, json: async () => ({ data: { status: 'ok', id: 'ticket' } }) });
const http = (status: number): Answer => () => ({ ok: false, status, json: async () => ({}) });
const offline: Answer = () => { throw new TypeError('fetch failed'); };
const refusal = (error: string): Answer => () => ({ ok: true, status: 200, json: async () => ({ data: { status: 'error', details: { error } } }) });

/** `ctx.storage.secrets` with its limits. `key`: what the vault opens with now, null while it is closed. */
function fakeVault() {
  const rows = new Map<string, { key: string; value: string }>();
  const vault = { key: 'k1' as string | null };
  const open = (name: string): string => {
    assert.match(name, /^[A-Za-z0-9_.-]{1,64}$/);
    if (!vault.key) throw new Error('vault closed: internal detail');
    return vault.key;
  };
  return {
    rows,
    vault,
    secrets: {
      get: async (name: string) => {
        const row = rows.get(name);
        if (!row) return undefined;
        if (row.key !== open(name)) throw new Error('vault: wrong key, internal detail');
        return row.value;
      },
      set: async (name: string, value: string) => {
        assert.ok(value.length > 0 && value.length <= 8192);
        rows.set(name, { key: open(name), value });
      },
    },
  };
}

/** `answers`: one per send, in order. The last one repeats. */
function setup(...answers: Answer[]) {
  const values = new Map<string, unknown>();
  const calls: { url: string; body: Body }[] = [];
  const pauses: number[] = [];
  const kept = fakeVault();
  let time = 50_000;
  const broker = createPushBroker({
    store: { get: async (k) => values.get(k), set: async (k, v) => { values.set(k, v); } },
    secrets: kept.secrets,
    fetch: async (url, init) => {
      calls.push({ url, body: JSON.parse(String(init.body)) as Body });
      return (answers[Math.min(calls.length, answers.length) - 1] ?? sent)();
    },
    now: () => time,
    pause: async (ms) => { pauses.push(ms); },
  });
  const last = async () => (await broker.status('alice')).devices[0]?.last;
  return { ...kept, broker, values, calls, pauses, last, tick: () => { time += 11_000; } };
}

test('registrations are sealed by the vault and scoped to their account', async () => {
  const { broker, values, rows } = setup();
  await broker.register('alice', 'phone', token, 'en', 'Studio');
  await broker.event('alice', event);
  const clear = JSON.stringify([...values]);
  for (const secret of [token, 'Studio', '"en"', 'alice']) assert.equal(clear.includes(secret), false, secret);
  assert.equal(rows.size, 1);
  assert.equal([...rows.keys()].join().includes('alice'), false);
  assert.deepEqual((await broker.status('alice')).devices.map((d) => d.language), ['en']);
  assert.deepEqual((await broker.status('bob')).devices, []);
  assert.equal((await broker.status('bob')).last, null);
  await assert.rejects(broker.test('bob', 'phone'), { code: 'push_device_missing' });
});

test('the longest registrations of an account fit in one secret', async () => {
  const { broker } = setup();
  const name = '"'.repeat(24);
  for (let i = 0; i < 10; i++)
    await broker.register('alice', String(i).padEnd(200, 'x'), `ExponentPushToken[${String(i).padEnd(200, 'x')}]`, 'en', name);
  assert.equal((await broker.status('alice')).devices.length, 10);
  await assert.rejects(broker.register('alice', 'eleventh', token), { code: 'push_device_limit' });
});

test('the push service gets routing ids and a generic text, never the conversation', async () => {
  const { broker, calls } = setup();
  await broker.register('alice', 'phone', token, 'en');
  await broker.register('alice', 'tablet', tablet);
  const said = { kind: 'question', mission: 'm1', agent: 'worker', text: 'PRIVATE', title: 'SECRET' };
  await broker.event('alice', said);
  assert.deepEqual(calls.map((c) => c.url), Array(2).fill('https://exp.host/--/api/v2/push/send'));
  assert.deepEqual(
    calls.map((c) => c.body.data),
    ['phone', 'tablet'].map((device) => ({ kind: 'question', mission: 'm1', agent: 'worker', device })),
  );
  assert.equal(/PRIVATE|SECRET/.test(JSON.stringify(calls)), false);
});

test('a test is rate limited, and a removed device gets nothing more', async () => {
  const { broker, calls } = setup();
  await broker.register('alice', 'phone', token);
  assert.deepEqual(await broker.test('alice', 'phone'), { ticket: 'ticket', accepted: true });
  await assert.rejects(broker.test('alice', 'phone'), { code: 'push_rate_limited' });
  await broker.remove('alice', 'phone');
  assert.deepEqual((await broker.status('alice')).devices, []);
  await broker.event('alice', event);
  assert.equal(calls.length, 1);
});

test('refused by the policy, a test may follow at once: the administrator just allowed it', async () => {
  const { broker } = setup(() => { throw Object.assign(new Error('denied'), { name: 'PluginPolicyError' }); });
  await broker.register('alice', 'phone', token);
  await assert.rejects(broker.test('alice', 'phone'), { code: 'push_not_allowed' });
  await assert.rejects(broker.test('alice', 'phone'), { code: 'push_not_allowed' });
});

test('foreign addresses, malformed ids and other events are refused', async () => {
  const { broker, calls } = setup();
  await assert.rejects(broker.register('alice', 'phone', 'https://arbitrary.test'), { code: 'push_device_invalid', status: 400 });
  for (const id of ['', 'a b', 'x'.repeat(201), 42, undefined]) {
    await assert.rejects(broker.register('alice', id, token), { code: 'push_device_invalid' });
    await assert.rejects(broker.remove('alice', id), { code: 'push_device_invalid' });
    await assert.rejects(broker.test('alice', id), { code: 'push_device_invalid' });
  }
  await broker.register('alice', 'phone', token);
  await broker.event('alice', { ...event, kind: 'anything' });
  await broker.event('alice', { ...event, mission: '../x' });
  await broker.event('alice', { ...event, agent: undefined });
  await broker.event('', event);
  assert.equal(calls.length, 0);
});

test('each device gets the title and body of its language, French without one', async () => {
  const { broker, calls } = setup();
  assert.deepEqual(await broker.register('alice', 'phone', token, 'en'), { ok: true, id: 'phone', language: 'en', name: '' });
  assert.equal((await broker.register('alice', 'tablet', tablet)).language, 'fr');
  await broker.event('alice', { ...event, kind: 'question' });
  await broker.event('alice', event);
  assert.deepEqual(
    calls.map((c) => [c.body.title, c.body.body]),
    [[en.question, en.body], [fr.question, fr.body], [en.reply, en.body], [fr.reply, fr.body]],
  );
  assert.equal(en.question, 'An agent is waiting for your answer');
  // french-ok: the title a French phone shows
  assert.equal(fr.question, 'Un agent attend ta réponse');
});

test('an unknown language falls back to French, a regional one keeps its language', () => {
  for (const v of ['xx', 'xx-YY', '', 42, { en: true }, '__proto__', 'constructor', undefined]) assert.equal(phoneLanguage(v), 'fr', String(v));
  assert.deepEqual(['en-GB', 'fr_BE', 'de-AT', 'pt-PT', 'zh-Hans-CN', 'zh'].map(phoneLanguage), ['en', 'fr', 'de', 'pt-BR', 'zh-CN', 'zh-CN']);
});

test('a new language replaces the previous one, for tests as well', async () => {
  const { broker, calls, tick } = setup();
  await broker.register('alice', 'phone', token, 'fr');
  await broker.test('alice', 'phone');
  tick();
  await broker.register('alice', 'phone', token, 'en');
  assert.equal((await broker.status('alice')).devices.length, 1);
  await broker.test('alice', 'phone');
  assert.deepEqual(calls.map((c) => [c.body.title, c.body.body, c.body.data]), [[fr.test, fr.body, { kind: 'test' }], [en.test, en.body, { kind: 'test' }]]);
});

test('a machine name goes in front of every title and disappears once withdrawn', async () => {
  const { broker, calls } = setup();
  assert.equal((await broker.register('alice', 'phone', token, 'en', 'Studio')).name, 'Studio');
  await broker.event('alice', { ...event, kind: 'question' });
  await broker.test('alice', 'phone');
  assert.equal((await broker.register('alice', 'phone', token, 'en')).name, '');
  await broker.event('alice', event);
  assert.deepEqual(calls.map((c) => c.body.title), [`Studio · ${en.question}`, `Studio · ${en.test}`, en.reply]);
});

test('a machine name is one short line, whatever the phone sends', async () => {
  const { broker } = setup();
  const named = async (v: unknown) => (await broker.register('alice', 'phone', token, 'en', v)).name;
  assert.equal(await named('  My\n\tMac\u202e '), 'My Mac');
  assert.equal([...(await named('\u{1F600}'.repeat(80)))].length, 24);
  for (const v of [undefined, null, 42, { a: 1 }, ['x'], '  \n ']) assert.equal(await named(v), '', String(v));
});

test('a refused token removes its registration, never the one sent again meanwhile', async () => {
  const during: { run: () => Promise<unknown> } = { run: async () => {} };
  const gone: Answer = async () => {
    await during.run();
    return refusal('DeviceNotRegistered')();
  };
  const { broker } = setup(gone);
  await broker.register('alice', 'phone', token);
  during.run = () => broker.register('alice', 'phone', tablet);
  await broker.event('alice', event);
  assert.equal((await broker.status('alice')).devices.length, 1);
  during.run = async () => {};
  await broker.event('alice', event);
  const status = await broker.status('alice');
  assert.deepEqual(status.devices, []);
  assert.equal(status.last?.code, 'push_device_gone', 'told even once the registration is gone');
});

test('a notification is sent again after an outage, a busy service or a rate limit', async () => {
  for (const failure of [offline, http(503), http(429), refusal('MessageRateExceeded')]) {
    const { broker, calls, pauses, last } = setup(failure, failure, sent);
    await broker.register('alice', 'phone', token);
    await broker.event('alice', event);
    assert.equal(calls.length, 3);
    assert.deepEqual(pauses, [2000, 8000]);
    assert.deepEqual(await last(), { at: 50_000, kind: 'reply', ok: true });
  }
});

test('attempts stop after the third, and the failure is told', async () => {
  const { broker, calls, last } = setup(offline);
  await broker.register('alice', 'phone', token);
  await broker.event('alice', event);
  assert.equal(calls.length, 3);
  assert.deepEqual(await last(), { at: 50_000, kind: 'reply', ok: false, code: 'push_provider_unavailable' });
});

test('a refusal is not repeated and keeps its own reason', async () => {
  const policy: Answer = () => { throw Object.assign(new Error('denied'), { name: 'PluginPolicyError' }); };
  const cases: [Answer, string][] = [
    [policy, 'push_not_allowed'], [http(400), 'push_delivery_refused'], [refusal('InvalidCredentials'), 'push_delivery_refused'],
  ];
  for (const [failure, code] of cases) {
    const { broker, calls, last } = setup(failure);
    await broker.register('alice', 'phone', token);
    await broker.event('alice', event);
    assert.equal(calls.length, 1);
    assert.equal((await last())?.code, code);
  }
});

test('a test answers at once, without a second attempt, and its result is kept', async () => {
  const { broker, calls, pauses, last } = setup(offline);
  await broker.register('alice', 'phone', token);
  await assert.rejects(broker.test('alice', 'phone'), { code: 'push_provider_unavailable', status: 502 });
  assert.equal(calls.length, 1);
  assert.deepEqual(pauses, []);
  assert.deepEqual(await last(), { at: 50_000, kind: 'test', ok: false, code: 'push_provider_unavailable' });
});

test('a phone that does not answer does not delay the others', async () => {
  const release: { now: () => void } = { now: () => {} };
  const held = new Promise<void>((resolve) => { release.now = resolve; });
  const { broker, calls, last } = setup(async () => { await held; return sent(); }, sent);
  await broker.register('alice', 'phone', token);
  await broker.register('alice', 'tablet', tablet);
  const done = broker.event('alice', event);
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.deepEqual(calls.map((c) => c.body.to), [token, tablet]);
  release.now();
  await done;
  assert.equal((await last())?.ok, true);
});

test('registrations the vault cannot open are told without its detail, and a phone that registers again is served', async () => {
  const { broker, calls, vault, rows } = setup();
  await broker.register('alice', 'phone', token);
  vault.key = 'k2';
  const unreadable = { code: 'push_storage_unreadable', message: 'push_storage_unreadable', status: 409 };
  await assert.rejects(broker.status('alice'), unreadable);
  await assert.rejects(broker.event('alice', event), unreadable);
  await assert.rejects(broker.test('alice', 'phone'), unreadable);
  await broker.register('alice', 'phone', token);
  await broker.event('alice', event);
  assert.equal(calls.length, 1);

  // Closed for now, the vault may open again: nothing is touched.
  const before = [...rows];
  vault.key = null;
  await assert.rejects(broker.register('alice', 'other', tablet), unreadable);
  assert.deepEqual([...rows], before);
  vault.key = 'k2';
  assert.deepEqual((await broker.status('alice')).devices.map((d) => d.id), ['phone']);
});

test('a phone that leaves while the vault is closed does not erase the others', async () => {
  const { broker, vault } = setup();
  await broker.register('alice', 'phone', token);
  await broker.register('alice', 'tablet', tablet);
  vault.key = null;
  await assert.rejects(broker.remove('alice', 'tablet'), { code: 'push_storage_unreadable' });
  vault.key = 'k1';
  assert.deepEqual((await broker.status('alice')).devices.map((d) => d.id), ['phone', 'tablet']);
});

test('a phone disconnected while the vault is closed is told nothing once it opens', async () => {
  const { broker, vault, calls } = setup();
  await broker.register('alice', 'phone', token, 'en', '', 'device-1');
  await broker.register('alice', 'tablet', tablet, 'en', '', 'device-2');
  vault.key = null;
  await broker.forget('alice', 'device-1');
  vault.key = 'k1';
  assert.deepEqual((await broker.status('alice')).devices.map((d) => d.id), ['tablet']);
  await broker.event('alice', event);
  assert.deepEqual(calls.map(({ body }) => body.to), [tablet]);
});

test('a phone is told in every language of Timon, the same things in each', () => {
  const languages = readdirSync(new URL('../../../app/src/locales/', import.meta.url), { withFileTypes: true }).filter((entry) => entry.isDirectory() && !entry.name.startsWith('.')).map(({ name }) => name);
  assert.deepEqual(Object.keys(PHONE_TEXTS).sort(), languages.sort());
  for (const [language, texts] of Object.entries(PHONE_TEXTS)) {
    for (const group of ['push', 'call'] as const) {
      assert.deepEqual(Object.keys(texts[group]).sort(), Object.keys(PHONE_TEXTS.en[group]).sort(), `${language} ${group}`);
    }
    for (const text of [...Object.values(texts.push), ...Object.values(texts.call)]) assert.ok(text.trim() && !/[{}]/.test(text), language);
  }
});

test('a phone whose access is taken away leaves the list of its account, alone', async () => {
  const { broker, calls } = setup();
  await broker.register('alice', 'phone', token, 'en', '', 'device-1');
  await broker.register('alice', 'tablet', tablet, 'en');
  await broker.register('bob', 'other', token, 'en', '', 'device-1');
  assert.deepEqual((await broker.status('alice')).devices.map((d) => d.access), ['device-1', undefined]);
  await broker.forget('alice', 'device-1');
  await broker.forget('alice', 'never-registered');
  assert.deepEqual((await broker.status('alice')).devices.map((d) => d.id), ['tablet']);
  assert.equal((await broker.status('bob')).devices.length, 1);
  await broker.event('alice', event);
  assert.deepEqual(calls.map(({ body }) => body.to), [tablet]);
});
