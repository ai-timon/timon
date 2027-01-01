'use client';

/** Three memory ceilings set at once, from the memory of the machine. */
import { useContext, useState, type ReactElement } from 'react';
import { PillTabs } from '@/components/kit/actions/pill-tabs';
import { SettingsRow } from '@/components/kit/display/settings-row';
import { useKeyRows } from '@/components/settings/settings-key-rows';
import { NativeSettingsContext, type ResourceMemoryInfo } from '@/lib/plugin-host/settings-graft';
import { t } from '@/lib/i18n';
import { formatNumber } from '@/lib/intl';

/** `null` from a daemon that measures nothing: there is then no preset to offer. */
export function useResourceMemory(): ResourceMemoryInfo | null {
  return useContext(NativeSettingsContext)?.resourceMemory ?? null;
}

export function ResourceMemoryPresetRow(): ReactElement | null {
  const settings = useContext(NativeSettingsContext);
  const { rows } = useKeyRows();
  const [saving, setSaving] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  if (!settings?.resourceMemory) return null;
  const { resourceMemory: { detectedRamGb, presets }, refresh } = settings;

  // The daemon keeps the three ceilings, not the choice they came from.
  const now = (key: string): number => Number(rows.get(key)?.value);
  const chosen = presets.find((preset) => preset.missionGb === now('TIMON_MISSION_MEM_MAX_GB')
    && preset.dayGb === now('TIMON_DAY_MEM_MAX_GB') && preset.nightGb === now('TIMON_NIGHT_MEM_MAX_GB'));

  async function apply(ramGb: number) {
    setSaving(ramGb);
    setFailed(false);
    try {
      const response = await fetch('/api/ui/settings/resource-memory-preset', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ramGb }),
      });
      if (!response.ok) throw new Error('Preset request failed');
      if (!await refresh()) throw new Error('Settings refresh failed');
    } catch {
      setFailed(true);
    } finally {
      setSaving(null);
    }
  }

  return (
    <SettingsRow
      variant="segmented"
      title={t('settingsPages.capacity.memoryPreset')}
      description={t('settingsPages.capacity.detected', { ram: formatNumber(detectedRamGb, { maximumFractionDigits: 1 }) })}
      hint={t('resourceMemory.help')}
      error={failed ? t('resourceMemory.error') : undefined}
      aria-busy={saving !== null}
      control={({ disabled: _never, ...p }) => (
        <PillTabs {...p} size="xs" aria-label={t('settingsPages.capacity.memoryPreset')} aria-disabled={saving !== null || undefined}
          value={String(saving ?? chosen?.ramGb ?? '')}
          options={presets.map(({ ramGb }) => ({ value: String(ramGb), label: formatNumber(ramGb) }))}
          onValueChange={(ramGb) => void apply(Number(ramGb))} />
      )}
    />
  );
}
