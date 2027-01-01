'use client';

/** What the Settings panel reads and writes: the daemon's rows, the plugins, and the layout they make together. */
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { toast } from 'sonner';
import { useMe } from '@/hooks/use-me';
import { apiErrorMessage } from '@/lib/api-error';
import { actingUser } from '@/lib/auth';
import { isZoneVisible, useCapabilities } from '@/lib/capabilities';
import { desktopBridge } from '@/lib/desktop';
import { GLOBAL_INSTRUCTIONS_DRAFT, saveGlobalInstructions } from '@/lib/global-instructions';
import { t } from '@/lib/i18n';
import { pluginGalleryLabel } from '@/lib/plugin-gallery';
import { useSlotEntries } from '@/lib/plugin-host/render';
import type { ResourceMemoryInfo } from '@/lib/plugin-host/settings-graft';
import { SETTINGS_GROUP_TO_SLOT } from '@/lib/plugin-host/settings-slots';
import { slotEntries, slotVersion, subscribeSlots } from '@/lib/plugin-host/slots';
import { providerAccess } from '@/lib/provider-access';
import { setSettingsDraft, settingsDrafts } from '@/lib/settings-drafts';
import { buildSettingsLayout, isRowListed, type SettingsCategory } from '@/lib/settings-layout';
import { pluginCategoryItems, type PluginCatalogRow } from '@/lib/settings-plugin-categories';
import { sseOn } from '@/lib/sse-stream';
import type { Setting } from './settings-row';

/** How long the header says "Saved". */
const SAVED_MS = 1600;

export type SettingsData = {
  loading: boolean;
  byKey: ReadonlyMap<string, Setting>;
  /** The rows on screen somewhere: what the search looks through. */
  listed: readonly Setting[];
  layout: SettingsCategory[];
  resourceMemory: ResourceMemoryInfo | null;
  includeAdvanced: boolean;
  /** Grows with each save, for a pane that reads the settings itself. */
  revision: number;
  load: () => Promise<boolean>;
  loadPlugins: () => Promise<void>;
  save: (key: string, value: string | null) => Promise<void>;
  saveDrafts: () => Promise<void>;
  /** The row being saved. */
  saving: string | null;
  savingDrafts: boolean;
  /** A change has just been kept. */
  saved: boolean;
};

async function put(key: string, value: string | null): Promise<boolean> {
  const response = await (key === GLOBAL_INSTRUCTIONS_DRAFT && value !== null ? saveGlobalInstructions(value) : fetch('/api/ui/settings', {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ key, value }),
  })).catch(() => null);
  if (response?.ok) return true;
  const body = await response?.json().catch(() => ({})) as { error?: string } | undefined;
  toast.error(apiErrorMessage(body ?? {}, t('settingsPage.saveError')));
  return false;
}

