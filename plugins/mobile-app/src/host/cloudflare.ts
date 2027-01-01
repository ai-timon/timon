/**
 * "My Cloudflare" without a terminal: Timon publishes the relay Worker to the person's own
 * account, with the Cloudflare key they paste into the page. The key is used only for the
 * duration of the call: it is neither stored nor logged. Same calls as `wrangler deploy`.
 */
import { Resolver } from 'node:dns/promises';
import { RELAY_WORKER_CONFIG, RELAY_WORKER_MODULES, type RelayWorkerConfig } from '../relay-worker.js';

const API = 'https://api.cloudflare.com/client/v4';
const TOKEN = /^[A-Za-z0-9_-]{30,200}$/;
const MACHINE = /^[A-Za-z0-9_-]{43}$/;
const ACCOUNT = /^[0-9a-f]{32}$/;

/** Cloudflare's key creation page, with the two useful permissions already ticked. */
export const TOKEN_URL = 'https://dash.cloudflare.com/profile/api-tokens?' + new URLSearchParams({
  permissionGroupKeys: JSON.stringify([{ key: 'workers_scripts', type: 'edit' }, { key: 'account_settings', type: 'read' }]),
  accountId: '*',
  zoneId: 'all',
  name: 'Timon relay',
}).toString();

export type CloudflareErrorCode =
  | 'cloudflare_token' | 'cloudflare_denied' | 'cloudflare_unreachable' | 'cloudflare_failed'
  | 'cloudflare_no_account' | 'cloudflare_subdomain' | 'identity_unreadable';

export class CloudflareError extends Error {
  /** `codes`: what Cloudflare answered, for the callers that know how to go on. */
  constructor(readonly code: CloudflareErrorCode, readonly codes: number[] = []) {
    super(code);
  }
}

export type WorkerModule = { name: string; content: string };
export type WorkerBundle = { settings: RelayWorkerConfig; modules: WorkerModule[] };
export type CloudflareAccount = { id: string; name: string };
export type Cloudflare = {
  accounts(token: unknown): Promise<CloudflareAccount[]>;
  /** `check` hears the address before anything is published, and may refuse it. */
  install(token: unknown, account: unknown, machine: string | null | undefined, check?: (origin: string) => void): Promise<{ origin: string; ready: boolean }>;
  online(origin: string, anyway?: boolean): Promise<boolean>;
};

/**
 * One Worker per machine, always under the same name: a new installation updates it.
 * A name ending in "-" would not make a valid address: only that case changes.
 */
export const workerName = (machine: string): string =>
  ('timon-relay-' + machine.slice(0, 10).toLowerCase().replaceAll('_', 'x')).replace(/-$/, 'x');

/** The Worker and its settings, embedded by `scripts/build-relay-worker.mjs`. */
export function bundledWorker(): WorkerBundle {
  return {
    settings: RELAY_WORKER_CONFIG,
    modules: Object.entries(RELAY_WORKER_MODULES).map(([name, content]) => ({ name, content })),
  };
}

/** `multipart/form-data` body written by hand: it goes through `ctx.fetch` without depending on FormData. */
export function uploadForm(metadata: unknown, modules: WorkerModule[]): { body: string; type: string } {
  const boundary = 'timon-' + crypto.randomUUID();
  const part = (name: string, type: string, content: string): string =>
    `--${boundary}\r\nContent-Disposition: form-data; name="${name}"; filename="${name}"\r\nContent-Type: ${type}\r\n\r\n${content}\r\n`;
  const body = part('metadata', 'application/json', JSON.stringify(metadata))
    + modules.map((module) => part(module.name, 'application/javascript+module', module.content)).join('')
    + `--${boundary}--\r\n`;
  return { body, type: `multipart/form-data; boundary=${boundary}` };
}

/** Upload metadata; `migrated`: the `Machine` class already exists on this Worker. */
export function uploadMetadata(settings: RelayWorkerConfig, machines: string[], migrated: boolean) {
  const { tag, ...step } = settings.migration;
  return {
    main_module: 'worker.mjs',
    compatibility_date: settings.compatibility_date,
    compatibility_flags: settings.compatibility_flags,
    bindings: [
      ...settings.durable_objects.map((object) => ({ type: 'durable_object_namespace', name: object.name, class_name: object.class_name })),
      { type: 'plain_text', name: 'ALLOWED_HOSTS', text: machines.join(',') },
      ...settings.ratelimits.map((limit) => ({ type: 'ratelimit', name: limit.name, namespace_id: limit.namespace_id, simple: limit.simple })),
    ],
    ...(migrated ? {} : { migrations: { new_tag: tag, steps: [step] } }),
    // No logs: the relay keeps no trace of anything.
    observability: { enabled: false },
  };
}

