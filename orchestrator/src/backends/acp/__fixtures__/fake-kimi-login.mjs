#!/usr/bin/env node
/**
 * A stand-in for `kimi login` (Kimi Code 2.10.1, `src/cli/sub/login-flow.ts`), for the account tests:
 * it prints the device-code prompt the real one writes to stderr, then waits for the test to play the
 * person on the page, in the folder it was started in (the daemon's staging folder):
 *  - a file `approve` holding a Kimi user id: it writes a fake sign-in into its `KIMI_CODE_HOME`, as
 *    the real one does (the token file, `config.toml`, `region`), and exits 0;
 *  - a file `deny`: "Login cancelled", exit 1, as when the person refuses or the code expires.
 * It refuses to run without a `KIMI_CODE_HOME`, so it never writes into a real `~/.kimi-code`, and
 * gives up on its own after 30 s so that no run can leave it behind.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const home = process.env.KIMI_CODE_HOME;
if (process.argv[2] !== 'login' || !home) {
  process.stderr.write('fake kimi: only `kimi login` with a KIMI_CODE_HOME\n');
  process.exit(2);
}

const part = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
/** What `kimi login` stores, with placeholders a test can look for in what leaves the daemon. */
function signIn(user) {
  const credentials = join(home, 'credentials');
  mkdirSync(credentials, { recursive: true, mode: 0o700 });
  const access = `${part({ alg: 'none' })}.${part({ user_id: user, scope: 'kimi-code' })}.fake-access-signature-${user}`;
  writeFileSync(join(credentials, 'kimi-code.json'), JSON.stringify({
    access_token: access,
    refresh_token: `fake-refresh-${user}`,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    scope: 'kimi-code',
    token_type: 'Bearer',
    expires_in: 3600,
  }), { mode: 0o600 });
  writeFileSync(join(home, 'config.toml'), '[providers."managed:kimi-code"]\ntype = "kimi"\n');
  writeFileSync(join(home, 'region'), 'mainland-cn\n');
}

process.stderr.write('\nOpening browser for Kimi device login: https://www.kimi.com/code/authorize_device?user_code=KIMI-7Q2X\n');
process.stderr.write('If the browser did not open, paste the URL above and enter code: \u001b[1mKIMI-7Q2X\u001b[0m\n');
process.stderr.write('Code expires in 900s.\nWaiting for authorization to complete...\n');

const started = Date.now();
const timer = setInterval(() => {
  const approve = join(process.cwd(), 'approve');
  // The file exists before its text does: an empty one is still being written.
  const user = existsSync(approve) ? readFileSync(approve, 'utf8').trim() : '';
  if (user) {
    clearInterval(timer);
    signIn(user);
    process.stderr.write('Logged in to managed:kimi-code.\n');
    process.exit(0);
  }
  if (existsSync(join(process.cwd(), 'deny'))) {
    clearInterval(timer);
    process.stderr.write('Login cancelled: The user denied the authorization request.\n');
    process.exit(1);
  }
  if (Date.now() - started > 30_000) {
    clearInterval(timer);
    process.stderr.write('Login failed: timed out\n');
    process.exit(1);
  }
}, 20);
