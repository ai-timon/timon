import { strict as assert } from 'node:assert';
import { test } from 'node:test';

import {
  buildSettingsLayout,
  formatSettingsParam,
  legacyGroupTarget,
  parseSettingsAccountView,
  parseSettingsParam,
  placeSetting,
  resolveSettingsTarget,
  SETTINGS_CATEGORY_IDS,
  SETTINGS_NAV_GROUPS,
  STATIC_TABS,
  type SettingsCategory,
  type SettingsLayoutInput,
  type SettingsRowLike,
} from './settings-layout';

const ROWS: SettingsRowLike[] = [
  { key: 'TIMON_MAX_LIVE_MISSIONS', group: 'Missions', advanced: false },
  { key: 'TIMON_MAX_STEPS_PER_TURN', group: 'Missions', advanced: false },
  { key: 'TIMON_WAKE_SWEEP_MS', group: 'Wake', advanced: false },
  { key: 'TIMON_FALLBACK_ENABLED', group: 'LLM fallback', advanced: false },
  { key: 'TIMON_BREAKER_ENABLED', group: 'LLM fallback', advanced: false },
  { key: 'TIMON_BRAIN_VAULT', group: 'Misc', advanced: false },
  { key: 'TIMON_LOG_SYSTEM_PROMPT', group: 'Misc', advanced: true },
  { key: 'TIMON_DIGEST_HOT_DAYS', group: 'Global digest', advanced: false },
  { key: 'TIMON_BROWSER_RECORDING_RETENTION_DAYS', group: 'Infra', advanced: false, owner: 'browser-recording' },
  { key: 'ACME_DB_PATH', group: 'Infra', advanced: false, owner: '@acme/studio' },
  { key: 'TIMON_RADIO_URL', group: 'Infra', advanced: false, owner: '@timon/radio' },
];

function rowOf(key: string): SettingsRowLike {
  return ROWS.find((row) => row.key === key)!;
}

function input(over: Partial<SettingsLayoutInput> = {}): SettingsLayoutInput {
  return {
    rows: ROWS,
    includeAdvanced: true,
    pluginStates: new Map(),
    pluginLabels: new Map([['@acme/studio', 'Acme studio']]),
    plugins: [],
    graftedGroups: new Set(),
    desktop: false,
    ...over,
  };
}

function tabIds(layout: ReturnType<typeof buildSettingsLayout>, category: string): string[] {
  return layout.find((c) => c.id === category)?.tabs.map((t) => t.id) ?? [];
}

test('the Obsidian vault lives under Memory, not Misc', () => {
  assert.deepEqual(placeSetting(rowOf('TIMON_BRAIN_VAULT')), { category: 'memory', tab: 'obsidian' });
  // Whether agents write in the vault sits next to the vault itself.
  assert.deepEqual(placeSetting({ key: 'TIMON_VAULT_AGENT_WRITE', group: 'Misc', advanced: false }), { category: 'memory', tab: 'obsidian' });
});

test('LLM fallback splits into the quota switch and the breaker', () => {
  assert.deepEqual(placeSetting(rowOf('TIMON_FALLBACK_ENABLED')), { category: 'models', tab: 'fallback' });
  assert.deepEqual(placeSetting(rowOf('TIMON_BREAKER_ENABLED')), { category: 'models', tab: 'breaker' });
});

test('the local-LLM settings have their own tab under AI models', () => {
  assert.deepEqual(placeSetting({ key: 'TIMON_LOCAL_LLM_PRESET', group: 'Local LLM', advanced: false }), { category: 'models', tab: 'local-llm' });
  const rows = [...ROWS, { key: 'TIMON_LOCAL_LLM_PRESET', group: 'Local LLM', advanced: false }];
  assert.ok(tabIds(buildSettingsLayout(input({ rows })), 'models').includes('local-llm'));
});

test('an owner with a functional home files there, any other owner under Plugins', () => {
  assert.deepEqual(placeSetting(rowOf('TIMON_BROWSER_RECORDING_RETENTION_DAYS')), { category: 'tools', tab: 'browser' });
  assert.deepEqual(placeSetting(rowOf('ACME_DB_PATH')), { category: 'plugins', tab: '@acme/studio' });
});