/** The part of node's `Resolver` that `publicDns` uses. */
export type DnsResolver = Pick<Resolver, 'setServers'> & {
  resolveNs(zone: string): Promise<string[]>;
  resolve4(host: string): Promise<string[]>;
};

let nameservers: string[] | undefined;

/**
 * Is the address published? Asked of the workers.dev name servers themselves.
 * They tell the truth at once and cache nothing. A resolver (macOS, 1.1.1.1,
 * 8.8.8.8) asked too early would keep "unknown address" for 30 minutes
 * (workers.dev SOA): it is asked only once the address is published.
 * These servers give no IP address: "unknown" (ENOTFOUND) while the account's
 * subdomain does not exist, "exists" (empty answer, ENODATA) afterwards.
 */
export async function publicDns(
  host: string,
  { make = () => new Resolver({ timeout: 3_000, tries: 1 }) }: { make?: () => DnsResolver } = {},
): Promise<boolean> {
  try {
    if (!nameservers) {
      const system = make();
      const names = await system.resolveNs('workers.dev');
      const ips = (await Promise.all(names.map((name) => system.resolve4(name).catch((): string[] => [])))).flat();
      if (!ips.length) return false;
      nameservers = ips;
    }
    const resolver = make();
    resolver.setServers(nameservers);
    return (await resolver.resolve4(host)).length > 0;
  } catch (error) {
    return field(error, 'code') === 'ENODATA';
  }
}

/** Only the workers.dev addresses this plugin creates are watched. */
export function relayHost(origin: string): string | null {
  try {
    const url = new URL(origin);
    if (url.protocol !== 'https:' || url.origin !== origin || !/^timon-relay-[a-z0-9-]+\.[a-z0-9-]+\.workers\.dev$/.test(url.hostname)) return null;
    return url.hostname;
  } catch {
    return null;
  }
}

/** Reads one field of an answer of the network without trusting its shape. */
function field(value: unknown, key: string): unknown {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>)[key] : undefined;
}

function errorCodes(data: unknown): number[] {
  const errors = field(data, 'errors');
  return Array.isArray(errors) ? errors.map((error) => field(error, 'code')).filter((code) => typeof code === 'number') : [];
}

/** The name in an answer about the workers.dev subdomain, `null` when the account has none. */
function subdomainOf(result: unknown): string | null {
  const name = field(result, 'subdomain');
  return typeof name === 'string' && name ? name : null;
}

type Call = {
  method?: string;
  body?: unknown;
  type?: string;
  /** The Cloudflare codes that mean "does not exist yet": the call then gives `undefined`. */
  missing?: number[];
  headers?: Record<string, string>;
};

export type CloudflareOptions = {
  fetch: (url: string, init?: RequestInit) => Promise<Response>;
  worker?: () => WorkerBundle;
  random?: () => string;
  wait?: (ms: number) => Promise<unknown>;
  dns?: (host: string) => Promise<boolean>;
};

