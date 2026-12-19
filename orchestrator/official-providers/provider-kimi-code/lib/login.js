// @ts-check
/**
 * How a Kimi Code account signs in from Timon (S7), in the shape a provider plugin writes
 * (`ProviderLoginDriver`): a PURE description the daemon plays (`backends/account-login.ts`), in a
 * staging folder first, then moved into the account's own folder, which is that account's
 * `KIMI_CODE_HOME` at every launch (`env.js`).
 *
 * Read from the Kimi Code 2.10.1 npm package (`src/cli/sub/login.ts`, `login-flow.ts`), without running it:
 *  - `kimi login` is a device-code sign-in with no machine-readable mode. It writes to stderr
 *    `Opening browser for Kimi device login: <url>`, then
 *    `If the browser did not open, paste the URL above and enter code: <code>`, and polls until the
 *    person approves (exit 0, `Logged in to …`) or refuses, or the code expires (exit 1,
 *    `Login cancelled…` / `Login failed: …`). It also tries to open the page in a browser of the
 *    machine it runs on, which nothing turns off; the page is shown in Timon all the same;
 *  - the token lands in `<KIMI_CODE_HOME>/credentials/<slot>.json` (`kimi-code`, or
 *    `kimi-code-env-<16 hex>` for another region, `usage.js`), with mode 0600. The login also writes
 *    the `config.toml` that names the managed provider and its models, and may write `region`,
 *    `region.json` and `business-ids.json`: a mission needs them as much as the token;
 *  - who is signed in: the access token is a JWT whose `user_id` claim names the Kimi account. The
 *    e-mail only comes from a network call (`GET /me`), which a sign-in check does not make. Only that
 *    claim is read; the token itself never leaves this file;
 *  - there is no `kimi logout` subcommand (only the `/logout` of its screen), so signing out removes
 *    the stored token.
 */
import { createHash } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { kimiEndpoints, kimiTokenSlot } from './usage.js';

const ANSI_RE = /\u001b\[[0-9;?]*[ -/]*[@-~]/g;
/** A credential file of Kimi Code's, for any region (`kimiTokenSlot`). */
const CREDENTIAL_RE = /^kimi-code(?:-env-[0-9a-f]{16})?\.json$/;
/** What `kimi login` writes besides the token, which the account's missions read. */
const LOGIN_FILES = Object.freeze(['config.toml', 'region', 'region.json', 'business-ids.json']);

/** @param {string} text */
function plain(text) {
  return text.replace(ANSI_RE, '');
}

/** @param {readonly string[]} parts */
function sha(parts) {
  return createHash('sha256').update(parts.join('\u0000')).digest('hex');
}

/** @param {unknown} v @returns {Record<string, unknown> | null} */
function asRecord(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v) ? /** @type {Record<string, unknown>} */ (v) : null;
}

/** @param {string} file */
function readJson(file) {
  try {
    return asRecord(JSON.parse(readFileSync(file, 'utf8')));
  } catch {
    return null;
  }
}

/** @param {unknown} value */
function str(value) {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

/** The claims of a JWT, unverified: who it names, not whether it is valid. @param {string} token */
function jwtPayload(token) {
  const part = token.split('.')[1];
  if (!part) return null;
  try {
    return asRecord(JSON.parse(Buffer.from(part, 'base64url').toString('utf8')));
  } catch {
    return null;
  }
}

/** The credential files of `home`, by name. @param {string} home */
function credentialFiles(home) {
  try {
    return readdirSync(join(home, 'credentials')).filter((name) => CREDENTIAL_RE.test(name));
  } catch {
    return [];
  }
}

/** @param {string} dir */
function privateDir(dir) {
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  if (process.platform !== 'win32') chmodSync(dir, 0o700);
}

/** @param {string} from @param {string} to @param {boolean} secret */
function move(from, to, secret) {
  rmSync(to, { force: true });
  renameSync(from, to);
  if (secret && process.platform !== 'win32') chmodSync(to, 0o600);
}

/**
 * The Kimi user `home` is signed in as: the `user_id` of the first stored token, in the order Kimi
 * itself picks its region (`kimiEndpoints`). Null when no usable token is there.
 *
 * @param {string} home
 * @returns {{ key: string; label: string } | null}
 */
export function kimiIdentity(home) {
  for (const endpoint of kimiEndpoints({}, home)) {
    const stored = readJson(join(home, 'credentials', `${kimiTokenSlot(endpoint)}.json`));
    const token = stored ? str(stored.access_token) : null;
    const user = token ? str(jwtPayload(token)?.user_id) : null;
    if (user) return { key: sha(['kimi-code', user]), label: user };
  }
  return null;
}

/** @type {import('@timon-ai/sdk/provider').ProviderLoginDriver} */
export const kimiLoginDriver = {
  promptKind: 'device-code',
  // Kimi's device code lives about as long as Codex's; the CLI gives up on its own when it expires.
  ttlMs: 15 * 60_000,
  args: () => ['login'],
  env: (dir, base) => ({ ...base, KIMI_CODE_HOME: dir, KIMI_CODE_NO_AUTO_UPDATE: '1' }),
  parse(output) {
    const text = plain(output);
    const url = /Kimi device login:\s*(https:\/\/\S+)/.exec(text)?.[1];
    const code = url ? /enter code:\s*([A-Za-z0-9-]+)/.exec(text)?.[1] : undefined;
    return url && code ? { kind: 'device-code', url, code } : null;
  },
  async identity(dir) {
    return kimiIdentity(dir);
  },
  install(staging, dest) {
    const tokens = credentialFiles(staging);
    if (!tokens.length) throw new Error('no Kimi Code sign-in to move');
    // The account's previous sign-in goes: a reconnect must not leave another region's token behind.
    const credentials = join(dest, 'credentials');
    privateDir(credentials);
    for (const name of credentialFiles(dest)) rmSync(join(credentials, name), { force: true });
    for (const name of tokens) move(join(staging, 'credentials', name), join(credentials, name), true);
    for (const name of LOGIN_FILES) {
      const from = join(staging, name);
      if (existsSync(from)) move(from, join(dest, name), false);
    }
  },
  async signOut(dir) {
    for (const name of credentialFiles(dir)) rmSync(join(dir, 'credentials', name), { force: true });
  },
};
