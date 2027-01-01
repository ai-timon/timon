'use client';

/**
 * Settings › Security & data › Privacy, its own part: how long Timon keeps the mission
 * history and the raw memory facts on the computer. One row per setting: what
 * the duration means at the left, the number at the right, which also offers
 * to keep everything. The rows come from the window's settings load, and save
 * through its door, like every other row.
 *
 * Also the stand-in for the usage statistics row when the `telemetry` package is
 * not running: the plugin's own half is not mounted then, so the row would
 * vanish and leave the user hunting for a switch that is already off.
 */
import { useState, type ReactElement } from 'react';
import { ExternalLink, RotateCcw } from 'lucide-react';
import { Button } from '@/components/kit/actions/button';
import { IconButton } from '@/components/kit/actions/icon-button';
import { SettingsRow } from '@/components/kit/display/settings-row';
import { Tooltip } from '@/components/kit/overlays/tooltip';
import { NumberField } from '@/components/kit/settings/number-field';
import { SettingsSection } from '@/components/kit/settings/settings-section';
import { DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { ProviderSection, ProviderSettingRow } from '@/components/provider-page/provider-section';
import type { Setting } from '@/components/settings/settings-row';
import { useMe } from '@/hooks/use-me';
import { t } from '@/lib/i18n';
import { toggleFailureMessage } from '@/lib/plugin-gallery';
import { syncClientPlugins } from '@/lib/plugin-host/loader';
import {
  PRIVACY_DOCS_URL, TELEMETRY_MODULE, canReenableTelemetry, telemetryOffStatusKeys,
} from '@/lib/telemetry-preference';
import { RETENTION_ROWS, retentionRowView, retentionStatus, type RetentionCopy } from '@/lib/privacy-retention';

/** Offered on leaving "Keep everything" when the default itself keeps everything. */
const KEEP_START_DAYS = 90;

export function PrivacySettings({ rows, saving, onSave }: {
  rows: readonly Setting[];
  saving: string | null;
  onSave: (key: string, value: string | null) => void;
}): ReactElement | null {
  const me = useMe();
  // A daemon too old to say is yes, as `meCan` reads it: its route refuses for itself.
  const canWrite = me !== null && (me.can === null || me.can['settings:write'] !== false);
  const byKey = new Map(rows.map((row) => [row.key, row]));
  const shown = RETENTION_ROWS.flatMap((row) => {
    const setting = byKey.get(row.key);
    return setting ? [{ setting, copy: row.copy }] : [];
  });
  if (shown.length === 0) return null;

  return (
    <SettingsSection title={t('privacySettings.section')}>
      {shown.map(({ setting, copy }) => (
        <RetentionRow key={setting.key} setting={setting} copy={copy} busy={saving === setting.key} canWrite={canWrite} onSave={onSave} />
      ))}
    </SettingsSection>
  );
}

function RetentionRow({ setting, copy, busy, canWrite, onSave }: {
  setting: Setting;
  copy: RetentionCopy;
  busy: boolean;
  canWrite: boolean;
  onSave: (key: string, value: string | null) => void;
}): ReactElement {
  const [refusal, setRefusal] = useState<string | null>(null);
  const view = retentionRowView(setting);
  const status = retentionStatus(copy, view);
  const writable = canWrite && view.lockedBy === null;
  const back = t('privacySettings.reset', { days: view.defaultDays });
  return (
    <SettingsRow
      variant="field"
      data-privacy-row={setting.key}
      hint={setting.key}
      title={t(`privacySettings.${copy}.title`)}
      description={`${t(status.key, status.values)}${status.lock ? ` · ${t(status.lock)}` : ''}`}
      error={refusal}
      aside={writable && view.canReset ? (
        <Tooltip label={back}>
          <IconButton size="sm" icon={<RotateCcw />} title="" aria-label={back} disabled={busy} className="text-kit-muted-foreground"
            onClick={() => { onSave(setting.key, null); }} data-privacy-reset="" />
        </Tooltip>
      ) : undefined}
      // Read only, the line under the title already says how long: a dead field would say it twice.
      control={writable ? (p) => (
        <NumberField {...p} integer disabled={p.disabled || busy} value={view.days} unit={t('privacySettings.days')}
          min={Math.max(1, setting.min ?? 1)} max={setting.max ?? undefined}
          zero={{ label: t('privacySettings.keepAll'), start: view.defaultDays || KEEP_START_DAYS }}
          onRefusal={setRefusal}
          onValueChange={(days) => { onSave(setting.key, String(days)); }} />
      ) : undefined}
    />
  );
}

/**
 * "Share anonymous usage statistics", painted by the page itself while the
 * telemetry plugin is off: off, nothing is sent, and why. The superadmin gets
 * "Turn the plugin back on"; anyone else reads the state with no button.
 */
export function TelemetryOffSettings({ state, superadmin, onChanged }: {
  /** The plugin's state in the catalogue: `disabled`, `skipped` or `failed`. */
  state: string;
  superadmin: boolean;
  /** Re-reads the plugin catalogue once the daemon has turned it back on. */
  onChanged: () => Promise<void> | void;
}): ReactElement {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const reenable = canReenableTelemetry(state, superadmin);

  const turnOn = async (): Promise<void> => {
    setBusy(true); setError('');
    try {
      let res: Response;
      try {
        // The id in the body, as the gallery sends it: `@timon/...` in a path
        // segment is refused by the ingress before the daemon sees it.
        res = await fetch('/api/ui/plugins/enabled', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ id: TELEMETRY_MODULE, enabled: true }),
        });
      } catch {
        setError(t('pluginsPage.toggleUnreachable'));
        return;
      }
      if (!res.ok) {
        setError(toggleFailureMessage(res.status, await res.json().catch(() => null)));
        return;
      }
      // The plugin's own half replaces this row once it is registered and the
      // catalogue says `active`; the SSE echo would get there too, later.
      await Promise.all([syncClientPlugins(), onChanged()]).catch(() => undefined);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-2" data-telemetry-off={state}>
      <ProviderSection title={t('telemetrySettings.title')}>
        <ProviderSettingRow
          data-telemetry-row=""
          title={t('telemetrySettings.share')}
          status={<span>{telemetryOffStatusKeys(state).map((key) => t(key)).join(' · ')}</span>}
          action={reenable ? (
            <Button
              size="sm"
              loading={busy}
              onClick={() => { void turnOn(); }}
              data-telemetry-reenable=""
            >
              {t('telemetrySettings.reenablePlugin')}
            </Button>
          ) : undefined}
          menu={(
            <DropdownMenuItem asChild>
              <a href={PRIVACY_DOCS_URL} target="_blank" rel="noopener noreferrer" data-telemetry-notice="">
                {t('telemetrySettings.learnMore')}<ExternalLink className="ml-auto size-3" aria-hidden />
              </a>
            </DropdownMenuItem>
          )}
          menuLabel={t('telemetrySettings.more')}
        />
      </ProviderSection>
      {error && <p role="alert" className="m-0 px-1 text-kit-small text-kit-destructive">{error}</p>}
    </div>
  );
}