test('the built-in terminal switch sits in Tools › Terminal, where "terminal unavailable" points', () => {
  const row: SettingsRowLike = { key: 'TIMON_TERMINAL_WEB_ENABLED', group: 'Terminal', advanced: false, owner: 'terminal-web' };
  assert.deepEqual(placeSetting(row), { category: 'tools', tab: 'terminal' });
  assert.ok(!tabIds(buildSettingsLayout(input({ rows: [...ROWS, row] })), 'plugins').includes('terminal-web'));
});

test('the Misc and Infra strays with a home leave Diagnostics', () => {
  assert.deepEqual(placeSetting({ key: 'TIMON_CHROME_PATH', group: 'Misc', advanced: true }), { category: 'tools', tab: 'browser' });
  assert.deepEqual(placeSetting({ key: 'DISPATCHER_INTERVAL_MS', group: 'Infra', advanced: true }), { category: 'missions', tab: 'capacity' });
  assert.deepEqual(placeSetting({ key: 'TIMON_MCP_STDIO_BRIDGE', group: 'Misc', advanced: true }), { category: 'missions', tab: 'permissions' });
  assert.deepEqual(placeSetting({ key: 'TIMON_LOG_MAX_MB', group: 'Infra', advanced: false }), { category: 'system', tab: 'diagnostics' });
});

test('an unknown group falls back to System › Diagnostics instead of vanishing', () => {
  assert.deepEqual(
    placeSetting({ key: 'X', group: 'Tomorrow', advanced: false }),
    { category: 'system', tab: 'diagnostics' },
  );
});

test('Wake and Missions share one tab; the digest joins memory injection', () => {
  const layout = buildSettingsLayout(input());
  const missions = layout.find((c) => c.id === 'missions')!;
  const execution = missions.tabs.find((t) => t.id === 'execution');
  assert.ok(execution && execution.kind === 'rows');
  assert.deepEqual(execution.keys, ['TIMON_MAX_STEPS_PER_TURN', 'TIMON_WAKE_SWEEP_MS']);
  assert.deepEqual(tabIds(layout, 'memory'), ['injection', 'obsidian']);
});

test('Memory opens on Injection, where its master switch is; the vault comes last', () => {
  const layout = buildSettingsLayout(input());
  assert.equal(resolveSettingsTarget({ category: 'memory', tab: null }, layout)?.tab.id, 'injection');
  assert.equal(tabIds(layout, 'memory').at(-1), 'obsidian');
});

test('advanced rows are always listed, except under a preset that hides the zone', () => {
  assert.deepEqual(tabIds(buildSettingsLayout(input()), 'system'), ['diagnostics']);
  assert.deepEqual(tabIds(buildSettingsLayout(input({ includeAdvanced: false })), 'system'), []);
});

test('the settings of a disabled owner plugin are hidden', () => {
  const layout = buildSettingsLayout(input({
    pluginStates: new Map([['@acme/studio', 'disabled'], ['@timon/radio', 'active']]),
  }));
  assert.deepEqual(tabIds(layout, 'plugins'), ['@timon/radio']);
});

test('owner tabs under Plugins carry the plugin label', () => {
  const plugins = buildSettingsLayout(input()).find((c) => c.id === 'plugins')!;
  const studio = plugins.tabs.find((t) => t.id === '@acme/studio');
  assert.ok(studio && studio.kind === 'rows');
  assert.equal(studio.ownerLabel, 'Acme studio');
});

test('a mapped plugin pane lands in its category, a third-party one under Plugins', () => {
  const layout = buildSettingsLayout(input({
    rows: [],
    plugins: [
      { id: '@timon/backends', origin: 'occupant', label: 'Backends' },
      { id: 'quota-monitor', origin: 'manifest', label: 'Quotas' },
      { id: '@acme/job', origin: 'manifest', label: 'Job' },
    ],
  }));
  // The fallback tab is a native pane now (it hosts its own model picker),
  // so it is always present, not dropped when no fallback rows exist.
  assert.deepEqual(tabIds(layout, 'models'), ['backends', 'fallback', 'quotas']);
  assert.deepEqual(tabIds(layout, 'plugins'), ['@acme/job']);
});

