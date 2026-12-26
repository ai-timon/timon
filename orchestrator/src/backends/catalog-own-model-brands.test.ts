/**
 * Issue #604 — first-party model-brand ownership (`ownModelBrands`) on the backend catalogue.
 *
 * Proves that:
 * - official model-maker profiles expose their declared `ownModelBrands` on `CatalogBackend`;
 * - named subscription account instances (`claude@<id>`, `codex@<id>`) inherit them from their base profile;
 * - aggregators and harnesses omit `ownModelBrands`;
 * - non-product custom/redirected profiles never claim first-party ownership even if they declare it.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { removeHomeOnExit } from '../../tests/helpers/test-home.js';

const TMP_HOME = mkdtempSync(join(tmpdir(), 'timon-own-model-brands-'));
process.env.TIMON_HOME = TMP_HOME;
removeHomeOnExit(TMP_HOME);

// Activate API-key-backed official providers for the catalogue checks without touching the vault.
process.env.KIMI_API_KEY = 'test-kimi-key';
process.env.ZAI_API_KEY = 'test-zai-key';
process.env.OLLAMA_API_KEY = 'test-ollama-key';
process.env.LLMTR_API_KEY = 'test-llmtr-key';

const { mountOfficialProviders, stubCliBinaries } = await import('../../tests/helpers/official-providers.js');
await stubCliBinaries('grok', 'kimi', 'qwen', 'copilot', 'pi', 'opencode', 'hermes-acp', 'agy', 'acme-stub-cli');
await mountOfficialProviders();

const { catalogBackend } = await import('./catalog.js');
const { productModelBrands } = await import('./builtin-declarations.js');
const { registerDialect, registerProfile, registerFileProfile } = await import('./registry.js');
const accounts = await import('./accounts.js');

type Dialect = import('./types.js').Dialect;

const stubDialect: Dialect = {
  defaultCmd: 'acme-stub-cli',
  persistentProcess: false,
  finishMissionOnExit: false,
  sessionResumable: true,
  sessionStore: 'global',
  permissionModel: 'none',
  rateLimitReporting: 'none',
  hostedConnectors: false,
  async buildSpawn(opts, runtime) {
    return { cmd: runtime.cmd, args: [], cwd: opts.cfg.cwd, initialStdin: null };
  },
  writeUserInput() { /* one-shot */ },
  parseLine() { return []; },
  extractSessionId() { return null; },
};

registerDialect('third-party', 'ownership-stub', stubDialect);

test('official first-party model-maker profiles expose ownModelBrands on CatalogBackend', () => {
  const expected: Record<string, string[]> = {
    claude: ['claude'],
    codex: ['openai'],
    grok: ['grok'],
    kimi: ['moonshot'],
    'kimi-code': ['moonshot'],
    qwen: ['qwen'],
    zai: ['zhipu'],
  };
  for (const [id, brands] of Object.entries(expected)) {
    const entry = catalogBackend(id);
    assert.ok(entry, `${id} should be active in the catalogue`);
    assert.deepEqual(entry.ownModelBrands, brands, `${id} should declare ownModelBrands=${JSON.stringify(brands)}`);
  }
});

test('every official first-party profile resolves its own models through productModelBrands', () => {
  const hints = productModelBrands();
  const brandOf = (slug: string) => hints.find(({ match }) => slug.toLowerCase().includes(match))?.brand ?? null;
  // Static profiles check every declared model; dynamic-model profiles (kimi-code, qwen) check representative slugs.
  const dynamicSamples: Record<string, string[]> = {
    'kimi-code': ['kimi-k3', 'k3-thinking'],
    qwen: ['qwen3-coder', 'qwen3-coder-plus'],
  };
  for (const id of ['claude', 'codex', 'grok', 'kimi', 'kimi-code', 'qwen', 'zai']) {
    const entry = catalogBackend(id);
    assert.ok(entry && entry.ownModelBrands?.length, `${id} should declare ownModelBrands`);
    const slugs = entry.models.length > 0 ? entry.models.map((m) => m.slug) : dynamicSamples[id] ?? [];
    assert.ok(slugs.length > 0, `${id} should have models or sample slugs to verify`);
    for (const slug of slugs) {
      const resolved = brandOf(slug);
      assert.ok(
        resolved && entry.ownModelBrands.includes(resolved),
        `${id}/${slug} resolved to ${JSON.stringify(resolved)}, expected one of ${JSON.stringify(entry.ownModelBrands)}`,
      );
    }
  }
});

