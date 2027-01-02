'use client';

/** Settings › Notifications: what reaches the reader, where, and how it sounds. The push and the sounds come from their plugins. */
import { useState, type ReactElement, type ReactNode } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/kit/actions/button';
import { Switch } from '@/components/kit/actions/switch';
import { SettingsRow } from '@/components/kit/display/settings-row';
import { SettingsSection } from '@/components/kit/settings/settings-section';
import { t } from '@/lib/i18n';
import { resetDismissedNotices } from '@/lib/notices';
import { NOTICES_SETTING, noticesSwitchView } from '@/lib/update-settings';
import { otherKeys, TechnicalRows, useKeyRows } from '../settings-key-rows';
import { scopeLabel } from '../settings-parts';
import { settingRowProps } from '../settings-row';

export function NotificationsPage({ grafts, updatesEnabled }: {
  grafts: ReactNode;
  /** The announcements come with the update check: off, there is nothing to switch. */
  updatesEnabled: boolean;
}): ReactElement {
  const { rows } = useKeyRows();
  return (
    <>
      {grafts}
      {rows.has(NOTICES_SETTING) && (
        <SettingsSection title={t('settingsPages.notifications.announcements')} scope={scopeLabel('everyone')}>
          <AnnouncementsRow updatesEnabled={updatesEnabled} />
        </SettingsSection>
      )}
      <SettingsSection title={t('settingsPages.notifications.mine')} scope={scopeLabel('you')}>
        <ClosedCardsRow />
      </SettingsSection>
      <TechnicalRows keys={otherKeys(rows, [NOTICES_SETTING])} />
    </>
  );
}

function AnnouncementsRow({ updatesEnabled }: { updatesEnabled: boolean }): ReactElement | null {
  const { rows, saving, highlighted, onSave } = useKeyRows();
  const setting = rows.get(NOTICES_SETTING);
  if (!setting) return null;
  const view = noticesSwitchView({ updatesEnabled, notices: Boolean(setting.value) });
  const row = settingRowProps(setting, {
    saving: saving === setting.key, highlighted: highlighted === setting.key, onSave,
    title: t('settingsPages.notifications.show'),
    description: t(updatesEnabled ? 'settingsPages.notifications.showHint' : 'settingsPages.notifications.needsUpdates'),
  });
  return (
    <SettingsRow {...row} disabled={row.disabled || view.disabled} variant="switch"
      control={(p) => <Switch {...p} disabled={p.disabled || saving === setting.key} checked={view.on}
        onCheckedChange={(checked) => onSave(setting.key, checked ? 'true' : 'false')} />} />
  );
}

/** Each account closes its cards for good; this brings back those that still have something to say. */
function ClosedCardsRow(): ReactElement {
  const [busy, setBusy] = useState(false);
  const reset = async () => {
    setBusy(true);
    try {
      if (await resetDismissedNotices()) toast.success(t('updates.settings.closedNoticesShown'));
      else toast.error(t('updates.settings.closedNoticesFailed'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <SettingsRow variant="action" title={t('settingsPages.notifications.closedCards')}
      control={({ disabled: _never, ...p }) => <Button size="sm" aria-describedby={p['aria-labelledby']} loading={busy} onClick={() => void reset()}>{t('settingsPages.notifications.showAgain')}</Button>} />
  );
}