test('the subscription accounts are on the provider pages for everyone: no tab of their own', () => {
  for (const superadmin of [true, false]) {
    const layout = buildSettingsLayout(input({
      rows: [],
      plugins: [{ id: '@timon/backends', origin: 'occupant', label: 'Backends' }],
      superadmin,
    }));
    assert.deepEqual(tabIds(layout, 'models'), ['backends', 'fallback']);
  }
  // An old link to the former tab lands on the providers.
  assert.deepEqual(legacyGroupTarget('accounts'), { category: 'models', tab: 'backends' });
});

test('the Providers tab follows the level: shown at full and own accounts, gone when hidden, never under Plugins', () => {
  const plugins = [{ id: '@timon/backends', origin: 'occupant' as const, label: 'Backends' }, { id: '@acme/job', origin: 'manifest' as const, label: 'Job' }];
  for (const providers of ['full', 'accounts'] as const) {
    assert.ok(tabIds(buildSettingsLayout(input({ rows: [], plugins, providers })), 'models').includes('backends'), providers);
  }
  const hidden = buildSettingsLayout(input({ rows: [], plugins, providers: 'none' }));
  assert.deepEqual(tabIds(hidden, 'models'), ['fallback']);
  assert.deepEqual(tabIds(hidden, 'plugins'), ['@acme/job']);
});

test('Plugins disappears when nothing lives there', () => {
  const layout = buildSettingsLayout(input({ rows: ROWS.slice(0, 6) }));
  assert.equal(layout.some((c) => c.id === 'plugins'), false);
});

test('a graft alone keeps a native tab visible', () => {
  const layout = buildSettingsLayout(input({ rows: [], graftedGroups: new Set(['Resources']) }));
  assert.deepEqual(tabIds(layout, 'missions'), ['capacity']);
});

test('a dictation page stays on Dictation and scoped plugin tabs keep their slash', () => {
  for (const raw of ['voice/dictation/acme-cloud', 'interface/voice/acme-cloud']) {
    const target = parseSettingsParam(raw);
    assert.deepEqual(target, { category: 'voice', tab: 'dictation', dictationEngine: 'acme-cloud' }, raw);
    assert.equal(formatSettingsParam(target!), 'voice/dictation/acme-cloud');
    assert.equal(resolveSettingsTarget(target!, buildSettingsLayout(input()))?.tab.id, 'dictation');
  }
  assert.deepEqual(parseSettingsParam('voice/dictation/a/b'), { category: 'voice', tab: 'dictation' });
  assert.deepEqual(parseSettingsParam('plugins/@scope/name'), { category: 'plugins', tab: '@scope/name' });
});

test('the Calls page paints the grafts of settings.voice', () => {
  const layout = buildSettingsLayout(input({ graftedGroups: new Set(['Voice']) }));
  const calls = layout.find((c) => c.id === 'voice')?.tabs.find((tab) => tab.id === 'calls');
  assert.ok(calls && calls.kind === 'rows' && calls.view === 'calls');
  assert.deepEqual(calls.grafts, ['Voice']);
});

test('backup retention and the agent trash share Security & data › Backups & trash, not Plugins', () => {
  const rows: SettingsRowLike[] = [
    { key: 'TIMON_BACKUP_KEEP', group: 'Backup', advanced: false, owner: 'routines' },
    { key: 'TIMON_BACKUP_MAX_AGE_DAYS', group: 'Backup', advanced: false, owner: 'routines' },
    { key: 'TIMON_AGENT_TRASH_ENABLED', group: 'Agent trash', advanced: false, owner: '@timon/agents' },
    { key: 'TIMON_AGENT_TRASH_RETENTION_DAYS', group: 'Agent trash', advanced: false, owner: '@timon/agents' },
  ];
  for (const row of rows) assert.deepEqual(placeSetting(row), { category: 'security', tab: 'backup' }, row.key);
  const layout = buildSettingsLayout(input({ rows, graftedGroups: new Set(['Agent trash']) }));
  const tab = layout.find((c) => c.id === 'security')?.tabs.find((t) => t.id === 'backup');
  assert.ok(tab && tab.kind === 'rows');
  assert.deepEqual(tab.keys, rows.map((r) => r.key));
  assert.deepEqual(tab.grafts, ['Backup', 'Agent trash']);
  assert.equal(layout.some((c) => c.id === 'plugins'), false);
  // Routines off: the backup rows go with it, the trash stays.
  const off = buildSettingsLayout(input({ rows, pluginStates: new Map([['routines', 'disabled']]) }));
  const offTab = off.find((c) => c.id === 'security')?.tabs.find((t) => t.id === 'backup');
  assert.ok(offTab && offTab.kind === 'rows');
  assert.deepEqual(offTab.keys, ['TIMON_AGENT_TRASH_ENABLED', 'TIMON_AGENT_TRASH_RETENTION_DAYS']);
});

