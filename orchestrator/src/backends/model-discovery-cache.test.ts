/**
 * The model list a previous run found, served until a probe of this run answers (#790).
 *
 * A profile that names no model has no static list to fall back on: without the saved one,
 * a restart refuses the models its agents are already set to for as long as the first probe
 * takes, and forever while it fails. `forgetDiscoveredModels()` stands for the restart: the
 * memory goes, the disk stays. Each test takes a profile id of its own.
 */
import '../test-home.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

import { discoveredModelsFile } from '../paths.js';
import { catalogBackend, catalogClaimsModel } from './catalog.js';
import { discoveredModels, discoveryError, forgetDiscoveredModels, refreshAll, refreshModels } from './model-discovery.js';
import { registerProfile } from './registry.js';
import type { BackendProfile } from './types.js';

const { mountOfficialProviders } = await import('../../tests/helpers/official-providers.js');
await mountOfficialProviders();

/** The Antigravity, Hermes and Pi shape: every model comes from the probe. */
const dynamicProfile = (id: string): BackendProfile => ({ id, dialect: 'claude', label: id, models: [], defaultModel: null });

const slugsOf = (id: string) => discoveredModels(id)?.map((model) => model.slug) ?? null;
const savedSlugs = (id: string) =>
  (JSON.parse(readFileSync(discoveredModelsFile(id), 'utf8')) as { models: { slug: string }[] }).models.map((m) => m.slug);

function writeSaved(id: string, content: string): void {
  mkdirSync(dirname(discoveredModelsFile(id)), { recursive: true });
  writeFileSync(discoveredModelsFile(id), content);
}

test('after a restart the catalogue claims the saved models while the first probe is still running', async () => {
  const id = 'cache-cold-start';
  const profile = dynamicProfile(id);
  const remove = registerProfile('discovery-witness', profile, { trusted: true });
  try {
    await refreshModels(profile, true, async () => [
      { slug: 'model-b', supportedReasoningLevels: ['low', 'high'], contextWindow: 200_000 }, 'model-a',
    ]);
    const before = catalogBackend(id);
    forgetDiscoveredModels();

    let answer!: (slugs: string[]) => void;
    const probe = refreshModels(profile, true, () => new Promise<string[]>((resolve) => { answer = resolve; }));
    assert.equal(catalogClaimsModel(id, 'model-a'), true);
    assert.equal(catalogClaimsModel(id, 'model-b'), true);
    assert.equal(catalogClaimsModel(id, 'never-seen'), false);
    assert.deepEqual(catalogBackend(id), before, 'same order, default, levels and window as before the restart');

    // The fresh answer replaces the saved list, in memory and on disk.
    answer(['model-b', 'model-c']);
    await probe;
    assert.equal(catalogClaimsModel(id, 'model-a'), false);
    assert.equal(catalogClaimsModel(id, 'model-c'), true);
    assert.deepEqual(savedSlugs(id), ['model-b', 'model-c']);
  } finally { remove(); }
});

test('a probe that fails or answers nothing keeps the saved list, in memory and on disk', async () => {
  const id = 'cache-failed-probe';
  const profile = dynamicProfile(id);
  await refreshModels(profile, true, async () => ['kept']);
  forgetDiscoveredModels();

  await refreshModels(profile, true, async () => { throw new Error('offline'); });
  assert.deepEqual(slugsOf(id), ['kept']);
  assert.equal(discoveryError(id), 'offline');
  await refreshModels(profile, true, async () => []);
  assert.deepEqual(slugsOf(id), ['kept']);
  assert.deepEqual(savedSlugs(id), ['kept']);

  // Nothing learned in this run is needed: the next restart finds it too.
  forgetDiscoveredModels();
  assert.deepEqual(slugsOf(id), ['kept']);
});

test('a saved list does not count as a recent probe: the first read of a run still asks', async () => {
  const id = 'cache-ttl';
  const profile = dynamicProfile(id);
  await refreshModels(profile, true, async () => ['old']);
  forgetDiscoveredModels();
  assert.deepEqual(slugsOf(id), ['old']);
  await refreshModels(profile, false, async () => ['new']);
  assert.deepEqual(slugsOf(id), ['new']);
});