test('aggregators and harnesses omit ownModelBrands', () => {
  for (const id of ['copilot', 'ollama-cloud', 'llmtr', 'pi', 'opencode', 'hermes', 'antigravity']) {
    const entry = catalogBackend(id);
    assert.ok(entry, `${id} should be active in the catalogue`);
    assert.equal(entry.ownModelBrands, undefined, `${id} must not claim first-party model ownership`);
    assert.equal('ownModelBrands' in entry, false, `${id} must omit ownModelBrands from the serialized object`);
  }
});

test('named account instances inherit ownModelBrands from their base profile', () => {
  const claudeAccount = accounts.createBackendAccount({ backend: 'claude', name: 'Work', ownerUserId: null });
  const codexAccount = accounts.createBackendAccount({ backend: 'codex', name: 'Team', ownerUserId: null });
  try {
    const claudeInstance = catalogBackend(`claude@${claudeAccount.id}`);
    assert.ok(claudeInstance, 'claude account instance should be active');
    assert.deepEqual(claudeInstance.ownModelBrands, ['claude']);

    const codexInstance = catalogBackend(`codex@${codexAccount.id}`);
    assert.ok(codexInstance, 'codex account instance should be active');
    assert.deepEqual(codexInstance.ownModelBrands, ['openai']);
  } finally {
    accounts.deleteBackendAccount(claudeAccount.id);
    accounts.deleteBackendAccount(codexAccount.id);
  }
});

test('custom and redirected non-product profiles never expose ownModelBrands', () => {
  const disposePluginCustom = registerProfile('third-party', {
    id: 'redirected-proxy',
    dialect: 'ownership-stub',
    label: 'Redirected Proxy',
    brand: 'anthropic',
    ownModelBrands: ['claude'],
    custom: true,
    defaultModel: 'claude-sonnet',
    models: [{ slug: 'claude-sonnet', label: 'claude-sonnet' }],
  });
  const disposeFileCustom = registerFileProfile('local-file', {
    id: 'local-redirect',
    dialect: 'ownership-stub',
    label: 'Local Redirect',
    brand: 'openai',
    ownModelBrands: ['openai'],
    custom: true,
    defaultModel: 'gpt-5',
    models: [{ slug: 'gpt-5', label: 'gpt-5' }],
  });
  const disposeEmpty = registerProfile('third-party', {
    id: 'empty-brands',
    dialect: 'ownership-stub',
    label: 'Empty Brands',
    ownModelBrands: [],
    defaultModel: 'm1',
    models: [{ slug: 'm1', label: 'm1' }],
  });
  const disposeFirstPartyPlugin = registerProfile('third-party', {
    id: 'acme-first-party',
    dialect: 'ownership-stub',
    label: 'Acme CLI',
    ownModelBrands: ['acme'],
    defaultModel: 'acme-1',
    models: [{ slug: 'acme-1', label: 'acme-1' }],
  });
  try {
    const proxy = catalogBackend('redirected-proxy');
    assert.ok(proxy);
    assert.equal(proxy.ownModelBrands, undefined);
    assert.equal('ownModelBrands' in proxy, false);

    const local = catalogBackend('local-redirect');
    assert.ok(local);
    assert.equal(local.ownModelBrands, undefined);
    assert.equal('ownModelBrands' in local, false);

    const empty = catalogBackend('empty-brands');
    assert.ok(empty);
    assert.equal(empty.ownModelBrands, undefined);
    assert.equal('ownModelBrands' in empty, false);

    const acme = catalogBackend('acme-first-party');
    assert.ok(acme);
    assert.deepEqual(acme.ownModelBrands, ['acme']);
  } finally {
    disposePluginCustom();
    disposeFileCustom();
    disposeEmpty();
    disposeFirstPartyPlugin();
  }
});
