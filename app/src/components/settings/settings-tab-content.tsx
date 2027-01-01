'use client';

import type { ReactElement, ReactNode } from 'react';
import { DesktopUninstallSettings } from '@/components/desktop-uninstall-settings';
import { SystemInstallationSettings } from '@/components/settings/system-installation-settings';
import { FallbackSettings } from '@/components/fallback-settings';
import { PluginSettingsPane } from '@/components/plugin-settings-sections';
import { PluginWebhooksPane } from '@/components/plugin-webhooks-pane';
import { PrivacySettings, TelemetryOffSettings } from '@/components/settings/privacy-settings';
import { PluginConnectionsSettings } from '@/components/settings/plugin-connections';
import { DevicesSettings } from '@/components/settings/devices-settings';
import { DeveloperModeSettings } from '@/components/settings/developer-mode-settings';
import { ComputerTimonAccessSettings } from '@/components/settings/computer-timon-access-settings';
import { MissionIsolationSettings } from '@/components/settings/mission-isolation-settings';
import { CallsPage } from '@/components/settings/pages/calls-page';
import { CapacityPage } from '@/components/settings/pages/capacity-page';
import { GeneralPage } from '@/components/settings/pages/general-page';
import { InstructionsPage } from '@/components/settings/pages/instructions-page';
import { NightPage } from '@/components/settings/pages/night-page';
import { NotificationsPage } from '@/components/settings/pages/notifications-page';
import { VoiceDictationSettings } from '@/components/voice-dictation-settings';
import { DictationEnginesSettings } from '@/components/dictation/dictation-engines-settings';
import { SecretsClient } from '@/plugins-client/secrets-vault/secrets-page';
import { WebUiSettings } from '@/components/webui-settings';
import { AccountLinksSettings } from '@/components/plugin-permissions/account-links-list';
import { SettingsSection } from '@/components/kit/settings/settings-section';
import { KeyRowsProvider } from '@/components/settings/settings-key-rows';
import { SettingsRow, type Setting } from '@/components/settings/settings-row';
import { t } from '@/lib/i18n';
import { SlotKeyed } from '@/lib/plugin-host/render';
import { NativeCategoryGraft } from '@/lib/plugin-host/settings-graft';
import type { RowsViewId, SettingsTab } from '@/lib/settings-layout';
import { useSettingsNavigation } from '@/lib/settings-navigation';

export function TabContent({
  tab,
  dictationEngine,
  rows,
  updatesEnabled,
  drafts,
  saving,
  highlighted,
  onDraft,
  onSave,
  superadmin,
  onPluginsChanged,
}: {
  tab: SettingsTab;
  dictationEngine?: string;
  rows: Setting[];
  /** The update check, which the announcements come with. */
  updatesEnabled: boolean;
  drafts: Record<string, string>;
  saving: string | null;
  /** The row a search led to. */
  highlighted: string | null;
  onDraft: (key: string, value: string) => void;
  onSave: (key: string, value: string | null) => void;
  superadmin: boolean;
  onPluginsChanged: () => Promise<void>;
}): ReactElement | null {
  const { open, select } = useSettingsNavigation();
  const page = { rows: new Map(rows.map((row) => [row.key, row])), drafts, saving, highlighted, onDraft, onSave };
  if (tab.kind === 'plugin') {
    // The webhooks belong to the host: a plugin's own section cannot hide them.
    return tab.origin === 'occupant'
      ? <><SlotKeyed name="settings.section" entryKey={tab.pluginId} /><PluginWebhooksPane pluginId={tab.pluginId} /></>
      : <PluginSettingsPane pluginId={tab.pluginId} />;
  }
  if (tab.kind === 'native') {
    const grafts = tab.grafts.map((group) => <NativeCategoryGraft key={group} group={group} />);
    switch (tab.pane) {
      case 'general':
        return <><GeneralPage />{grafts}</>;
      case 'dictation':
        return (
          <DictationEnginesSettings
            navigation={{
              requested: dictationEngine,
              open: (id) => open({ category: 'voice', tab: 'dictation', dictationEngine: id }),
              back: () => select({ category: 'voice', tab: 'dictation' }),
            }}
            overview={(controls) => <>{controls}<VoiceDictationSettings />{grafts}</>}
          />
        );
      case 'webui':
        return (
          <div>
            <p className="mb-4 max-w-[65ch] text-[13px] leading-snug text-muted-foreground">
              {t('webuiSettings.description')}
            </p>
            <WebUiSettings />
            {grafts}
          </div>
        );
      case 'desktop':
        return <DesktopUninstallSettings />;
      case 'installation':
        return <SystemInstallationSettings />;
      case 'instructions':
        return <InstructionsPage />;
      case 'fallback':
        return <><FallbackSettings />{grafts}</>;
      case 'secrets':
        return <SecretsClient compact />;
      case 'connections':
        return <PluginConnectionsSettings />;
      case 'devices':
        return <DevicesSettings />;
      case 'developer':
        return <DeveloperModeSettings />;
      case 'isolation':
        return <MissionIsolationSettings />;
      case 'computerTimonAccess':
        return <ComputerTimonAccessSettings />;
      case 'accountLinks':
        return <AccountLinksSettings />;
      case 'privacy':
        return (
          <div className="flex flex-col gap-8">
            <PrivacySettings rows={rows} saving={saving} onSave={onSave} />
            {tab.hosted && (tab.hosted.origin === 'occupant'
              ? <><SlotKeyed name="settings.section" entryKey={tab.hosted.pluginId} /><PluginWebhooksPane pluginId={tab.hosted.pluginId} /></>
              : <PluginSettingsPane pluginId={tab.hosted.pluginId} />)}
            {tab.hostedOff && (
              <TelemetryOffSettings state={tab.hostedOff.state} superadmin={superadmin} onChanged={onPluginsChanged} />
            )}
          </div>
        );
    }
  }
  const grafts = tab.grafts.map((group) => <NativeCategoryGraft key={group} group={group} />);
  if (tab.view) {
    return <KeyRowsProvider value={page}><RowsView view={tab.view} grafts={grafts} updatesEnabled={updatesEnabled} /></KeyRowsProvider>;
  }
  return (
    <div className="flex flex-col gap-5">
      {rows.length > 0 && (
        <SettingsSection>
          {rows.map((s) => (
            <SettingsRow
              key={s.key}
              setting={s}
              draft={drafts[s.key]}
              saving={saving === s.key}
              highlighted={highlighted === s.key}
              onDraft={onDraft}
              onSave={onSave}
            />
          ))}
        </SettingsSection>
      )}
      {grafts}
    </div>
  );
}

/** The pages that place their rows themselves. */
function RowsView({ view, grafts, updatesEnabled }: { view: RowsViewId; grafts: ReactNode; updatesEnabled: boolean }): ReactElement {
  switch (view) {
    case 'notifications': return <NotificationsPage grafts={grafts} updatesEnabled={updatesEnabled} />;
    case 'calls': return <CallsPage grafts={grafts} />;
    case 'capacity': return <><CapacityPage />{grafts}</>;
    case 'night': return <NightPage grafts={grafts} />;
  }
}
