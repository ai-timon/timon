import '../test-home.js';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { setRedactionSource } from '../secrets/redact.js';
import { scrubJson, scrubText } from './scrub.js';

const previous = setRedactionSource(() => ['vault-wide-value-0123']);
after(() => { setRedactionSource(previous); });

test('a secret is replaced in every form a JSON serializer may give it', () => {
  const value = 'a"b\\c\nd\r\t/+\u00e9\u0001😀';
  const forms = {
    raw: value,
    'JSON.stringify': JSON.stringify(value).slice(1, -1),
    'escaped slash and non-ASCII': 'a\\"b\\\\c\\nd\\r\\t\\/+\\u00e9\\u0001\\ud83d\\ude00',
    'numeric escapes, upper case': 'a\\u0022b\\u005Cc\\u000Ad\\u000D\\u0009\\u002F\\u002B\\u00E9\\u0001\\uD83D\\uDE00',
  };
  for (const [form, written] of Object.entries(forms)) {
    assert.equal(scrubText(`{"key":"${written}"} then ${written}`, { KEY: value }), '{"key":"[secret KEY]"} then [secret KEY]', form);
  }
});

test('a value that matches inside its own escaped form leaves nothing behind', () => {
  // A backslash followed by "n", not a newline.
  assert.equal(scrubText('"\\\\nab"', { KEY: '\\nab' }), '"[secret KEY]"');
});

test('a secret that contains another one is replaced whole, escaped or not', () => {
  const secrets = { INNER: 'x"y', OUTER: 'x"y"z' };
  assert.equal(scrubText('x"y"z x\\"y\\"z x\\"y', secrets), '[secret OUTER] [secret OUTER] [secret INNER]');
});

test('ordinary text, an empty value and broken escapes are left alone', () => {
  const text = 'C:\\temp \\u00 \\uZZZZ \\x \\';
  assert.equal(scrubText(text, { EMPTY: '', KEY: 'q"w' }), text);
});

test('a secret as long as the vault accepts is replaced', () => {
  const value = 'ab"\\'.repeat(4096);
  assert.equal(scrubText(JSON.stringify(value), { KEY: value }), '"[secret KEY]"');
});

test('a parsed value is scrubbed on strings and keys, with the vault-wide redaction on top', () => {
  assert.deepEqual(
    scrubJson({ n: 1, none: null, list: ['k7', { k7: 'vault-wide-value-0123' }], nested: '{"a":"k7"}' }, { KEY: 'k7' }),
    { n: 1, none: null, list: ['[secret KEY]', { '[secret KEY]': '***' }], nested: '{"a":"[secret KEY]"}' },
  );
});