test('the retention settings live in Security & data › Privacy, above the telemetry pane, not in Diagnostics', () => {
  const rows: SettingsRowLike[] = [
    { key: 'TIMON_EVENTS_RETENTION_DAYS', group: 'Infra', advanced: false },
    { key: 'TIMON_LEARNINGS_RETENTION_DAYS', group: 'Infra', advanced: false },
    { key: 'TIMON_LOG_RETENTION_DAYS', group: 'Infra', advanced: false },
  ];
  const telemetry = { id: 'telemetry', origin: 'occupant' as const, label: 'Privacy' };
  const layout = buildSettingsLayout(input({ rows, plugins: [telemetry] }));
  const privacy = layout.find((c) => c.id === 'security')?.tabs.find((t) => t.id === 'privacy');
  assert.ok(privacy && privacy.kind === 'native' && privacy.pane === 'privacy');
  assert.deepEqual(privacy.keys, ['TIMON_EVENTS_RETENTION_DAYS', 'TIMON_LEARNINGS_RETENTION_DAYS']);
  assert.deepEqual(privacy.hosted, { pluginId: 'telemetry', origin: 'occupant' });
  const diagnostics = layout.find((c) => c.id === 'system')?.tabs.find((t) => t.id === 'diagnostics');
  assert.ok(diagnostics && diagnostics.kind === 'rows');
  assert.deepEqual(diagnostics.keys, ['TIMON_LOG_RETENTION_DAYS']);
  assert.equal(layout.some((c) => c.id === 'plugins'), false, 'the hosted pane does not show again under Plugins');
  assert.deepEqual(legacyGroupTarget('telemetry'), { category: 'security', tab: 'privacy' });

  // Telemetry off: the retention rows keep the tab alive; with neither, it goes.
  const alone = buildSettingsLayout(input({ rows }));
  const kept = alone.find((c) => c.id === 'security')?.tabs.find((t) => t.id === 'privacy');
  assert.ok(kept && kept.kind === 'native' && kept.hosted === undefined);
  assert.equal(tabIds(buildSettingsLayout(input({ rows: [] })), 'security').includes('privacy'), false);
});

test('telemetry turned off: Privacy keeps a stand-in for it, even without retention rows', () => {
  const rows: SettingsRowLike[] = [{ key: 'TIMON_EVENTS_RETENTION_DAYS', group: 'Infra', advanced: false }];
  const privacyOf = (over: Partial<SettingsLayoutInput>) => buildSettingsLayout(input(over))
    .find((c) => c.id === 'security')?.tabs.find((t) => t.id === 'privacy');

  for (const state of ['disabled', 'skipped', 'failed']) {
    const off = privacyOf({ rows, pluginStates: new Map([['telemetry', state]]) });
    assert.ok(off && off.kind === 'native', state);
    assert.equal(off.hosted, undefined, state);
    assert.deepEqual(off.hostedOff, { pluginId: 'telemetry', state }, state);
  }

  // The stand-in alone keeps the tab: the user must find where telemetry went.
  const alone = privacyOf({ rows: [], pluginStates: new Map([['telemetry', 'disabled']]) });
  assert.ok(alone && alone.kind === 'native');
  assert.deepEqual(alone.hostedOff, { pluginId: 'telemetry', state: 'disabled' });

  // Running (its half mounted), or not in the catalogue yet: no stand-in.
  const telemetry = { id: 'telemetry', origin: 'occupant' as const, label: 'Privacy' };
  const on = privacyOf({ rows, plugins: [telemetry], pluginStates: new Map([['telemetry', 'active']]) });
  assert.ok(on && on.kind === 'native' && on.hostedOff === undefined);
  const unknown = privacyOf({ rows });
  assert.ok(unknown && unknown.kind === 'native' && unknown.hostedOff === undefined);
});

test('desktop tab only in the desktop client', () => {
  assert.equal(tabIds(buildSettingsLayout(input({ desktop: true })), 'system').includes('desktop'), true);
  assert.equal(tabIds(buildSettingsLayout(input()), 'system').includes('desktop'), false);
});

