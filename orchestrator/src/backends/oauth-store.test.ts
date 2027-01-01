import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { exchangeRefreshToken, writeStoreAtomically } from './oauth-store.ts';

function exchange(body: string) {
  return exchangeRefreshToken({
    tokenEndpoint: 'https://provider.invalid/token',
    refreshToken: 'old-refresh',
    clientId: 'client',
    fetchImpl: async () => new Response(body, { status: 200 }),
    now: () => 1_000,
  });
}

for (const body of ['null', '[]', '"ok"', '42', 'not json']) {
  test(`a 200 token response of ${body} is refused with a readable error`, async () => {
    await assert.rejects(exchange(body), (error: unknown) => {
      assert.ok(error instanceof Error);
      assert.ok(!(error instanceof TypeError));
      assert.equal(error.message, 'token endpoint returned a non-JSON body');
      return true;
    });
  });
}

test('a JSON object token response is still accepted', async () => {
  assert.deepEqual(
    await exchange('{"access_token":"new","refresh_token":"rotated","expires_in":60}'),
    { accessToken: 'new', refreshToken: 'rotated', expiresAt: 61_000 },
  );
});

test('writes in the same millisecond never share a temporary file', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'timon-oauth-store-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const now = 1_700_000_000_000;
  t.mock.method(Date, 'now', () => now);

  // Another writer of the same millisecond, caught between its write and its
  // rename: a name made of the time and the pid alone would take its file.
  const inFlight = `.${now}-${process.pid}.tmp`;
  writeFileSync(join(dir, inFlight), 'in flight');

  assert.equal(writeStoreAtomically(join(dir, 'a.json'), { token: 'a' }), true);
  assert.equal(writeStoreAtomically(join(dir, 'b.json'), { token: 'b' }), true);

  assert.deepEqual(JSON.parse(readFileSync(join(dir, 'a.json'), 'utf8')), { token: 'a' });
  assert.deepEqual(JSON.parse(readFileSync(join(dir, 'b.json'), 'utf8')), { token: 'b' });
  assert.deepEqual(readdirSync(dir).sort(), [inFlight, 'a.json', 'b.json'].sort());
  assert.equal(readFileSync(join(dir, inFlight), 'utf8'), 'in flight');
});