export function createCloudflare({
  fetch,
  worker = bundledWorker,
  random = () => crypto.randomUUID(),
  wait = (ms) => new Promise((done) => setTimeout(done, ms)),
  dns = publicDns,
}: CloudflareOptions): Cloudflare {
  const call = async (token: string, path: string, { method = 'GET', body, type = 'application/json', missing, headers }: Call = {}): Promise<unknown> => {
    let response: Response;
    try {
      response = await fetch(API + path, {
        method,
        signal: AbortSignal.timeout(30_000),
        headers: { authorization: `Bearer ${token}`, ...(body === undefined ? {} : { 'content-type': type }), ...headers },
        ...(body === undefined ? {} : { body: typeof body === 'string' ? body : JSON.stringify(body) }),
      });
    } catch (error) {
      throw new CloudflareError(field(error, 'name') === 'PluginPolicyError' ? 'cloudflare_denied' : 'cloudflare_unreachable');
    }
    const data: unknown = await response.json().catch(() => null);
    if (response.ok && field(data, 'success') !== false) return field(data, 'result');
    const codes = errorCodes(data);
    if (missing && (response.status === 404 || codes.some((code) => missing.includes(code)))) return undefined;
    if (response.status === 401 || response.status === 403 || codes.some((code) => [1000, 6003, 9109, 10000].includes(code))) {
      throw new CloudflareError('cloudflare_token');
    }
    throw new CloudflareError('cloudflare_failed', codes);
  };

  const usable = (token: unknown): string => {
    if (typeof token !== 'string' || !TOKEN.test(token.trim())) throw new CloudflareError('cloudflare_token');
    return token.trim();
  };

  /** The accounts this key can use, so the person confirms theirs. */
  async function accounts(raw: unknown): Promise<CloudflareAccount[]> {
    const list = await call(usable(raw), '/accounts?per_page=50');
    if (!Array.isArray(list) || !list.length) throw new CloudflareError('cloudflare_no_account');
    return list.map((account) => {
      const id = String(field(account, 'id'));
      return { id, name: String(field(account, 'name') ?? id) };
    });
  }

  /** The account's workers.dev subdomain, created when missing with a random free name. */
  async function subdomain(token: string, account: string): Promise<string> {
    const current = subdomainOf(await call(token, `/accounts/${account}/workers/subdomain`, { missing: [10007] }));
    if (current) return current;
    for (let attempt = 0; attempt < 3; attempt++) {
      const name = 'timon-' + random().replace(/[^a-z0-9]/g, '').slice(0, 8);
      try {
        const made = subdomainOf(await call(token, `/accounts/${account}/workers/subdomain`, { method: 'PUT', body: { subdomain: name } }));
        if (made) return made;
      } catch (error) {
        // 10031: the name is taken, another one is drawn.
        if (error instanceof CloudflareError && error.codes.includes(10031)) continue;
        throw error instanceof CloudflareError && error.code === 'cloudflare_failed' ? new CloudflareError('cloudflare_subdomain') : error;
      }
    }
    throw new CloudflareError('cloudflare_subdomain');
  }

  /**
   * Publishes or updates this machine's relay, enables its workers.dev address
   * and returns its origin. `ready` tells whether `/health` already answers (a
   * brand-new subdomain can take a few minutes to appear).
   */
  async function install(raw: unknown, account: unknown, machine: string | null | undefined, check: (origin: string) => void = () => {}): Promise<{ origin: string; ready: boolean }> {
    const token = usable(raw);
    if (typeof account !== 'string' || !ACCOUNT.test(account)) throw new CloudflareError('cloudflare_no_account');
    if (!machine || !MACHINE.test(machine)) throw new CloudflareError('identity_unreadable');
    const { settings, modules } = worker();
    const name = workerName(machine);
    const origin = `https://${name}.${await subdomain(token, account)}.workers.dev`;
    check(origin);
    const service = await call(token, `/accounts/${account}/workers/services/${name}`, { missing: [10090, 10007] });
    const migrated = field(field(field(service, 'default_environment'), 'script'), 'migration_tag') === settings.migration.tag;
    const form = uploadForm(uploadMetadata(settings, [machine], migrated), modules);
    await call(token, `/accounts/${account}/workers/scripts/${name}`, { method: 'PUT', body: form.body, type: form.type });
    await call(token, `/accounts/${account}/workers/scripts/${name}/subdomain`, {
      method: 'POST', body: { enabled: true, previews_enabled: false }, headers: { 'Cloudflare-Workers-Script-Api-Date': '2025-08-01' },
    });
    let ready = false;
    for (let attempt = 0; attempt < 4 && !ready; attempt++) {
      if (attempt) await wait(3_000);
      ready = await online(origin);
    }
    return { origin, ready };
  }

  /**
   * Does the relay answer? Public DNS first, to leave nothing in the computer's cache. A network
   * that blocks it would say no for ever: `anyway` asks the relay all the same.
   */
  async function online(origin: string, anyway = false): Promise<boolean> {
    const host = relayHost(origin);
    if (!host || !(anyway || await dns(host))) return false;
    try {
      const health = await fetch(origin + '/health', { signal: AbortSignal.timeout(5_000) });
      return health.ok && field(await health.json().catch(() => null), 'ok') === true;
    } catch {
      return false;
    }
  }

  return { accounts, install, online };
}