test('developer mode tab only for the superadmin, first under Plugins', () => {
  const plugins = [{ id: '@acme/job', origin: 'occupant' as const, label: 'Job' }];
  assert.deepEqual(tabIds(buildSettingsLayout(input({ superadmin: true, rows: [], plugins })), 'plugins'), ['developer', '@acme/job']);
  assert.deepEqual(tabIds(buildSettingsLayout(input({ rows: [], plugins })), 'plugins'), ['@acme/job']);
  // A superadmin with no plugin settings still reaches the switch.
  const bare = buildSettingsLayout(input({ superadmin: true, rows: [], plugins: [] }));
  assert.deepEqual(tabIds(bare, 'plugins'), ['developer']);
  assert.equal(buildSettingsLayout(input({ rows: [], plugins: [] })).some((c) => c.id === 'plugins'), false);
});

test('the installation tab only for the superadmin', () => {
  assert.deepEqual(tabIds(buildSettingsLayout(input({ superadmin: true })), 'system'), ['installation', 'diagnostics']);
  assert.equal(tabIds(buildSettingsLayout(input()), 'system').includes('installation'), false);
  assert.equal(tabIds(buildSettingsLayout(input({ superadmin: false })), 'system').includes('installation'), false);
});

test('Security holds the mission fence and computer use for the superadmin, the vault for who may open it', () => {
  assert.deepEqual(tabIds(buildSettingsLayout(input({ superadmin: true, secrets: true })), 'security'), ['isolation', 'computer-use', 'vault']);
  assert.deepEqual(tabIds(buildSettingsLayout(input({ secrets: true })), 'security'), ['vault']);
  assert.deepEqual(tabIds(buildSettingsLayout(input({ superadmin: true })), 'security'), ['isolation', 'computer-use']);
  // Nothing to show: no Security category at all.
  assert.equal(buildSettingsLayout(input()).some((c) => c.id === 'security'), false);
  assert.equal(tabIds(buildSettingsLayout(input({ superadmin: true })), 'system').includes('security'), false);
});

test('the former addresses land where their tab is now', () => {
  const moved: Record<string, [string, string]> = {
    'system/security': ['security', 'isolation'], 'system/privacy': ['security', 'privacy'], 'system/backup': ['security', 'backup'],
    secrets: ['security', 'vault'], 'secrets/vault': ['security', 'vault'], 'secrets/connections': ['integrations', 'connections'],
    'network/browser': ['tools', 'browser'], 'interface/terminal': ['tools', 'terminal'],
    'plugins/machines': ['network', 'machines'], 'plugins/@timon/machines': ['network', 'machines'],
  };
  for (const [raw, [category, tab]] of Object.entries(moved)) assert.deepEqual(parseSettingsParam(raw), { category, tab }, raw);
});

test('the plugins acting for an account are on its page, at their former addresses too', () => {
  assert.equal(parseSettingsAccountView('plugin-links'), 'profile');
  assert.equal(parseSettingsAccountView('security/account-links'), 'profile');
  assert.equal(parseSettingsAccountView('security'), null);
  assert.equal(parseSettingsAccountView('profile'), 'profile');
});

test('the deep-link param keeps a scoped plugin id whole', () => {
  const target = parseSettingsParam('plugins/@acme/job');
  assert.deepEqual(target, { category: 'plugins', tab: '@acme/job' });
  assert.equal(formatSettingsParam(target!), 'plugins/@acme/job');
  assert.deepEqual(parseSettingsParam('memory'), { category: 'memory', tab: null });
  assert.equal(parseSettingsParam(null), null);
});

test('an unknown target falls back to the first visible category and tab', () => {
  const layout = buildSettingsLayout(input({ rows: [] }));
  const resolved = resolveSettingsTarget({ category: 'plugins', tab: 'nope' }, layout);
  assert.equal(resolved?.category.id, layout[0]!.id);
  assert.equal(resolved?.tab.id, layout[0]!.tabs[0]!.id);
});

