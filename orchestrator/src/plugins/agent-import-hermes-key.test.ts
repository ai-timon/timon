/**
 * The manifest key of a Hermes profile (plugins/agent-import, built
 * `lib/index.js`): cut to 60 characters, a long name must still give a key the
 * manifest schema accepts, alone or numbered after a collision.
 */
import '../test-home.js';
import assert from 'node:assert/strict';
import { test } from 'node:test';

type ProfileInput = {
  name: string;
  tree: { files: Map<string, Uint8Array>; skipped: Array<{ path: string; reason: string }>; notices: unknown[]; totalBytes: number };
  envNames: string[];
  hasHistory: boolean;
};

const lib = await import('../../../plugins/agent-import/lib/index.js') as unknown as {
  hermesToManifest(profiles: ProfileInput[]): { agents: Array<{ key: string }> };
};

/** The key grammar of the manifest (`SOURCE_KEY_RE`). */
const KEY_RE = /^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/;
const STEM = 'a'.repeat(59);

const keysOf = (...names: string[]): string[] => lib.hermesToManifest(names.map((name) => ({
  name,
  tree: { files: new Map(), skipped: [], notices: [], totalBytes: 0 },
  envNames: [],
  hasHistory: false,
}))).agents.map((agent) => agent.key);

function assertValid(keys: string[]): void {
  for (const key of keys) {
    assert.match(key, KEY_RE);
    assert.ok(!key.includes('--'), `double hyphen in ${key}`);
  }
  assert.equal(new Set(keys).size, keys.length, 'keys are unique');
}

test('a profile name with a separator at the cut gives a valid key', () => {
  for (const name of [`${STEM}_prod`, `${STEM}-prod`]) {
    const keys = keysOf(name);
    assertValid(keys);
    assert.deepEqual(keys, [STEM]);
  }
});

test('long profile names that collide once cut are numbered with a single hyphen', () => {
  const keys = keysOf(`${STEM}_prod`, `${STEM}_1`, `${STEM}_2`);
  assertValid(keys);
  assert.deepEqual(keys, [STEM, `${STEM}-2`, `${STEM}-3`]);
});

test('a hundred colliding names of full length stay within the key limit', () => {
  const keys = keysOf(...Array.from({ length: 100 }, (_, i) => `${'b'.repeat(60)}_${i}`));
  assertValid(keys);
  assert.equal(keys.at(-1), `${'b'.repeat(60)}-100`);
});

test('short names keep their key', () => {
  assert.deepEqual(keysOf('default', 'my_profile', '___'), ['default', 'my-profile', 'profile']);
});