export function useSettingsData(): SettingsData {
  const me = useMe();
  const caps = useCapabilities();
  // Advanced rows are always on screen; only a preset that hides the zone (lite) drops them.
  const includeAdvanced = isZoneVisible(caps, 'settings.advanced');

  const [settings, setSettings] = useState<Setting[]>([]);
  const [resourceMemory, setResourceMemory] = useState<ResourceMemoryInfo | null>(null);
  const [catalog, setCatalog] = useState<PluginCatalogRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);
  const [savingDrafts, setSavingDrafts] = useState(false);
  const [revision, setRevision] = useState(0);
  const [saved, setSaved] = useState(false);
  const [desktop, setDesktop] = useState(false);
  useEffect(() => { setDesktop(Boolean(desktopBridge()?.uninstall)); }, []);

  const load = useCallback(async () => {
    const r = await fetch('/api/ui/settings', { cache: 'no-store' });
    if (!r.ok) { toast.error(t('settingsPage.loadError')); setLoading(false); return false; }
    const data = await r.json() as { settings?: Setting[]; resourceMemory?: ResourceMemoryInfo | null };
    setSettings(data.settings ?? []);
    setResourceMemory(data.resourceMemory ?? null);
    setLoading(false);
    return true;
  }, []);
  useEffect(() => { void load(); }, [load]);

  const loadPlugins = useCallback(async () => {
    const r = await fetch('/api/ui/plugins', { cache: 'no-store' });
    if (!r.ok) return;
    const data = await r.json() as { plugins?: PluginCatalogRow[] };
    setCatalog(data.plugins ?? []);
  }, []);
  useEffect(() => {
    void loadPlugins();
    return sseOn('plugins_changed', () => { void loadPlugins(); });
  }, [loadPlugins]);

  const savedTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(savedTimer.current), []);

  /** Reads what the daemon kept, then drops the drafts it was sent, unless they changed meanwhile. */
  const settle = useCallback(async (sent: ReadonlyMap<string, string | undefined>) => {
    // Not read back: the drafts stay, or the fields would show what was there before.
    if (await load()) for (const [key, value] of sent) if (settingsDrafts()[key] === value) setSettingsDraft(key, null);
    setRevision((n) => n + 1);
    setSaved(true);
    clearTimeout(savedTimer.current);
    savedTimer.current = setTimeout(() => setSaved(false), SAVED_MS);
  }, [load]);

  // Only this row's draft goes: what is typed in other rows stays until saved.
  const save = useCallback(async (key: string, value: string | null) => {
    const sent = new Map([[key, settingsDrafts()[key]]]);
    setSaving(key);
    const kept = await put(key, value);
    setSaving(null);
    if (kept) await settle(sent);
  }, [settle]);

  const saveDrafts = useCallback(async () => {
    setSavingDrafts(true);
    const sent = new Map<string, string>();
    // One after the other: a refused value is named, and stays to be corrected, without holding back the rest.
    for (const [key, value] of Object.entries(settingsDrafts())) if (await put(key, value)) sent.set(key, value);
    if (sent.size > 0) await settle(sent);
    setSavingDrafts(false);
  }, [settle]);

  const sectionEntries = useSlotEntries('settings.section');
  const slotsAt = useSyncExternalStore(subscribeSlots, slotVersion, slotVersion);
  const graftedGroups = useMemo(() => {
    void slotsAt;
    return new Set(Object.entries(SETTINGS_GROUP_TO_SLOT)
      .filter(([, slot]) => slotEntries(slot).length > 0)
      .map(([group]) => group));
  }, [slotsAt]);
  // The secrets page registers only while its module runs and the viewer may
  // open it: that is exactly when the category should exist.
  const hasSecrets = useMemo(() => {
    void slotsAt;
    return slotEntries('page').some((entry) => entry.key === '/secrets');
  }, [slotsAt]);

  const pluginStates = useMemo(() => new Map(catalog.map((row) => [row.id, row.state])), [catalog]);
  const layout = useMemo(() => buildSettingsLayout({
    rows: settings,
    includeAdvanced,
    pluginStates,
    pluginLabels: new Map(catalog.map((row) => [row.id, pluginGalleryLabel(row)])),
    plugins: pluginCategoryItems(sectionEntries, catalog).flatMap((item) => (
      item.plugin ? [{ id: item.plugin.id, origin: item.plugin.origin, label: item.plugin.label }] : []
    )),
    graftedGroups,
    desktop,
    secrets: hasSecrets,
    superadmin: actingUser(me)?.is_superadmin === true,
    signedIn: Boolean(me?.user),
    // While the account is read, the tab stays: a link to a provider's page must not land on another tab.
    // The pane itself waits for the level (`providers-settings.tsx`).
    providers: providerAccess(me) ?? undefined,
  }), [settings, includeAdvanced, pluginStates, catalog, sectionEntries, graftedGroups, desktop, hasSecrets, me]);

  const byKey = useMemo(() => new Map(settings.map((s) => [s.key, s])), [settings]);
  const listed = useMemo(
    () => settings.filter((row) => isRowListed(row, { includeAdvanced, pluginStates })),
    [settings, includeAdvanced, pluginStates],
  );
  return {
    loading, byKey, listed, layout, resourceMemory, includeAdvanced, revision, load, loadPlugins, save, saveDrafts, saving, savingDrafts, saved,
  };
}