test('legacy ?group= slugs map to their new home', () => {
  assert.deepEqual(legacyGroupTarget('misc'), { category: 'memory', tab: 'obsidian' });
  assert.deepEqual(legacyGroupTarget('@timon/ui-theme'), { category: 'interface', tab: 'appearance' });
  assert.deepEqual(legacyGroupTarget('@acme/job'), { category: 'plugins', tab: '@acme/job' });
});

test('the GPT-Live switch lives with the calls, not in a tab of its own under Plugins', () => {
  const row: SettingsRowLike = { key: 'TIMON_GPT_LIVE_ENABLED', group: 'Voice', advanced: false, owner: 'gpt-live' };
  assert.deepEqual(placeSetting(row), { category: 'voice', tab: 'calls' });
  const layout = buildSettingsLayout(input({ rows: [...ROWS, row] }));
  assert.ok(!tabIds(layout, 'plugins').includes('gpt-live'));
  const calls = layout.find((c) => c.id === 'voice')?.tabs.find((t) => t.id === 'calls');
  assert.ok(calls?.kind === 'rows');
  assert.deepEqual(calls.keys, ['TIMON_GPT_LIVE_ENABLED']);
});

test('the instructions are the first page of Agents', () => {
  const layout = buildSettingsLayout(input());
  assert.equal(resolveSettingsTarget({ category: 'agents', tab: null }, layout)?.tab.id, 'instructions');
});

test('Notifications and Calls are there without a row of the daemon, and keep those they have', () => {
  const bare = buildSettingsLayout(input({ rows: [] }));
  assert.deepEqual(tabIds(bare, 'notifications'), ['alerts']);
  assert.deepEqual(tabIds(bare, 'voice'), ['dictation', 'calls']);
  const placed: Record<string, [string, string | null]> = {
    TIMON_NOTICES_CHECK: ['@timon/updates', 'notifications/alerts'],
    TIMON_VAPID_SUBJECT: ['web-push', 'notifications/alerts'],
    TIMON_VAPID_PUBLIC_KEY: ['web-push', 'notifications/alerts'],
    TIMON_TTS_URL: ['tts', 'voice/calls'],
  };
  for (const [key, [owner, page]] of Object.entries(placed)) {
    const place = placeSetting({ key, group: 'Infra', advanced: true, owner });
    assert.equal(`${place.category}/${place.tab}`, page, key);
  }
});

test('Missions › Capacity gathers what bounds the missions, whatever its group', () => {
  for (const [key, group] of [
    ['TIMON_MAX_LIVE_MISSIONS', 'Missions'], ['TIMON_MAX_PARALLEL', 'Missions'], ['TIMON_LOAD_THRESHOLD', 'Missions'],
    ['TIMON_RESOURCE_GUARD_ENABLED', 'Resources'], ['TIMON_DAY_START_HOUR', 'Resources'], ['TIMON_DISK_MIN_FREE_MB', 'Resources'],
    ['DISPATCHER_INTERVAL_MS', 'Infra'],
  ] as const) {
    assert.deepEqual(placeSetting({ key, group, advanced: false }), { category: 'missions', tab: 'capacity' }, key);
  }
  // The daemon files it with the resources; it is the size of a log.
  assert.deepEqual(placeSetting({ key: 'TIMON_AGENT_LOG_MAX_MB', group: 'Resources', advanced: false }), { category: 'system', tab: 'diagnostics' });
});

test('the three jobs of the night share a page, whoever owns their rows', () => {
  const rows: SettingsRowLike[] = [
    { key: 'TIMON_MEMORY_SYNTH_ENABLED', group: 'Memory — synthesis', advanced: false },
    { key: 'TIMON_SCORE_ENABLED', group: 'Scoring', advanced: false },
    { key: 'TIMON_DREAM_ENABLED', group: 'Dreaming', advanced: false, owner: 'dreams' },
  ];
  const night = buildSettingsLayout(input({ rows })).find((c) => c.id === 'memory')?.tabs.find((t) => t.id === 'night');
  assert.ok(night?.kind === 'rows');
  assert.deepEqual(night.keys, rows.map((row) => row.key));
  assert.deepEqual([...night.grafts].sort(), ['Dreaming', 'Memory — synthesis', 'Scoring']);
});

