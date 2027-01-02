'use client';

/**
 * Everything an installed plugin lets a person set: its declared settings, its
 * own settings pane, its webhooks, where a team pack is set up, the app it
 * offers to install, and, last, uninstalling it.
 */
import type { ReactElement } from 'react';
import { useRouter } from 'next/navigation';
import { PluginTeamInstallations } from '@/components/plugin-team-installations';
import { PluginWebhooksPane } from '@/components/plugin-webhooks-pane';
import { ProviderSection, ProviderSettingRow } from '@/components/provider-page/provider-section';
import { Button } from '@/components/ui/button';
import { useMe } from '@/hooks/use-me';
import { actingUser } from '@/lib/auth';
import { t } from '@/lib/i18n';
import { useSlotEntries } from '@/lib/plugin-host/render';
import { canUninstallPlugin } from '@/lib/plugin-uninstall';
import type { PluginView } from '@/lib/plugin-view';
import { PLUGINS_INSTALLED } from '@/lib/plugins-routes';
import { legacyGroupTarget } from '@/lib/settings-layout';
import { openSettingsFromAnywhere, PROVIDERS_TARGET } from '@/lib/settings-navigation';
import { PluginAppSection, type PluginApp } from './plugin-app';
import { SettingsRows } from './settings-rows';
import { UninstallRow } from './uninstall-row';

/** The ids a manifest can take: a module of the product has none of these rows. */
const PACKAGE_ID = /^[a-z0-9-]{3,40}$/;

/** Whether the tab holds something to set, uninstalling and the app to install aside. */
export function useHasSettings(view: PluginView | null): boolean {
  const ownPane = useSlotEntries('settings.section').some((entry) => entry.key === view?.id);
  if (!view?.installed) return false;
  const { installed, card, id } = view;
  return installed.settings.length > 0 || ownPane || card.kinds.includes('provider') || card.kinds.includes('team')
    || (PACKAGE_ID.test(id) && (installed.webhooks?.length ?? 0) > 0);
}

export function SettingsTab({ view, app, canUninstall, onRemoved }: {
  view: PluginView;
  app: PluginApp;
  canUninstall: boolean;
  /** Read again once the plugin is gone. */
  onRemoved: () => Promise<void>;
}): ReactElement | null {
  const router = useRouter();
  const superadmin = actingUser(useMe())?.is_superadmin === true;
  const ownPane = useSlotEntries('settings.section').some((entry) => entry.key === view.id);
  const installed = view.installed;
  if (!installed) return null;

  const isTeam = view.card.kinds.includes('team');
  const isProvider = view.card.kinds.includes('provider');
  const webhooks = PACKAGE_ID.test(view.id) && (installed.webhooks?.length ?? 0) > 0;
  const hasRows = installed.settings.length > 0 || ownPane || isProvider;

  return (
    <div className="flex flex-col gap-5" data-testid="page-tab-settings">
      {hasRows && (
        <ProviderSection title={t('pluginsPlugin.settings.section')}>
          {installed.settings.length > 0 && <SettingsRows pluginId={view.id} declared={installed.settings} canEdit={superadmin} />}
          {ownPane && (
            <ProviderSettingRow
              data-own-settings=""
              title={t('pluginsPlugin.settings.own', { name: view.name })}
              action={(
                <Button type="button" size="sm" variant="outline" onClick={() => openSettingsFromAnywhere(legacyGroupTarget(view.id))}>
                  {t('pluginsPlugin.settings.open')}
                </Button>
              )}
            />
          )}
          {isProvider && (
            <ProviderSettingRow
              data-provider-settings=""
              title={t('pluginsPlugin.settings.provider')}
              action={(
                <Button type="button" size="sm" variant="outline" onClick={() => openSettingsFromAnywhere(PROVIDERS_TARGET)}>
                  {t('pluginsPlugin.settings.open')}
                </Button>
              )}
            />
          )}
        </ProviderSection>
      )}
      {webhooks && <PluginWebhooksPane pluginId={view.id} className="" />}
      {isTeam && <PluginTeamInstallations pluginId={view.id} label={view.name} canInstall={view.card.enabled === true} />}
      <PluginAppSection app={app} />
      {!hasRows && !webhooks && !isTeam && !app.view && (
        <div className="rounded-xl bg-panel p-1">
          <ProviderSettingRow title={t('pluginsPlugin.settings.nothing')} status={t('pluginsPlugin.settings.nothingHint')} />
        </div>
      )}
      {canUninstall && canUninstallPlugin(installed) && (
        <UninstallRow
          pluginId={view.id}
          name={view.name}
          onRemoved={() => { router.push(PLUGINS_INSTALLED); void onRemoved().catch(() => {}); }}
        />
      )}
    </div>
  );
}
