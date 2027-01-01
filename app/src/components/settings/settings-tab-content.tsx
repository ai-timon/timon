'use client';

import type { ReactElement } from 'react';
import { DesktopUninstallSettings } from '@/components/desktop-uninstall-settings';
import { SystemInstallationSettings } from '@/components/settings/system-installation-settings';
import { FallbackSettings } from '@/components/fallback-settings';
import { GlobalInstructionsSettings } from '@/plugins-client/settings/global-instructions-settings';
import { TimonPreambleSettings } from '@/plugins-client/settings/timon-preamble-settings';
import { PluginSettingsPane } from '@/components/plugin-settings-sections';
import { PluginWebhooksPane } from '@/components/plugin-webhooks-pane';
import { PrivacySettings, TelemetryOffSettings } from '@/components/settings/privacy-settings';
import { PluginConnectionsSettings } from '@/components/settings/plugin-connections';
import { DevicesSettings } from '@/components/settings/devices-settings';
import { DeveloperModeSettings } from '@/components/settings/developer-mode-settings';
import { ComputerTimonAccessSettings } from '@/components/settings/computer-timon-access-settings';
import { MissionIsolationSettings } from '@/components/settings/mission-isolation-settings';
import { LanguageSettings } from '@/components/settings/language-settings';
import { CallSphereStyleSettings } from '@/components/call/sphere-style-settings';
import { VoiceDictationSettings } from '@/components/voice-dictation-settings';
import { DictationEnginesSettings } from '@/components/dictation/dictation-engines-settings';
import { SecretsClient } from '@/plugins-client/secrets-vault/secrets-page';
import { WebUiSettings } from '@/components/webui-settings';
import { AccountLinksSettings } from '@/components/plugin-permissions/account-links-list';
import { SettingsSection } from '@/components/kit/settings/settings-section';
import { SettingsRow, type Setting } from '@/components/settings/settings-row';
import { t } from '@/lib/i18n';
import { SlotKeyed, useSlotEntries } from '@/lib/plugin-host/render';
import { NativeCategoryGraft } from '@/lib/plugin-host/settings-graft';
import type { SettingsTab } from '@/lib/settings-layout';
import { useSettingsNavigation } from '@/lib/settings-navigation';

/** Says what this device's push switch is; without the package that paints the switch, there is nothing to say. */
function DevicePushIntro(): ReactElement | null {
  if (!useSlotEntries('settings.notifications').some((entry) => entry.key === 'push')) return null;
  return (
    <p className="mb-4 max-w-[65ch] text-[13px] leading-snug text-muted-foreground">
      {t('settingsPage.notificationsDescription')}
    </p>
  );
}

export function TabContent({
  tab,
  dictationEngine,
  rows,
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
  if (tab.kind === 'plugin') {
    // The webhooks belong to the host: a plugin's own section cannot hide them.
    return tab.origin === 'occupant'
      ? <><SlotKeyed name="settings.section" entryKey={tab.pluginId} /><PluginWebhooksPane pluginId={tab.pluginId} /></>
      : <PluginSettingsPane pluginId={tab.pluginId} />;
  }
  if (tab.kind === 'native') {
    const grafts = tab.grafts.map((group) => <NativeCategoryGraft key={group} group={group} />);
    switch (tab.pane) {
      case 'language':
        return <><LanguageSettings />{grafts}</>;
      case 'push':
        return (
          <div>
            <DevicePushIntro />
            {grafts}
          </div>
        );
      case 'voice':
        return (
          <DictationEnginesSettings
            navigation={{
              requested: dictationEngine,
              open: (id) => open({ category: 'interface', tab: 'voice', dictationEngine: id }),
              back: () => select({ category: 'interface', tab: 'voice' }),
            }}
            overview={(controls) => (
              <div className="space-y-6">
                {grafts}
                <CallSphereStyleSettings />
                <section className="max-w-2xl space-y-2" aria-labelledby="dictation-title">
                  <h3 id="dictation-title" className="text-[13px] font-semibold tracking-[-0.01em]">{t('voiceSettings.title')}</h3>
                  <div className="flex flex-col gap-4 rounded-xl bg-panel p-4">
                    {controls}
                    <VoiceDictationSettings />
                  </div>
                </section>
              </div>
            )}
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
        return <GlobalInstructionsSettings />;
      case 'preamble':
        return <TimonPreambleSettings />;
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
      {tab.grafts.map((group) => <NativeCategoryGraft key={group} group={group} />)}
    </div>
  );
}
