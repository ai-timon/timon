/**
 * Layout of Settings: categories, each split into tabs, the parts of one page
 * the reader scrolls through. The daemon groups (`Memory — injection`, `Infra`…) are storage
 * buckets, too fine and too mixed to be shown as-is; this table files each
 * row, graft slot and plugin pane into a (category, tab) pair.
 *
 * Placement of a native row, first match wins:
 *   1. its key (`KEY_PLACEMENT`) — e.g. the Obsidian vault out of `Misc`;
 *   2. its owner plugin when that plugin has a home (`OWNER_PLACEMENT`);
 *   3. any other owner → its own tab under Plugins;
 *   4. its group (`GROUP_PLACEMENT`);
 *   5. System › Diagnostics, so a group added tomorrow never vanishes.
 *
 * Group names and graft slots are untouched: `settings.<group>` stays the
 * contract plugins graft into.
 */
import type { SettingsPluginOrigin } from './settings-plugin-categories';
import type { ProviderAccess } from './provider-access';
import { ENGINE_ID_RE } from './audio/declaration';

export type SettingsCategoryId =
  | 'interface'
  | 'notifications'
  | 'voice'
  | 'agents'
  | 'models'
  | 'missions'
  | 'memory'
  | 'network'
  | 'integrations'
  | 'tools'
  | 'system'
  | 'security'
  | 'plugins';

export type SettingsNavGroupId = 'personal' | 'agents' | 'connections' | 'machine';

/**
 * The nav, in reading order: the person's own screen, what shapes the agents,
 * what Timon is connected to, what runs the machine. Grouping is display only:
 * a URL names the category, never its group.
 */
export const SETTINGS_NAV_GROUPS: readonly { id: SettingsNavGroupId; categories: readonly SettingsCategoryId[] }[] = [
  { id: 'personal', categories: ['interface', 'notifications', 'voice'] },
  { id: 'agents', categories: ['agents', 'models', 'memory', 'missions'] },
  { id: 'connections', categories: ['network', 'integrations', 'tools', 'plugins'] },
  { id: 'machine', categories: ['security', 'system'] },
];

export const SETTINGS_CATEGORY_IDS: readonly SettingsCategoryId[] = SETTINGS_NAV_GROUPS.flatMap((group) => group.categories);

/** Device-local panes: no row in the settings table. */
export type NativePaneId = 'general' | 'dictation' | 'webui' | 'desktop' | 'installation' | 'instructions' | 'fallback' | 'secrets' | 'connections' | 'devices' | 'developer' | 'isolation' | 'computerTimonAccess' | 'privacy';

/**
 * Pages that lay their rows out themselves (sections, pairs, sub-pages). They
 * stay `rows` tabs: the search still leads to each row, not to the page alone.
 */
export type RowsViewId = 'notifications' | 'calls' | 'capacity' | 'night';

type Placement = { category: SettingsCategoryId; tab: string };

/** The module whose tab is Settings › AI models › Providers. */
const PROVIDERS_PLUGIN = '@timon/backends';

/** The Mobile app package. Its id is the one installed phones call (`/api/plugins/<id>/…`), older than its name. */
const MOBILE_APP_PLUGIN = 'timon-remote-phone';

/** The package that lists this computer's other machines. */
const MACHINES_PLUGIN = 'machines';

type StaticTab =
  /** `always`: the page has more to show than the rows of the daemon. */
  | { id: string; kind: 'rows'; view?: RowsViewId; always?: boolean }
  /** `hosts`: a plugin whose pane the native one paints below its own rows. */
  | { id: string; kind: 'native'; pane: NativePaneId; hosts?: string }
  | { id: string; kind: 'plugin'; pluginId: string };