test('a damaged or unexpected file is no list, and the next discovery replaces it', async () => {
  const contents = {
    truncated: '{"origin":null,"models":[{"slug":"a"',
    empty: '',
    'not-an-object': 'null',
    'no-models': '{"origin":null}',
    'empty-list': '{"origin":null,"models":[]}',
    'bad-slug': '{"origin":null,"models":[{"slug":42}]}',
  };
  for (const [name, content] of Object.entries(contents)) {
    const id = `cache-damaged-${name}`;
    writeSaved(id, content);
    assert.equal(slugsOf(id), null, name);
    await refreshModels(dynamicProfile(id), true, async () => ['found']);
    forgetDiscoveredModels();
    assert.deepEqual(slugsOf(id), ['found'], name);
  }
});

test('a malformed detail of a saved model is dropped, the model stays', () => {
  const id = 'cache-bad-detail';
  writeSaved(id, JSON.stringify({ origin: null, models: [{ slug: 'a', contextWindow: -1, supportedReasoningLevels: 'high' }, { slug: 'b', contextWindow: 1000 }] }));
  const found = discoveredModels(id);
  assert.deepEqual(found?.map((m) => [m.slug, m.contextWindow, m.supportedReasoningLevels]), [['a', undefined, undefined], ['b', 1000, undefined]]);
});

test('the profile\'s metadata is not frozen in the saved list', async () => {
  const id = 'cache-metadata';
  const before: BackendProfile = {
    ...dynamicProfile(id), models: [{ slug: 'z-known', label: 'Old label', contextWindow: 1_000 }], defaultModel: 'z-known',
  };
  await refreshModels(before, true, async () => ['a-found', 'z-known']);
  forgetDiscoveredModels();
  const remove = registerProfile('discovery-witness', { ...before, models: [{ slug: 'z-known', label: 'New label', contextWindow: 2_000 }] }, { trusted: true });
  try {
    assert.deepEqual(catalogBackend(id)!.models.map((m) => [m.slug, m.label, m.contextWindow]), [
      ['z-known', 'New label', 2_000], ['a-found', 'a-found', undefined],
    ]);
  } finally { remove(); }
});

test('a saved list is dropped once the profile no longer points at its source', async () => {
  const original = globalThis.fetch;
  const endpoint = (url: string) => ({ modelsEndpoint: { url, format: 'openai' as const } });
  try {
    for (const [id, next] of [
      ['cache-moved', endpoint('https://two.invalid/v1/models')],
      ['cache-static', { modelsEndpoint: undefined }],
    ] as const) {
      const profile: BackendProfile = { ...dynamicProfile(id), ...endpoint('https://one.invalid/v1/models?key=secret') };
      globalThis.fetch = (async () => new Response(JSON.stringify({ data: [{ id: 'from-one' }] }))) as typeof fetch;
      await refreshModels(profile, true);
      assert.doesNotMatch(readFileSync(discoveredModelsFile(id), 'utf8'), /invalid|secret/, 'the address is not written down');

      globalThis.fetch = (async () => { throw new Error('offline'); }) as typeof fetch;
      forgetDiscoveredModels();
      await refreshModels(profile, true);
      assert.deepEqual(slugsOf(id), ['from-one'], 'same source: the list holds');

      forgetDiscoveredModels();
      refreshAll([{ profile: { ...profile, ...next } }], true);
      assert.equal(slugsOf(id), null, id);
    }
  } finally { globalThis.fetch = original; }
});

test('a list that cannot be saved still serves this run, and no temporary file is left', async () => {
  const id = 'cache-unwritable';
  // A folder where the file goes: the rename is refused on every system.
  mkdirSync(discoveredModelsFile(id), { recursive: true });
  await refreshModels(dynamicProfile(id), true, async () => ['a']);
  assert.deepEqual(slugsOf(id), ['a']);
  assert.equal(discoveryError(id), null);
  assert.deepEqual(readdirSync(dirname(discoveredModelsFile(id))).filter((name) => name.endsWith('.tmp')), []);
});

test('a profile id that is not a file name stays inside the folder', () => {
  const folder = dirname(discoveredModelsFile('plain'));
  for (const id of ['../escape', '..\\escape', 'claude@acc/1', '..']) assert.equal(dirname(discoveredModelsFile(id)), folder, id);
});
