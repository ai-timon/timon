/**
 * Notifications of the phones, through Expo's push service: who registered, what is sent, what became
 * of it. The service only gets a generic text and the ids needed to open the right conversation.
 */
import { createHash } from 'node:crypto';
import type { PluginContext } from '../../../../packages/sdk/system/index.js';
import { PHONE_TEXTS, phoneLanguage } from './phone-texts.js';

const PUSH_URL = 'https://exp.host/--/api/v2/push/send';
const DEVICES_MAX = 10;
/**
 * Pauses before the second and third attempts. A notification lives 5 minutes: later, it would no
 * longer be news.
 */
const RETRY = [2_000, 8_000];

type Device = { id: string; token: string; at: number; language?: string; name?: string; access?: string };
/** What became of a send, without token nor title: the page shows it. */
type Sent = { at: number; kind: string; ok: boolean; code?: string };
type Results = { last?: Sent; devices?: Record<string, Sent> };
type Message = { kind: string; agent?: string; mission?: string; device?: string };
/** What the daemon's event bus told; checked before anything leaves with it. */
export type PushEvent = { kind: unknown; agent: unknown; mission: unknown };

export interface PushBrokerOptions {
  store: { get(key: string): Promise<unknown>; set(key: string, value: unknown): Promise<void> };
  /** Sealed by Timon's vault: the token of a phone lets anyone who has it notify that phone. */
  secrets: Pick<PluginContext['storage']['secrets'], 'get' | 'set'>;
  fetch: (url: string, init: RequestInit) => Promise<Pick<Response, 'ok' | 'status' | 'json'>>;
  now?: () => number;
  pause?: (ms: number) => Promise<unknown>;
}

class PushError extends Error {
  constructor(
    readonly code: string,
    readonly status = 409,
    /** The same send may go through a moment later. */
    readonly again = false,
  ) {
    super(code);
  }
}
const unavailable = () => new PushError('push_provider_unavailable', 502, true);

const isIdentifier = (value: unknown): value is string =>
  typeof value === 'string' && /^[A-Za-z0-9._:-]{1,200}$/.test(value);
const isToken = (value: unknown): value is string =>
  typeof value === 'string' && /^(ExpoPushToken|ExponentPushToken)\[[A-Za-z0-9_-]{10,200}\]$/.test(value);

/** Name the person gave this machine on the phone: one line, 24 characters at most. Empty when the phone knows a single machine. */
export function machineName(value: unknown): string {
  if (typeof value !== 'string') return '';
  return [...value.replace(/[\p{C}\s]+/gu, ' ').trim()].slice(0, 24).join('').trim();
}

const digest = (owner: string) => createHash('sha256').update(owner);
/** Two encodings: a secret's name is too short for the hexadecimal one, which the kv keys already use. */
const vaultName = (owner: string) => `push.${digest(owner).digest('base64url')}`;
const resultsKey = (owner: string) => `push:${digest(owner).digest('hex')}:last`;
const goneKey = (owner: string) => `push:${digest(owner).digest('hex')}:gone`;
const GONE_MAX = 100;