/** Static tabs, in display order. Plugin-owned tabs are appended at runtime. */
export const STATIC_TABS: Readonly<Record<SettingsCategoryId, readonly StaticTab[]>> = {
  interface: [
    { id: 'general', kind: 'native', pane: 'general' },
    { id: 'appearance', kind: 'plugin', pluginId: '@timon/ui-theme' },
  ],
  notifications: [
    { id: 'alerts', kind: 'rows', view: 'notifications', always: true },
  ],
  voice: [
    { id: 'dictation', kind: 'native', pane: 'dictation' },
    { id: 'calls', kind: 'rows', view: 'calls', always: true },
  ],
  agents: [
    { id: 'instructions', kind: 'native', pane: 'instructions' },
  ],
  models: [
    // Providers: every account's subscription accounts live on each provider's page,
    // at the viewer's level of the screen (`lib/provider-access.ts`).
    { id: 'backends', kind: 'plugin', pluginId: PROVIDERS_PLUGIN },
    { id: 'fallback', kind: 'native', pane: 'fallback' },
    { id: 'breaker', kind: 'rows' },
    // What an agent in local-LLM mode keeps in its prompt and tools, by memory profile.
    { id: 'local-llm', kind: 'rows' },
    { id: 'quotas', kind: 'plugin', pluginId: 'quota-monitor' },
  ],
  missions: [
    { id: 'execution', kind: 'rows' },
    { id: 'capacity', kind: 'rows', view: 'capacity' },
    { id: 'permissions', kind: 'rows' },
    { id: 'cleanup', kind: 'rows' },
  ],
  // In the order memory lives: what reaches a prompt (and the switch for all
  // of it), what is captured, how it is kept, what works on it at night;
  // the notes vault, a place more than a behaviour, comes last.
  memory: [
    { id: 'injection', kind: 'rows' },
    { id: 'capture', kind: 'rows' },
    { id: 'promotion', kind: 'rows' },
    { id: 'night', kind: 'rows', view: 'night' },
    { id: 'obsidian', kind: 'rows' },
  ],
  // What reaches this computer, and what it reaches: devices, phones, other
  // machines, then the addresses it answers at.
  network: [
    // Devices paired with the signed-in account (multi-machine P2b): core, so
    // it exists on every daemon, with or without the Machines plugin.
    { id: 'devices', kind: 'native', pane: 'devices' },
    // The phone: its switch, its connection and its phones, next to the devices it adds to.
    { id: 'mobile-app', kind: 'plugin', pluginId: MOBILE_APP_PLUGIN },
    { id: 'machines', kind: 'plugin', pluginId: MACHINES_PLUGIN },
    { id: 'webui', kind: 'native', pane: 'webui' },
    { id: 'urls', kind: 'rows' },
  ],
  integrations: [
    // Per-account plugin connections: every signed-in user has some to manage.
    { id: 'connections', kind: 'native', pane: 'connections' },
  ],
  // What the agents work with on this computer.
  tools: [
    { id: 'browser', kind: 'rows' },
    { id: 'terminal', kind: 'rows' },
  ],
  system: [
    // The version and its update: every signed-in account sees it, only
    // `settings:write` checks or switches the check (the pane of `@timon/updates`).
    { id: 'updates', kind: 'plugin', pluginId: '@timon/updates' },
    // How Timon runs on the machine (TODO #333): superadmin only.
    { id: 'installation', kind: 'native', pane: 'installation' },
    { id: 'desktop', kind: 'native', pane: 'desktop' },
    { id: 'diagnostics', kind: 'rows' },
  ],
  // Who may reach what, then what Timon keeps and for how long. A viewer who
  // sees none of it has no such category at all.
  security: [
    // The mission fence (GHSA-f58g): superadmin only, like the machine it guards.
    { id: 'isolation', kind: 'native', pane: 'isolation' },
    // Agents in Timon's own windows: superadmin only, it can let one approve its own requests.
    { id: 'computer-use', kind: 'native', pane: 'computerTimonAccess' },
    { id: 'vault', kind: 'native', pane: 'secrets' },
    // What Timon keeps on the computer and for how long, then the anonymous
    // usage statistics of the telemetry module, painted below.
    { id: 'privacy', kind: 'native', pane: 'privacy', hosts: 'telemetry' },
    // The safety net (TODO #476): nightly backup retention, and the agent
    // trash whose list the agents plugin grafts below the rows.
    { id: 'backup', kind: 'rows' },
  ],
  plugins: [
    // Developer mode, the door unsigned plugins go through: superadmin only,
    // like the installation itself.
    { id: 'developer', kind: 'native', pane: 'developer' },
  ],
};

