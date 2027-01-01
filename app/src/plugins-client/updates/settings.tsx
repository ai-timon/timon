'use client';

/**
 * Settings › System › Updates, the pane of `@timon/updates`: one row, the
 * version and its state at the left, one action at the right ("Check",
 * "Retry" or "Update"), the rest in its "…" menu — the release notes, the
 * installer to download by hand, and the "Announcements" switch (`TIMON_NOTICES_CHECK`), off and locked while the
 * check is off since that stops the feed too, and "Show closed cards again",
 * open to every account since it forgets that account's closings only.
 *
 * A switch rules the automatic check, and a last row picks the update channel (`TIMON_UPDATE_CHANNEL`), stable or
 * beta; choosing the build's own channel clears the setting back to `auto`,
 * and a new choice asks for a check at once.
 *
 * "Update" goes through `openUpdateDialog()`, the same door as the update
 * card; while nothing provides it, the row links the installer instead.
 * Checking and switching need `settings:write`: without it the row shows the
 * state and offers "Update" alone.
 */
import { useCallback, useEffect, useState, type ReactElement } from 'react';
import { ArrowUpCircle, ExternalLink, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { Button, buttonClass } from '@/components/kit/actions/button';
import { PillTabs } from '@/components/kit/actions/pill-tabs';
import { Switch } from '@/components/kit/actions/switch';
import { SettingsRow } from '@/components/kit/display/settings-row';
import { SettingsSection } from '@/components/kit/settings/settings-section';
import { DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { ProviderSettingRow } from '@/components/provider-page/provider-section';
import { useMe } from '@/hooks/use-me';
import { formatRelativeTime } from '@/lib/intl';
import { t } from '@/lib/i18n';
import { openUpdateDialog, useUpdateDialogProvided } from '@/lib/update-open';
import {
  channelRowView, channelSettingValue, manualInstallerLink, NOTICES_SETTING, noticesSettingValue, noticesSwitchView,
  releaseNotesUrl, settingLockedBy, UPDATE_CHANNEL_SETTING, UPDATE_CHANNELS, updateRowView, type UpdateChannel,
  type UpdateRowStatus,
} from '@/lib/update-settings';
import { checkForUpdatesNow, loadUpdateStatus, useUpdateStore } from '@/lib/updates';
import { resetDismissedNotices } from '@/lib/notices';

const UPDATES_SETTING = 'TIMON_UPDATES_CHECK';
const SETTINGS_URL = '/api/ui/settings';
/** "checked 2 h ago" moves on while the pane stays open. */
const CLOCK_MS = 60_000;

function statusText(status: UpdateRowStatus, now: number): string {
  const ago = (iso: string | null): string | null => (iso ? formatRelativeTime(iso, now) : null);
  switch (status.kind) {
    case 'upToDate': {
      const when = ago(status.checkedAt);
      return when ? t('updates.settings.status.upToDateAt', { ago: when }) : t('updates.settings.status.upToDate');
    }
    case 'available': {
      const when = ago(status.checkedAt);
      return when
        ? t('updates.settings.status.installedAt', { installed: status.installed, ago: when })
        : t('updates.settings.status.installed', { installed: status.installed });
    }
    case 'unchecked': return t('updates.settings.status.unchecked');
    case 'checking': return t('updates.settings.status.checking');
    case 'failed': return t('updates.settings.status.failed');
    case 'off': return t('updates.settings.status.off');
    case 'dev': return t('updates.settings.status.dev');
    case 'unknown': return t('updates.settings.status.unknown');
  }
}

/** The look of `Switch`, drawn inside a menu item: a real switch there would nest a button in a button. */
function SwitchGlyph({ on }: { on: boolean }): ReactElement {
  return (
    <span
      aria-hidden
      data-state={on ? 'checked' : 'unchecked'}
      className="ml-auto inline-flex h-5 w-9 shrink-0 items-center rounded-full border-2 border-transparent shadow-sm transition-colors data-[state=checked]:bg-primary data-[state=unchecked]:bg-foreground/[0.3] dark:data-[state=unchecked]:bg-foreground/[0.22]"
    >
      <span className={`block size-4 rounded-full bg-surface-3 shadow-lg transition-transform ${on ? 'translate-x-4' : 'translate-x-0'}`} />
    </span>
  );
}

export function UpdatesSettings(): ReactElement {
  const store = useUpdateStore();
  const me = useMe();
  const provided = useUpdateDialogProvided();
  const [checkFailed, setCheckFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [notices, setNotices] = useState<boolean | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => { setNow(Date.now()); }, CLOCK_MS);
    return () => { clearInterval(timer); };
  }, []);

  // A daemon too old to say is yes, as `meCan` reads it: its route refuses for itself.
  const canWrite = me !== null && (me.can === null || me.can['settings:write'] !== false);
  const { status } = store;
  const view = updateRowView({ status, checking: store.checking, checkFailed, canWrite });
  const userAgent = typeof navigator === 'undefined' ? '' : navigator.userAgent;
  const installer = manualInstallerLink(status, userAgent);

  const loadNotices = useCallback(async () => {
    try {
      const res = await fetch(SETTINGS_URL, { cache: 'no-store' });
      setNotices(res.ok ? noticesSettingValue(await res.json().catch(() => null)) : null);
    } catch {
      setNotices(null);
    }
  }, []);

  // Only an account that may switch it reads the settings: the switch is all this value feeds.
  useEffect(() => {
    if (canWrite) void loadNotices();
  }, [canWrite, loadNotices]);

  const check = useCallback(async () => {
    setCheckFailed(false);
    const answered = await checkForUpdatesNow();
    setNow(Date.now());
    if (!answered) setCheckFailed(true);
  }, []);

  /** `null` clears the setting back to its default. */
  const save = useCallback(async (key: string, value: boolean | string | null) => {
    setSaving(true);
    try {
      const res = await fetch(SETTINGS_URL, {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ key, value }),
      });
      if (!res.ok) { toast.error(t('updates.settings.saveFailed')); return; }
      const locked = settingLockedBy(await res.json().catch(() => null));
      if (locked === 'env') toast.error(t('updates.settings.lockedEnv', { key }));
      else if (locked === 'config') toast.error(t('updates.settings.lockedConfig'));
      if (key === NOTICES_SETTING) await loadNotices();
      else if (key === UPDATE_CHANNEL_SETTING) {
        // The new channel shows at once, while its check is under way; then ask it now rather than at the daemon's next tick.
        await loadUpdateStatus();
        await check();
      } else await loadUpdateStatus();
    } catch {
      toast.error(t('updates.settings.saveFailed'));
    } finally {
      setSaving(false);
    }
  }, [check, loadNotices]);

  const showClosedNotices = useCallback(async () => {
    setResetting(true);
    try {
      if (await resetDismissedNotices()) toast.success(t('updates.settings.closedNoticesShown'));
      else toast.error(t('updates.settings.closedNoticesFailed'));
    } finally {
      setResetting(false);
    }
  }, []);

  const title = view.version
    ? t(view.available ? 'updates.settings.titleAvailable' : 'updates.settings.title', { version: view.version })
    : t('updates.settings.titleUnknown');

  let action: ReactElement | null = null;
  if (view.action === 'update') {
    action = provided ? (
      <Button variant="primary" size="sm" icon={<ArrowUpCircle />} onClick={() => { openUpdateDialog(); }} data-update-settings-action="update">
        {t('updates.settings.update')}
      </Button>
    ) : (
      <a href={installer.href} target="_blank" rel="noopener noreferrer" className={buttonClass({ variant: 'primary', size: 'sm' })} data-update-settings-action="update">
        {t('updates.settings.update')}
      </a>
    );
  } else if (view.action === 'check' || view.action === 'retry' || view.action === 'checking') {
    const busy = view.action === 'checking';
    action = (
      <Button size="sm" icon={<RefreshCw />} loading={busy} disabled={busy} onClick={() => { void check(); }} data-update-settings-action={view.action}>
        {t(`updates.settings.${view.action}`)}
      </Button>
    );
  }

  const channelRow = channelRowView(status);
  const chooseChannel = (value: string): void => {
    if (!channelRow || value === channelRow.channel) return;
    const chosen = UPDATE_CHANNELS.find((channel) => channel === value);
    if (chosen) void save(UPDATE_CHANNEL_SETTING, channelSettingValue(chosen, channelRow.buildChannel));
  };
  const channelTitle = t('updates.settings.channel.title');

  const enabled = status?.enabled ?? true;
  const announcements = noticesSwitchView({ updatesEnabled: enabled, notices });
  const menu = (
    <>
      <DropdownMenuItem asChild>
        <a href={releaseNotesUrl(status)} target="_blank" rel="noopener noreferrer" data-update-settings-notes="">
          {t('updates.settings.notes')}<ExternalLink className="ml-auto size-3" aria-hidden />
        </a>
      </DropdownMenuItem>
      <DropdownMenuItem asChild>
        <a href={installer.href} target="_blank" rel="noopener noreferrer" data-update-settings-download="">
          {t(installer.forThisSystem ? 'updates.settings.download' : 'updates.settings.allInstallers')}<ExternalLink className="ml-auto size-3" aria-hidden />
        </a>
      </DropdownMenuItem>
      <DropdownMenuItem disabled={resetting} onSelect={() => { void showClosedNotices(); }} data-update-settings-show-notices="">
        {t('updates.settings.showClosedNotices')}
      </DropdownMenuItem>
      {canWrite && status && status.state !== 'dev' ? (
        // Kept open on select: the switch is seen moving.
        <DropdownMenuItem
          role="menuitemcheckbox"
          aria-checked={announcements.on}
          disabled={saving || announcements.disabled}
          onSelect={(event) => { event.preventDefault(); void save(NOTICES_SETTING, !announcements.on); }}
          data-update-settings-notices={announcements.on ? 'on' : 'off'}
        >
          {t('updates.settings.notices')}
          <SwitchGlyph on={announcements.on} />
        </DropdownMenuItem>
      ) : null}
    </>
  );

  return (
    <SettingsSection aria-label={t('settingsDialog.tab.system.updates')}>
      <ProviderSettingRow
        data-update-settings={view.status.kind}
        title={title}
        status={<span role="status">{statusText(view.status, now)}</span>}
        action={action}
        menu={menu}
        menuLabel={t('updates.settings.more')}
      />
      {canWrite && status && status.state !== 'dev' ? (
        <SettingsRow
          data-update-settings-automatic={enabled ? 'on' : 'off'}
          variant="switch"
          title={t('updates.settings.automatic')}
          description={t('updates.settings.automaticHint')}
          disabled={saving}
          control={(p) => <Switch {...p} checked={enabled} onCheckedChange={(on) => { void save(UPDATES_SETTING, on); }} />}
        />
      ) : null}
      {channelRow ? (
        <SettingsRow
          data-update-settings-channel={channelRow.channel}
          variant="segmented"
          title={channelTitle}
          description={t(`updates.settings.channel.status.${channelRow.channel}`)}
          disabled={!canWrite || saving}
          control={() => (
            <PillTabs aria-label={channelTitle} aria-disabled={!canWrite || saving || undefined} size="xs" value={channelRow.channel} onValueChange={chooseChannel}
              options={UPDATE_CHANNELS.map((channel: UpdateChannel) => ({ value: channel, label: t(`updates.settings.channel.${channel}`), disabled: !canWrite || saving }))} />
          )}
        />
      ) : null}
    </SettingsSection>
  );
}
