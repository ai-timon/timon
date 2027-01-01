'use client';

/**
 * "Use" tab: either the value goes into the agent's environment, or Timon
 * makes the call in the agent's place, to the hosts listed here only, and the
 * agent never sees the value. Brokered use starts from a template; the raw
 * JSON is the advanced mode.
 */
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/kit/actions/button';
import { Input } from '@/components/kit/actions/input';
import { Radio } from '@/components/kit/actions/radio';
import { Textarea } from '@/components/kit/actions/textarea';
import { t } from '@/lib/i18n';
import {
  BROKER_PRESETS,
  BROKER_PRESET_HINT_KEYS,
  BROKER_PRESET_LABEL_KEYS,
  MODE_HINT_KEYS,
  MODE_LABEL_KEYS,
  SECRET_MODES,
  buildUsagePayload,
  groupMode,
  leaveAdvanced,
  primaryRow,
  setUsageMode,
  setUsagePreset,
  usageErrorKey,
  usageFromSecret,
  type BrokerPreset,
  type SecretGroup,
  type SecretMode,
  type UsageEditor,
} from '@/lib/secrets';
import { saveUsage } from './api';
import type { useRun } from './use-run';
import { NativeSelect } from '@/components/settings/native-select';

export function UsageTab({ group, run }: { group: SecretGroup; run: ReturnType<typeof useRun> }): React.ReactElement {
  const stored = primaryRow(group) ?? group.rows[0]!;
  const initial = useMemo(() => usageFromSecret(stored), [stored]);
  const [usage, setUsage] = useState<UsageEditor>(initial);
  // What the daemon holds changed (after a save, or a reload): the form follows it.
  useEffect(() => setUsage(initial), [initial]);

  const dirty = JSON.stringify(usage) !== JSON.stringify(initial);
  const errorKey = usageErrorKey(usage);

  async function save(): Promise<void> {
    if (errorKey) {
      toast.error(t(errorKey));
      return;
    }
    const payload = buildUsagePayload(usage);
    await run.run(async () => {
      for (const row of group.rows) await saveUsage(row.id, payload);
    }, t('secretsPage.saved'));
  }

  return (
    <div className="flex min-w-0 flex-col gap-5 px-4 py-3">
      <Radio
        label={<span className="sr-only">{t('secretsPage.vault.field.usage')}</span>}
        value={usage.mode}
        onValueChange={(mode) => setUsage(setUsageMode(usage, mode as SecretMode, { mode: groupMode(group) }))}
        options={SECRET_MODES.map((mode) => ({ value: mode, label: t(MODE_LABEL_KEYS[mode]), help: t(MODE_HINT_KEYS[mode]) }))}
      />

      {usage.mode === 'inject' ? (
        <p className="m-0 text-kit-small text-kit-muted-foreground">
          {t('secretsPage.usage.variable')}{' '}
          {/* code-font: an environment variable name */}
          <span className="break-all font-mono text-kit-foreground">{group.name}</span>
        </p>
      ) : (
        <BrokerFields usage={usage} onChange={setUsage} />
      )}

      {dirty ? (
        <div className="flex items-center justify-end gap-2">
          <Button size="sm" variant="ghost" disabled={run.busy} onClick={() => setUsage(initial)}>{t('common.cancel')}</Button>
          <Button size="sm" variant="primary" loading={run.busy} onClick={() => void save()}>{t('common.save')}</Button>
        </div>
      ) : null}
    </div>
  );
}

function BrokerFields({ usage, onChange }: { usage: UsageEditor; onChange: (next: UsageEditor) => void }): React.ReactElement {
  if (!usage.brokerSpecKnown) {
    // The list didn't return the stored spec; showing empty inputs would invite
    // the operator to overwrite a host allowlist they can't see.
    return (
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="min-w-0 text-kit-small text-kit-muted-foreground">{t('secretsPage.brokerSpecKept')}</span>
        <Button size="sm" onClick={() => onChange({ ...usage, brokerSpecKnown: true })}>{t('secretsPage.brokerSpecEdit')}</Button>
      </div>
    );
  }
  const advanced = usage.brokerPreset === 'advanced';
  const errorKey = usageErrorKey(usage);
  return (
    <div className="flex min-w-0 flex-col gap-4">
      {advanced ? (
        <Textarea
          label={t('secretsPage.field.brokerJson')}
          help={t('secretsPage.brokerPresetHint.advanced')}
          rows={10}
          value={usage.brokerJson}
          // code-font: the broker's JSON specification
          className="font-mono text-kit-small"
          onChange={(e) => onChange({ ...usage, brokerJson: e.target.value })}
        />
      ) : (
        <>
          <NativeSelect
            label={t('secretsPage.field.brokerPreset')}
            help={t(BROKER_PRESET_HINT_KEYS[usage.brokerPreset])}
            value={usage.brokerPreset}
            onChange={(e) => onChange(setUsagePreset(usage, e.target.value as BrokerPreset))}
          >
            {BROKER_PRESETS.map((preset) => <option key={preset} value={preset}>{t(BROKER_PRESET_LABEL_KEYS[preset])}</option>)}
          </NativeSelect>

          <Textarea
            label={t('secretsPage.field.brokerHosts')}
            help={t('secretsPage.field.brokerHostsHint')}
            value={usage.brokerHosts}
            placeholder="api.github.com" // i18n-exempt: sample host name
            // code-font: host names
            className="font-mono text-kit-small"
            onChange={(e) => onChange({ ...usage, brokerHosts: e.target.value })}
          />

          {usage.brokerPreset === 'header' ? (
            <Input
              label={t('secretsPage.field.brokerHeader')}
              value={usage.brokerHeaderName}
              placeholder="X-Api-Key" // i18n-exempt: HTTP header name
              // code-font: an HTTP header name
              className="font-mono"
              onChange={(e) => onChange({ ...usage, brokerHeaderName: e.target.value })}
            />
          ) : null}
        </>
      )}

      <Button variant="ghost" size="sm" className="self-start" onClick={() => onChange(advanced ? leaveAdvanced(usage) : setUsagePreset(usage, 'advanced'))}>
        {t(advanced ? 'secretsPage.brokerSimple' : 'secretsPage.brokerAdvanced')}
      </Button>

      {errorKey ? <p className="m-0 text-kit-small text-kit-destructive">{t(errorKey)}</p> : null}
    </div>
  );
}