test('every address of the former window still opens the page that took it', () => {
  const moved: Record<string, string> = {
    'interface/language': 'interface/general',
    'interface/notifications': 'notifications',
    'interface/voice': 'voice/dictation',
    instructions: 'agents/instructions',
    'instructions/global': 'agents/instructions',
    'instructions/preamble': 'agents/instructions',
    resources: 'missions/capacity',
    'resources/confinement': 'missions/capacity',
    'resources/schedule': 'missions/capacity',
    'memory/synthesis': 'memory/night',
    'memory/scoring': 'memory/night',
    'memory/dreaming': 'memory/night',
  };
  for (const [from, to] of Object.entries(moved)) assert.equal(formatSettingsParam(parseSettingsParam(from)!), to, from);
});

test('the Updates pane sits first under System, for every account', () => {
  const plugins = [{ id: '@timon/updates', origin: 'occupant' as const, label: 'Timon updates' }];
  const row: SettingsRowLike = { key: 'TIMON_UPDATES_CHECK', group: 'Misc', advanced: false, owner: '@timon/updates' };
  const notices: SettingsRowLike = { key: 'TIMON_NOTICES_CHECK', group: 'Misc', advanced: false, owner: '@timon/updates' };
  assert.deepEqual(placeSetting(row), { category: 'system', tab: 'updates' });
  assert.deepEqual(placeSetting(notices), { category: 'notifications', tab: 'alerts' });
  const channel: SettingsRowLike = { key: 'TIMON_UPDATE_CHANNEL', group: 'Misc', advanced: false, owner: '@timon/updates' };
  assert.deepEqual(placeSetting(channel), { category: 'system', tab: 'updates' });
  const admin = buildSettingsLayout(input({ superadmin: true, rows: [row, notices], plugins }));
  assert.deepEqual(tabIds(admin, 'system'), ['updates', 'installation']);
  const member = buildSettingsLayout(input({ rows: [row, notices], plugins }));
  assert.deepEqual(tabIds(member, 'system'), ['updates']);
  // The switch is in the pane's menu: no tab of their own under Plugins.
  assert.equal(member.some((c) => c.id === 'plugins'), false);
  // The module off: its pane goes, and its rows with it.
  const off = buildSettingsLayout(input({ rows: [row, notices], plugins: [], pluginStates: new Map([['@timon/updates', 'disabled']]) }));
  assert.equal(off.some((c) => c.id === 'system'), false);
});

test('every category with tabs sits in exactly one nav group', () => {
  const grouped = SETTINGS_NAV_GROUPS.flatMap((group) => group.categories);
  assert.equal(new Set(grouped).size, grouped.length);
  assert.deepEqual(new Set(grouped), new Set(Object.keys(STATIC_TABS)));
});

test('the categories read personal, agents, connections, this computer', () => {
  const order = [
    'interface', 'notifications', 'voice',
    'agents', 'models', 'memory', 'missions',
    'network', 'integrations', 'tools', 'plugins',
    'security', 'system',
  ];
  assert.deepEqual([...SETTINGS_CATEGORY_IDS], order);
  const layout = buildSettingsLayout(input({
    superadmin: true, secrets: true, plugins: [{ id: 'acme', origin: 'occupant', label: 'Acme' }],
  })).map((category) => category.id);
  assert.deepEqual(layout, order.filter((id) => (layout as string[]).includes(id)), 'and the layout keeps that order');
  assert.ok(layout.indexOf('plugins') < layout.indexOf('system'));
});

test('a link to the tab of a module that became a package still opens it', () => {
  const tab = (id: string): SettingsCategory['tabs'][number] => ({ id, kind: 'plugin', pluginId: id, origin: 'manifest', label: id });
  const layout: SettingsCategory[] = [{ id: 'plugins', tabs: [tab('acme'), tab('@timon/marketplace'), tab('machines')] }];
  const opened = (id: string) => resolveSettingsTarget({ category: 'plugins', tab: id }, layout)?.tab.id;
  assert.equal(opened('@timon/machines'), 'machines');
  assert.equal(opened('machines'), 'machines');
  assert.equal(opened('@timon/marketplace'), '@timon/marketplace');
  assert.equal(opened('@timon/absent'), 'acme');
});

test('the mobile app opens by its address, by the name an agent can propose and by its former pane', () => {
  for (const raw of ['network/mobile-app', 'mobile-app', 'plugins/timon-remote-phone']) {
    assert.deepEqual(parseSettingsParam(raw), { category: 'network', tab: 'mobile-app' }, raw);
  }
});