const GROUP_PLACEMENT: Readonly<Record<string, Placement>> = {
  Missions: { category: 'missions', tab: 'execution' },
  Wake: { category: 'missions', tab: 'execution' },
  Permissions: { category: 'missions', tab: 'permissions' },
  Reaper: { category: 'missions', tab: 'cleanup' },
  Worktrees: { category: 'missions', tab: 'cleanup' },
  'LLM fallback': { category: 'models', tab: 'fallback' },
  'Local LLM': { category: 'models', tab: 'local-llm' },
  Resources: { category: 'missions', tab: 'capacity' },
  'Memory — injection': { category: 'memory', tab: 'injection' },
  'Global digest': { category: 'memory', tab: 'injection' },
  'Memory — capture': { category: 'memory', tab: 'capture' },
  'Memory — synthesis': { category: 'memory', tab: 'night' },
  'Memory — promotion': { category: 'memory', tab: 'promotion' },
  Dreaming: { category: 'memory', tab: 'night' },
  Scoring: { category: 'memory', tab: 'night' },
  Terminal: { category: 'tools', tab: 'terminal' },
  Misc: { category: 'system', tab: 'diagnostics' },
  Infra: { category: 'system', tab: 'diagnostics' },
  Backup: { category: 'security', tab: 'backup' },
  'Agent trash': { category: 'security', tab: 'backup' },
};

