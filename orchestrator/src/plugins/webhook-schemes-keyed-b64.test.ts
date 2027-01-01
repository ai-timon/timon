/**
 * Keyed signature headers (`t=...,v1=...`) whose signature is base64: the `=`
 * padding belongs to the value, and accepting it loosens nothing else.
 */
import '../test-home.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { WebhookSchemeSchema, verifyWithScheme, type WebhookScheme } from './webhook-schemes.js';

const NOW = 1_800_000_000_000;
const T = String(NOW / 1000);
const SECRET = 'made-up-shared-value-for-this-test';
const body = Buffer.from('{"event":"opened"}');

// The digest length decides the padding: 32 bytes end in `=`, 64 bytes in `==`.
// The schema offers no 64-byte digest today, so that case is set past it: the
// header parser does not know the algorithm and must take both paddings.
for (const [algorithm, padding] of [['sha256', '='], ['sha512', '==']] as const) {
  const declared = WebhookSchemeSchema.parse({
    kind: 'hmac', algorithm: 'sha256', encoding: 'base64',
    signature: { format: 'keyed', header: 'x-keyed', key: 'v1', timestampKey: 't' },
    signed: '{timestamp}.{body}', timestamp: { from: 'signature', unit: 's', windowS: 300 },
    secret: { sources: ['provided'], minLength: 16 },
  });
  const scheme = { ...declared, algorithm } as WebhookScheme;
  const signWith = (secret: string) => createHmac(algorithm, secret).update(`${T}.${body.toString()}`).digest('base64');
  const good = signWith(SECRET);
  const forged = signWith('another-made-up-value-for-this-test');
  const bare = good.slice(0, -padding.length);
  const check = (header: string) => {
    const v = verifyWithScheme(scheme, SECRET, body, { 'x-keyed': header }, NOW);
    return v.ok ? 'ok' : v.reason;
  };

  test(`keyed base64 ${algorithm}: a signature padded with ${padding} is verified`, () => {
    assert.match(good, new RegExp(`[^=]${padding}$`));
    assert.equal(check(`t=${T},v1=${good}`), 'ok');
    assert.equal(check(`v1=${good},t=${T}`), 'ok', 'signature first');
    assert.equal(check(`t=${T},v1=${forged},v1=${good}`), 'ok', 'rolling secret: second v1 matches');
    assert.equal(check(`t=${T},v0=${forged},v1=${good}`), 'ok', 'a padded value of another version is skipped');
  });

  test(`keyed base64 ${algorithm}: a forged or altered signature is a mismatch`, () => {
    assert.equal(check(`t=${T},v1=${forged}`), 'bad_signature', 'other secret');
    assert.equal(check(`t=${T},v1=${bare}`), 'bad_signature', 'padding removed');
    assert.equal(check(`t=${Number(T) + 1},v1=${good}`), 'bad_signature', 'timestamp is signed');
  });

  test(`keyed base64 ${algorithm}: malformed items are still a missing signature`, () => {
    for (const [val, why] of [
      ['', 'empty'],
      ['=', 'padding alone'],
      ['==', 'double padding alone'],
      [`${bare}===`, 'more than two ='],
      [`a=${good}`, '= inside the value'],
      [`${good} `, 'trailing space'],
      [` ${good}`, 'leading space'],
      [`${good}\n`, 'trailing line break'],
      [`${good},`, 'trailing comma'],
    ] as const) {
      assert.equal(check(`t=${T},v1=${val}`), 'missing_signature', why);
    }
    assert.equal(check(`t=${T}=,v1=${good}`), 'missing_signature', 'a timestamp has no padding');
    assert.equal(check(`t=${T},V1=${good}`), 'missing_signature', 'keys are lowercase');
  });
}
