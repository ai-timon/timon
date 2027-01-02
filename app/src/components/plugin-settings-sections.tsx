'use client';

import { useCallback, useEffect, useState, type ReactElement } from 'react';
import { toast } from 'sonner';
import { Input } from '@/components/kit/actions/input';
import { Switch } from '@/components/kit/actions/switch';
import { SettingsRow } from '@/components/kit/display/settings-row';
import { SettingsSection } from '@/components/kit/settings/settings-section';
import { PluginWebhooksPane } from '@/components/plugin-webhooks-pane';
import { PluginBoundary } from '@/lib/plugin-host/plugin-boundary';
import { t } from '@/lib/i18n';
import { splitSettingLabel } from '@/lib/plugin-gallery';

type PluginSetting = {
  key: string;
  type: 'string' | 'number' | 'boolean' | 'secret';
  label: string;
  default?: string | number | boolean;
  value?: unknown;
  configured: boolean;
};

const INPUT_TYPE = { string: 'text', number: 'number', secret: 'password' } as const;

function PluginSettingRow({ setting, saving, onSave }: {
  setting: PluginSetting;
  saving: boolean;
  onSave: (value: string | number | boolean) => Promise<boolean>;
}): ReactElement {
  const { title, detail } = splitSettingLabel(setting.label);
  const stored = String(setting.value ?? setting.default ?? '');
  const [draft, setDraft] = useState<string | null>(null);
  const common = { title, description: detail ?? undefined, hint: setting.key, 'data-setting': setting.key };
  const { type } = setting;
  if (type === 'boolean') {
    return <SettingsRow {...common} variant="switch" control={(p) => (
      <Switch {...p} disabled={saving} checked={Boolean(setting.value ?? setting.default)} onCheckedChange={(checked) => void onSave(checked)} />
    )} />;
  }
  /** On leaving the field, or on Enter. Only a text may be emptied: an empty key or number is no value. */
  const commit = async (): Promise<void> => {
    if (draft === null || saving) return;
    if (draft === stored || (draft.trim() === '' && type !== 'string')) { setDraft(null); return; }
    if (await onSave(type === 'number' ? Number(draft) : draft)) setDraft(null);
  };
  return (
    <SettingsRow {...common} variant={type === 'number' ? 'field' : 'select'} control={(p) => (
      <div className={type === 'number' ? 'w-28' : 'w-56 max-w-full'}>
        <Input
          {...p}
          size="sm"
          type={INPUT_TYPE[type]}
          step={type === 'number' ? 'any' : undefined}
          autoComplete={type === 'secret' ? 'new-password' : 'off'}
          disabled={saving}
          value={draft ?? stored}
          placeholder={type === 'secret' && setting.configured ? t('settingsPage.secretConfigured') : undefined}
          className={type === 'number' ? 'tabular-nums' : undefined}
          onChange={(event) => setDraft(event.target.value)}
          onBlur={() => void commit()}
          onKeyDown={(event) => { if (event.key === 'Enter') void commit(); }}
        />
      </div>
    )} />
  );
}

function PluginSettingsForm({ pluginId }: { pluginId: string }): ReactElement | null {
  const [settings, setSettings] = useState<PluginSetting[]>([]);
  const [saving, setSaving] = useState<string | null>(null);

  useEffect(() => {
    void fetch(`/api/ui/plugins/${encodeURIComponent(pluginId)}/settings`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((v: { settings?: PluginSetting[] }) => setSettings(v.settings ?? []));
  }, [pluginId]);

  const save = useCallback(async (setting: PluginSetting, value: string | number | boolean): Promise<boolean> => {
    setSaving(setting.key);
    const response = await fetch(`/api/ui/plugins/${encodeURIComponent(pluginId)}/settings`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ key: setting.key, value }),
    }).catch(() => null);
    setSaving(null);
    if (!response?.ok) {
      toast.error(t('settingsPage.saveError'));
      return false;
    }
    toast.success(t('settingsPage.saved'));
    setSettings((all) => all.map((row) => (
      row.key === setting.key
        ? { ...row, configured: true, value: setting.type === 'secret' ? '' : value }
        : row
    )));
    return true;
  }, [pluginId]);

  if (settings.length === 0) return null;
  return (
    <SettingsSection>
      {settings.map((setting) => (
        <PluginSettingRow key={`${pluginId}/${setting.key}`} setting={setting} saving={saving === setting.key} onSave={(value) => save(setting, value)} />
      ))}
    </SettingsSection>
  );
}

/** Auto form for a plugin that declared `timon.settings` or `timon.webhooks` without occupying `settings.section`. */
export function PluginSettingsPane({ pluginId }: { pluginId: string }): ReactElement {
  return (
    <PluginBoundary pluginId={pluginId}>
      <div className="flex flex-col gap-5">
        <PluginSettingsForm pluginId={pluginId} />
        <PluginWebhooksPane pluginId={pluginId} className="" />
      </div>
    </PluginBoundary>
  );
}