const KEY_PLACEMENT: Readonly<Record<string, Placement>> = {
  TIMON_BRAIN_VAULT: { category: 'memory', tab: 'obsidian' },
  TIMON_BRAIN_VAULTS: { category: 'memory', tab: 'obsidian' },
  TIMON_VAULT_AGENT_WRITE: { category: 'memory', tab: 'obsidian' },
  TIMON_VAULT_MCP_SERVER: { category: 'memory', tab: 'obsidian' },
  TIMON_PREAPPROVED_MCP_TOOLS: { category: 'missions', tab: 'permissions' },
  // Painted by the Claude provider's page and by the bottom of the Connectors page.
  TIMON_ACCOUNT_CONNECTORS: { category: 'models', tab: 'backends' },
  // What an agent's MCP servers receive, next to what they may call without asking.
  TIMON_MCP_STDIO_BRIDGE: { category: 'missions', tab: 'permissions' },
  // `Misc` and `Infra` strays that have a home: Diagnostics keeps logs and retention.
  TIMON_CHROME_PATH: { category: 'tools', tab: 'browser' },
  // How much runs at once, whatever group the daemon keeps it in.
  TIMON_MAX_LIVE_MISSIONS: { category: 'missions', tab: 'capacity' },
  TIMON_HARD_MAX_LIVE_MISSIONS: { category: 'missions', tab: 'capacity' },
  TIMON_MAX_PARALLEL: { category: 'missions', tab: 'capacity' },
  TIMON_LOAD_THRESHOLD: { category: 'missions', tab: 'capacity' },
  TIMON_DISK_MIN_FREE_MB: { category: 'missions', tab: 'capacity' },
  TIMON_PRIORITY_WAIT_ALERT_MS: { category: 'missions', tab: 'capacity' },
  DISPATCHER_INTERVAL_MS: { category: 'missions', tab: 'capacity' },
  // Filed with the resources by the daemon, read as a log.
  TIMON_AGENT_LOG_MAX_MB: { category: 'system', tab: 'diagnostics' },
  TIMON_ORCH_URL: { category: 'network', tab: 'urls' },
  // Turned on from its card in the MCP connectors, which says what it opens.
  TIMON_REMOTE_MCP: { category: 'network', tab: 'urls' },
  TIMON_PUBLIC_API_URL: { category: 'network', tab: 'urls' },
  TIMON_PUBLIC_APP_URL: { category: 'network', tab: 'urls' },
  TIMON_ALLOW_HTTP: { category: 'network', tab: 'urls' },
  // Painted with the voice calls.
  TIMON_GPT_LIVE_ENABLED: { category: 'voice', tab: 'calls' },
  TIMON_GPT_LIVE_PACE: { category: 'voice', tab: 'calls' },
  TIMON_TTS_URL: { category: 'voice', tab: 'calls' },
  // Owned by routines / agents (hidden with them) but filed with the safety
  // net rather than under Plugins, where an owner would send them.
  TIMON_BACKUP_KEEP: { category: 'security', tab: 'backup' },
  TIMON_BACKUP_MAX_AGE_DAYS: { category: 'security', tab: 'backup' },
  TIMON_AGENT_TRASH_ENABLED: { category: 'security', tab: 'backup' },
  TIMON_AGENT_TRASH_RETENTION_DAYS: { category: 'security', tab: 'backup' },
  // Painted as rows of the Privacy pane, with their own copy.
  TIMON_EVENTS_RETENTION_DAYS: { category: 'security', tab: 'privacy' },
  TIMON_LEARNINGS_RETENTION_DAYS: { category: 'security', tab: 'privacy' },
  // A reader looks for the announcements with the notifications; the menu of the Updates pane keeps its own switch.
  TIMON_NOTICES_CHECK: { category: 'notifications', tab: 'alerts' },
  // Switched from the "…" menu of the Updates pane, not as rows of their own under Plugins.
  TIMON_UPDATES_CHECK: { category: 'system', tab: 'updates' },
  // The Updates pane's own "Update channel" row.
  TIMON_UPDATE_CHANNEL: { category: 'system', tab: 'updates' },
};

/** Plugins of Timon whose settings belong to a functional category, by short id: a module that becomes a package keeps its tab. */
const OWNER_PLACEMENT: Readonly<Record<string, Placement>> = {
  'browser-embedded': { category: 'tools', tab: 'browser' },
  'browser-recording': { category: 'tools', tab: 'browser' },
  'browser-annotations': { category: 'tools', tab: 'browser' },
  'web-push': { category: 'notifications', tab: 'alerts' },
  'terminal-native': { category: 'tools', tab: 'terminal' },
  // The built-in terminal's own switch: "terminal unavailable" sends people to Tools › Terminal.
  'terminal-web': { category: 'tools', tab: 'terminal' },
  dreams: { category: 'memory', tab: 'night' },
};

/** Graft slot of each native group → the tab that paints it. */
const GRAFT_PLACEMENT: Readonly<Record<string, Placement>> = {
  ...GROUP_PLACEMENT,
  Push: { category: 'notifications', tab: 'alerts' },
  // `settings.voice` was declared without a tab to paint it: a graft there never showed.
  Voice: { category: 'voice', tab: 'calls' },
  Browser: { category: 'tools', tab: 'browser' },
};

/** `LLM fallback` holds two features: the quota switch and the breaker. The
 *  replays of a dropped turn (TODO #459) sit with the breaker: the native
 *  fallback pane paints no generic row, and both decide what a failing
 *  backend gets next. */
function splitFallback(key: string): Placement | null {
  return key.startsWith('TIMON_BREAKER_') || key.startsWith('TIMON_TURN_RETR')
    ? { category: 'models', tab: 'breaker' } : null;
}

export type SettingsRowLike = {
  key: string;
  group: string;
  advanced: boolean;
  owner?: string | null;
};