export function createPushBroker({
  store,
  secrets,
  fetch,
  now = Date.now,
  pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
}: PushBrokerOptions) {
  const serial = new Map<string, Promise<unknown>>();
  const tests = new Map<string, number>();

  /** Phones that lost their access while the vault was closed: still in the sealed list, told nothing. */
  async function gone(owner: string): Promise<string[]> {
    const saved = await store.get(goneKey(owner));
    return Array.isArray(saved) ? saved.filter((access): access is string => typeof access === 'string') : [];
  }

  async function read(owner: string): Promise<Device[]> {
    const left = new Set(await gone(owner));
    try {
      const saved = await secrets.get(vaultName(owner));
      const devices: unknown = saved === undefined ? [] : JSON.parse(saved);
      if (Array.isArray(devices)) return (devices as Device[]).filter(({ access }) => access === undefined || !left.has(access));
    } catch {
      // The vault's own error stays here: it may say more than a phone has to know.
    }
    throw new PushError('push_storage_unreadable');
  }

  /**
   * An empty list is sealed as well, never deleted: a delete works with the vault closed, and would
   * take with it the registrations that could not be read.
   */
  async function save(owner: string, devices: Device[]): Promise<void> {
    try {
      await secrets.set(vaultName(owner), JSON.stringify(devices));
    } catch {
      throw new PushError('push_storage_unreadable');
    }
  }

  function lock<T>(owner: string, run: () => Promise<T>): Promise<T> {
    const before = serial.get(owner) ?? Promise.resolve();
    const next = before.catch(() => {}).then(run);
    serial.set(owner, next);
    return next.finally(() => {
      if (serial.get(owner) === next) serial.delete(owner);
    });
  }

  /**
   * Unreadable registrations will never serve again: the phone that registers or leaves starts a new
   * list. A vault that is only closed for now refuses that new list too, so nothing is lost.
   */
  const readable = (owner: string) =>
    read(owner).catch((e: unknown): Device[] => {
      if (e instanceof PushError && e.code === 'push_storage_unreadable') return [];
      throw e;
    });

  async function results(owner: string): Promise<Results> {
    const saved = await store.get(resultsKey(owner));
    return saved && typeof saved === 'object' ? saved : {};
  }

  type Attempt = { id: string; sent: Sent; ticket?: { ticket: string; accepted: true }; error?: unknown };

  /** Keeps the result of the last send to each device. */
  async function note(owner: string, attempts: Attempt[]): Promise<void> {
    await lock(owner, async () => {
      const saved = await results(owner);
      const known = new Set((await readable(owner)).map((device) => device.id));
      const all = { ...saved.devices, ...Object.fromEntries(attempts.map(({ id, sent }) => [id, sent])) };
      const last = (attempts.find(({ sent }) => !sent.ok) ?? attempts.at(-1))?.sent;
      await store.set(resultsKey(owner), {
        last,
        devices: Object.fromEntries(Object.entries(all).filter(([id]) => known.has(id))),
      });
    }).catch(() => {});
  }

  async function send(owner: string, device: Device, data: Message, test: boolean) {
    const text = PHONE_TEXTS[phoneLanguage(device.language)].push;
    const title = test ? text.test : data.kind === 'question' ? text.question : text.reply;
    let response;
    try {
      response = await fetch(PUSH_URL, {
        method: 'POST',
        signal: AbortSignal.timeout(15_000),
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          to: device.token,
          title: device.name ? `${device.name} · ${title}` : title,
          body: text.body,
          data,
          channelId: 'timon-messages',
          priority: 'high',
          ttl: 300,
          tag: test ? 'timon-test' : `timon-${data.kind}-${data.mission}`,
        }),
      });
    } catch (e) {
      // The operator's policy refused the address: another attempt would be refused as well.
      if (e instanceof Error && e.name === 'PluginPolicyError') throw new PushError('push_not_allowed', 502);
      throw unavailable();
    }
    if (response.status === 429 || response.status >= 500) throw unavailable();
    if (!response.ok) throw new PushError('push_delivery_refused', 502);
    let result: { status?: string; id?: string; details?: { error?: string } } | undefined;
    try {
      result = ((await response.json()) as { data?: typeof result }).data;
    } catch {
      throw unavailable();
    }
    if (result?.status !== 'ok') {
      const reason = result?.details?.error;
      if (reason === 'MessageRateExceeded') throw unavailable();
      if (reason === 'DeviceNotRegistered') {
        // Only this token is gone: the phone may have sent a new one meanwhile.
        await lock(owner, async () =>
          save(owner, (await read(owner)).filter((d) => d.id !== device.id || d.token !== device.token)),
        );
        throw new PushError('push_device_gone', 502);
      }
      throw new PushError('push_delivery_refused', 502);
    }
    return { ticket: result.id || '', accepted: true as const };
  }

  /** A test answers at once: the person is watching. An event is tried again after an outage. */
  async function deliver(owner: string, device: Device, data: Message, test: boolean) {
    for (let n = 0; ; n++) {
      try {
        return await send(owner, device, data, test);
      } catch (e) {
        const wait = RETRY[n];
        if (test || wait === undefined || !(e instanceof PushError && e.again)) throw e;
        await pause(wait);
      }
    }
  }

  async function attempt(owner: string, device: Device, data: Message, test = false): Promise<Attempt> {
    const sent = { at: now(), kind: test ? 'test' : data.kind };
    try {
      const ticket = await deliver(owner, device, data, test);
      return { id: device.id, sent: { ...sent, ok: true }, ticket };
    } catch (error) {
      const code = error instanceof PushError ? error.code : 'push_unavailable';
      return { id: device.id, sent: { ...sent, ok: false, code }, error };
    }
  }

  return {
    async status(owner: string) {
      const devices = await read(owner);
      const { last, devices: sent = {} } = await results(owner);
      return {
        version: 1,
        experiment: true,
        devices: devices.map((d) => ({
          id: d.id,
          registeredAt: d.at,
          language: phoneLanguage(d.language),
          ...(d.access && { access: d.access }),
          ...(sent[d.id] && { last: sent[d.id] }),
        })),
        last: last ?? null,
        // Always so since Timon's vault seals the registrations; older pages and apps read it.
        ready: true,
      };
    },

    /**
     * `language`: the phone's app language, `name`: the machine's name on that phone, both kept sealed
     * with the device. The phone sends them again when they change, and the response confirms them.
     * `access`: the paired device the phone signs in as, so that its registration leaves with it.
     */
    async register(owner: string, id: unknown, token: unknown, language?: unknown, name?: unknown, access?: string) {
      if (!isIdentifier(id) || !isToken(token)) throw new PushError('push_device_invalid', 400);
      const tag = phoneLanguage(language);
      const label = machineName(name);
      return lock(owner, async () => {
        const devices = (await readable(owner)).filter((d) => d.id !== id && d.token !== token);
        if (devices.length >= DEVICES_MAX) throw new PushError('push_device_limit');
        devices.push({ id, token, at: now(), language: tag, ...(label && { name: label }), ...(access && { access }) });
        await save(owner, devices);
        return { ok: true, id, language: tag, name: label };
      });
    },

    async remove(owner: string, id: unknown) {
      if (!isIdentifier(id)) throw new PushError('push_device_invalid', 400);
      return lock(owner, async () => {
        await save(owner, (await readable(owner)).filter((d) => d.id !== id));
        return { ok: true };
      });
    },

    /** A phone lost its access: it is no longer told anything. */
    async forget(owner: string, access: string): Promise<void> {
      await lock(owner, async () => {
        try {
          const devices = await read(owner);
          const kept = devices.filter((d) => d.access !== access);
          if (kept.length < devices.length) await save(owner, kept);
        } catch {
          await store.set(goneKey(owner), [...await gone(owner), access].slice(-GONE_MAX));
        }
      });
    },

    async test(owner: string, id: unknown) {
      if (!isIdentifier(id)) throw new PushError('push_device_invalid', 400);
      const device = (await read(owner)).find((d) => d.id === id);
      if (!device) throw new PushError('push_device_missing', 404);
      if (now() - (tests.get(owner) ?? 0) < 10_000) throw new PushError('push_rate_limited', 429);
      tests.set(owner, now());
      const done = await attempt(owner, device, { kind: 'test' }, true);
      await note(owner, [done]);
      // Nothing left this computer: once the administrator allows it, the next test may follow at once.
      if (done.sent.code === 'push_not_allowed') tests.delete(owner);
      if (!done.ticket) throw done.error;
      return done.ticket;
    },

    async event(owner: string, event: PushEvent): Promise<void> {
      const { kind, agent, mission } = event;
      if (!owner || !isIdentifier(agent) || !isIdentifier(mission)) return;
      if (kind !== 'question' && kind !== 'reply') return;
      const devices = await read(owner);
      if (!devices.length) return;
      // `device`: the phone's own registration, by which it knows which of its machines speaks.
      // All at once: a phone that does not answer does not delay the others.
      const attempts = devices.map((device) => attempt(owner, device, { kind, agent, mission, device: device.id }));
      await note(owner, await Promise.all(attempts));
    },
  };
}