export function placeSetting(row: SettingsRowLike): Placement {
  const byKey = KEY_PLACEMENT[row.key];
  if (byKey) return byKey;
  if (row.owner) return OWNER_PLACEMENT[row.owner.replace(/^@timon\//, '')] ?? { category: 'plugins', tab: row.owner };
  if (row.group === 'LLM fallback') return splitFallback(row.key) ?? GROUP_PLACEMENT[row.group]!;
  return GROUP_PLACEMENT[row.group] ?? { category: 'system', tab: 'diagnostics' };
}

export type SettingsTab =
  | { id: string; kind: 'rows'; view?: RowsViewId; keys: string[]; grafts: string[]; ownerLabel?: string }
  | {
    id: string; kind: 'native'; pane: NativePaneId; grafts: string[];
    /** The rows filed in the tab that the pane paints itself (Privacy). */
    keys?: string[];
    /** The plugin pane it paints below its own, when that plugin is there. */
    hosted?: { pluginId: string; origin: SettingsPluginOrigin };
    /**
     * The hosted plugin is installed but not running (turned off, refused,
     * failed): its own half is not mounted, so the pane paints a stand-in row
     * saying so instead of letting the setting vanish without a word.
     */
    hostedOff?: { pluginId: string; state: string };
  }
  | { id: string; kind: 'plugin'; pluginId: string; origin: SettingsPluginOrigin; label: string };

export type SettingsCategory = { id: SettingsCategoryId; tabs: SettingsTab[] };

export type SettingsPluginEntry = {
  id: string;
  origin: SettingsPluginOrigin;
  label: string;
};

export type SettingsLayoutInput = {
  rows: readonly SettingsRowLike[];
  /** False only under a preset that hides the `settings.advanced` zone. */
  includeAdvanced: boolean;
  /** Plugin id → state, from `/api/ui/plugins`. Unknown id = shown. */
  pluginStates: ReadonlyMap<string, string>;
  /** Plugin id → display label, for owner tabs under Plugins. */
  pluginLabels: ReadonlyMap<string, string>;
  /** Plugin panes (slot occupants + manifest-declared settings). */
  plugins: readonly SettingsPluginEntry[];
  /** Graft groups with at least one occupant. */
  graftedGroups: ReadonlySet<string>;
  desktop: boolean;
  /** The secrets module is running and the viewer may open it. */
  secrets?: boolean;
  /** The viewer is the superadmin: the machine's installation is theirs alone. */
  superadmin?: boolean;
  /** The viewer's level of the Providers screen; `none` drops the tab (and so its search entry). Absent = shown. */
  providers?: ProviderAccess;
};

function ownerActive(owner: string | null | undefined, states: ReadonlyMap<string, string>): boolean {
  if (!owner) return true;
  const state = states.get(owner);
  // A package of Timon can be removed: once the list is read, not in it is gone.
  if (state === undefined && states.size > 0 && !owner.startsWith('@timon/')) return false;
  return state === undefined || state === 'active';
}

/** Whether a row is on screen at all: the search lists exactly what the tabs do. */
export function isRowListed(
  row: SettingsRowLike,
  input: Pick<SettingsLayoutInput, 'includeAdvanced' | 'pluginStates'>,
): boolean {
  if (row.advanced && !input.includeAdvanced) return false;
  return ownerActive(row.owner, input.pluginStates);
}

/**
 * Categories with their visible tabs. A category without any visible tab is
 * dropped, so Plugins disappears on an install with no plugin settings.
 */
export function buildSettingsLayout(input: SettingsLayoutInput): SettingsCategory[] {
  const rowsByTab = new Map<string, string[]>();
  for (const row of input.rows) {
    if (!isRowListed(row, input)) continue;
    const place = placeSetting(row);
    const tabKey = `${place.category}/${place.tab}`;
    rowsByTab.set(tabKey, [...(rowsByTab.get(tabKey) ?? []), row.key]);
  }

  const graftsByTab = new Map<string, string[]>();
  for (const [group, place] of Object.entries(GRAFT_PLACEMENT)) {
    const tabKey = `${place.category}/${place.tab}`;
    graftsByTab.set(tabKey, [...(graftsByTab.get(tabKey) ?? []), group]);
  }

  const pluginById = new Map(input.plugins.map((p) => [p.id, p]));
  const placedPlugins = new Set<string>();

  const categories: SettingsCategory[] = [];
  // Plugins last, wherever it reads: it lists the panes no other category took.
  for (const id of [...SETTINGS_CATEGORY_IDS.filter((category) => category !== 'plugins'), 'plugins' as const]) {
    const tabs: SettingsTab[] = [];
    for (const tab of STATIC_TABS[id]) {
      const tabKey = `${id}/${tab.id}`;
      const grafts = graftsByTab.get(tabKey) ?? [];
      if (tab.kind === 'rows') {
        const keys = rowsByTab.get(tabKey) ?? [];
        // A graft alone can keep a tab alive: a plugin may extend a native
        // group whose own rows are all advanced.
        if (!tab.always && keys.length === 0 && !grafts.some((g) => input.graftedGroups.has(g))) continue;
        tabs.push({ id: tab.id, kind: 'rows', ...(tab.view ? { view: tab.view } : {}), keys, grafts });
      } else if (tab.kind === 'native') {
        if (tab.pane === 'desktop' && !input.desktop) continue;
        if (tab.pane === 'secrets' && !input.secrets) continue;
        if ((tab.pane === 'installation' || tab.pane === 'developer' || tab.pane === 'isolation' || tab.pane === 'computerTimonAccess') && !input.superadmin) continue;
        if (tab.hosts) {
          const plugin = pluginById.get(tab.hosts);
          if (plugin) placedPlugins.add(plugin.id);
          const keys = rowsByTab.get(tabKey) ?? [];
          // Unknown to the catalogue (not loaded yet, or a daemon without the
          // module) says nothing: only a known, stopped plugin gets its stand-in.
          const offState = plugin ? undefined : input.pluginStates.get(tab.hosts);
          const off = offState !== undefined && offState !== 'active' ? { pluginId: tab.hosts, state: offState } : undefined;
          if (keys.length === 0 && !plugin && !off) continue;
          tabs.push({
            id: tab.id, kind: 'native', pane: tab.pane, grafts, keys,
            ...(plugin ? { hosted: { pluginId: plugin.id, origin: plugin.origin } } : {}),
            ...(off ? { hostedOff: off } : {}),
          });
          continue;
        }
        tabs.push({ id: tab.id, kind: 'native', pane: tab.pane, grafts });
      } else {
        const plugin = pluginById.get(tab.pluginId);
        if (!plugin) continue;
        placedPlugins.add(plugin.id);
        // Placed, not shown: hidden from the viewer, it must not reappear under Plugins either.
        if (plugin.id === PROVIDERS_PLUGIN && input.providers === 'none') continue;
        tabs.push({ id: tab.id, kind: 'plugin', pluginId: plugin.id, origin: plugin.origin, label: plugin.label });
      }
    }
    if (id === 'plugins') {
      for (const [tabKey, keys] of rowsByTab) {
        if (!tabKey.startsWith('plugins/')) continue;
        const owner = tabKey.slice('plugins/'.length);
        tabs.push({
          id: owner,
          kind: 'rows',
          keys,
          grafts: [],
          ownerLabel: input.pluginLabels.get(owner) ?? owner,
        });
      }
      for (const plugin of input.plugins) {
        // One tab per id: a bundled plugin with both owned rows and a pane
        // keeps its rows tab (rare, and the rows are the settings a user
        // came for).
        if (placedPlugins.has(plugin.id) || tabs.some((t) => t.id === plugin.id)) continue;
        tabs.push({ id: plugin.id, kind: 'plugin', pluginId: plugin.id, origin: plugin.origin, label: plugin.label });
      }
    }
    if (tabs.length > 0) categories.push({ id, tabs });
  }
  return categories.sort((a, b) => SETTINGS_CATEGORY_IDS.indexOf(a.id) - SETTINGS_CATEGORY_IDS.indexOf(b.id));
}

export type SettingsTarget = { category: SettingsCategoryId; tab: string | null; dictationEngine?: string };

function isCategory(value: string): value is SettingsCategoryId {
  return (SETTINGS_CATEGORY_IDS as readonly string[]).includes(value);
}

/**
 * Former addresses of a tab that moved, kept so a link saved or pasted before
 * the move still lands on it. `settingsPath()` reads it too: a plugin built
 * before the move names the tab where it is now.
 */
const MOVED_PARAMS: Readonly<Record<string, SettingsTarget>> = {
  'system/security': { category: 'security', tab: 'isolation' },
  'system/privacy': { category: 'security', tab: 'privacy' },
  'system/backup': { category: 'security', tab: 'backup' },
  secrets: { category: 'security', tab: 'vault' },
  'secrets/vault': { category: 'security', tab: 'vault' },
  'secrets/connections': { category: 'integrations', tab: 'connections' },
  'network/browser': { category: 'tools', tab: 'browser' },
  'interface/terminal': { category: 'tools', tab: 'terminal' },
  [`plugins/${MACHINES_PLUGIN}`]: { category: 'network', tab: 'machines' },
  [`plugins/@timon/${MACHINES_PLUGIN}`]: { category: 'network', tab: 'machines' },
  // The window of 01/2027: notifications and voice left Interface, the capacity
  // joined the missions, the three jobs of the night share a page.
  'interface/language': { category: 'interface', tab: 'general' },
  'interface/notifications': { category: 'notifications', tab: null },
  'interface/voice': { category: 'voice', tab: 'dictation' },
  instructions: { category: 'agents', tab: 'instructions' },
  'instructions/global': { category: 'agents', tab: 'instructions' },
  'instructions/preamble': { category: 'agents', tab: 'instructions' },
  resources: { category: 'missions', tab: 'capacity' },
  'resources/confinement': { category: 'missions', tab: 'capacity' },
  'resources/schedule': { category: 'missions', tab: 'capacity' },
  'memory/synthesis': { category: 'memory', tab: 'night' },
  'memory/scoring': { category: 'memory', tab: 'night' },
  'memory/dreaming': { category: 'memory', tab: 'night' },
  // Before the tab, a community plugin of the same id had its pane under Plugins.
  [`plugins/${MOBILE_APP_PLUGIN}`]: { category: 'network', tab: 'mobile-app' },
  // The one name an agent can propose: `ui_navigate` takes no `/` in a section.
  'mobile-app': { category: 'network', tab: 'mobile-app' },
};

/**
 * `?settings=<category>[/<tab>]`. A plugin tab id carries its own `/`
 * (`@scope/name`), so only Dictation interprets a third segment as an engine page,
 * at its former address too (`interface/voice/<engine>`).
 */
export function parseSettingsParam(raw: string | null): SettingsTarget | null {
  if (raw === null) return null;
  const moved = Object.prototype.hasOwnProperty.call(MOVED_PARAMS, raw) ? MOVED_PARAMS[raw] : undefined;
  if (moved) return moved;
  const cut = raw.indexOf('/');
  const category = cut === -1 ? raw : raw.slice(0, cut);
  const tab = cut === -1 ? null : raw.slice(cut + 1) || null;
  if (!isCategory(category)) return { category: 'interface', tab: null };
  const engine = /^(?:voice\/dictation|interface\/voice)\/(.*)$/.exec(raw)?.[1];
  if (engine !== undefined) {
    return { category: 'voice', tab: 'dictation', ...(ENGINE_ID_RE.test(engine) ? { dictationEngine: engine } : {}) };
  }
  return { category, tab };
}

/**
 * The account's own views, filed under the same parameter (`?settings=profile`)
 * but outside the categories: they are about the signed-in user, not about the
 * product's preferences, so they have no tab, no row and no search entry.
 */
export type SettingsAccountView = 'profile' | 'license';

export function parseSettingsAccountView(raw: string | null): SettingsAccountView | null {
  // The plugins acting for the account are on its page; they had a view, then a tab of Security.
  if (raw === 'plugin-links' || raw === 'security/account-links') return 'profile';
  return raw === 'profile' || raw === 'license' ? raw : null;
}

export function formatSettingsParam(target: SettingsTarget): string {
  if (target.category === 'voice' && target.tab === 'dictation' && target.dictationEngine && ENGINE_ID_RE.test(target.dictationEngine)) {
    return `voice/dictation/${target.dictationEngine}`;
  }
  return target.tab ? `${target.category}/${target.tab}` : target.category;
}

/** Selected category and tab, falling back to the first visible ones. */
export function resolveSettingsTarget(
  target: SettingsTarget,
  layout: readonly SettingsCategory[],
): { category: SettingsCategory; tab: SettingsTab } | null {
  const category = layout.find((c) => c.id === target.category) ?? layout[0];
  if (!category) return null;
  // A module that became a package lost its `@timon/` prefix: a link saved before still names it so.
  const packaged = target.tab?.startsWith('@timon/') ? target.tab.slice('@timon/'.length) : null;
  const tab = category.tabs.find((t) => t.id === target.tab)
    ?? category.tabs.find((t) => t.id === packaged)
    ?? category.tabs[0]!;
  return { category, tab };
}

/** Legacy `/settings?group=<slug>` slugs (graft slot suffixes, panes, plugin ids). */
const LEGACY_SLUGS: Readonly<Record<string, SettingsTarget>> = {
  notifications: { category: 'notifications', tab: null },
  voice: { category: 'voice', tab: 'dictation' },
  webui: { category: 'network', tab: 'webui' },
  browser: { category: 'tools', tab: 'browser' },
  devices: { category: 'network', tab: 'devices' },
  'mobile-app': { category: 'network', tab: 'mobile-app' },
  desktop: { category: 'system', tab: 'desktop' },
  missions: { category: 'missions', tab: 'execution' },
  wake: { category: 'missions', tab: 'execution' },
  permissions: { category: 'missions', tab: 'permissions' },
  reaper: { category: 'missions', tab: 'cleanup' },
  worktrees: { category: 'missions', tab: 'cleanup' },
  llmfallback: { category: 'models', tab: 'fallback' },
  // The former Subscription accounts tab: the accounts are on the providers' pages now.
  accounts: { category: 'models', tab: 'backends' },
  resources: { category: 'missions', tab: 'capacity' },
  memoryinjection: { category: 'memory', tab: 'injection' },
  digest: { category: 'memory', tab: 'injection' },
  memorycapture: { category: 'memory', tab: 'capture' },
  memorysynthesis: { category: 'memory', tab: 'night' },
  memorypromotion: { category: 'memory', tab: 'promotion' },
  dreaming: { category: 'memory', tab: 'night' },
  scoring: { category: 'memory', tab: 'night' },
  terminal: { category: 'tools', tab: 'terminal' },
  misc: { category: 'memory', tab: 'obsidian' },
  infra: { category: 'system', tab: 'diagnostics' },
};

export function legacyGroupTarget(slug: string): SettingsTarget {
  const known = LEGACY_SLUGS[slug];
  if (known) return known;
  for (const [category, tabs] of Object.entries(STATIC_TABS) as [SettingsCategoryId, readonly StaticTab[]][]) {
    const tab = tabs.find((t) => (t.kind === 'plugin' && t.pluginId === slug) || (t.kind === 'native' && t.hosts === slug));
    if (tab) return { category, tab: tab.id };
  }
  return { category: 'plugins', tab: slug };
}
