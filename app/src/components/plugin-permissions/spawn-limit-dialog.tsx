'use client';

/**
 * How many missions one plugin may start: the limit every plugin shares, no
 * limit, or a number of its own. Lifting it can spend a whole subscription, so
 * that choice is confirmed on its own before anything is saved.
 */
import { useState, type ReactElement } from 'react';
import { Input, Radio } from '@/components/kit/actions';
import { Dialog } from '@/components/kit/overlays';
import { t } from '@/lib/i18n';
import { savePluginSpawnLimit, SPAWN_LIMIT_MAX, type PluginSpawnLimit } from '@/lib/plugin-permission-requests';
import { spawnWindowMinutes, type SpawnQuota } from '@/lib/plugin-spawn';

type Choice = 'shared' | 'own' | 'unlimited';

export function PluginSpawnLimitDialog({ pluginId, name, quota, sharedMax, onClose, onSaved }: {
  pluginId: string;
  name: string;
  quota: SpawnQuota;
  sharedMax: number;
  onClose: () => void;
  onSaved: () => void;
}): ReactElement {
  const { ownMax } = quota;
  const minutes = spawnWindowMinutes(quota);
  const [choice, setChoice] = useState<Choice>(ownMax === undefined ? 'shared' : ownMax === null ? 'unlimited' : 'own');
  const [missions, setMissions] = useState(String(ownMax ?? sharedMax));
  const [invalid, setInvalid] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(limit: PluginSpawnLimit): Promise<void> {
    setSaving(true);
    setError(null);
    try {
      await savePluginSpawnLimit(pluginId, limit);
      onSaved();
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('pluginPermissions.decisionError'));
      setSaving(false);
    }
  }

  function submit(): void {
    if (choice === 'shared') return void save('shared');
    if (choice === 'unlimited') {
      if (ownMax === null) return onClose();
      setError(null);
      return setConfirming(true);
    }
    const limit = /^\d+$/.test(missions.trim()) ? Number(missions) : NaN;
    if (!(limit <= SPAWN_LIMIT_MAX)) return setInvalid(true);
    void save(limit);
  }

  return (
    <>
      <Dialog
        variant="form" open={!confirming} busy={saving} initialFocus="input:checked"
        onOpenChange={(open) => { if (!open) onClose(); }}
        title={t('pluginPermissions.spawnLimitTitle')} description={t('pluginPermissions.spawnLimitDescription', { plugin: name })}
        action={t('pluginPermissions.spawnLimitSave')} onAction={submit} error={error}
      >
        <Radio
          label={t('pluginPermissions.spawnLimitChoice')} value={choice}
          onValueChange={(value) => { setChoice(value as Choice); setInvalid(false); }}
          options={[
            { value: 'shared', label: t('pluginPermissions.spawnLimitShared'), help: t('pluginPermissions.spawnLimitSharedHelp', { max: sharedMax, minutes }) },
            { value: 'unlimited', label: t('pluginPermissions.spawnLimitUnlimited') },
            // Last, so that its field below the list sits right under it.
            { value: 'own', label: t('pluginPermissions.spawnLimitOwn') },
          ]}
        />
        {choice === 'own' && (
          <Input
            label={t('pluginPermissions.spawnLimitOwnField', { minutes })} help={t('pluginPermissions.spawnLimitOwnHelp')}
            error={invalid ? t('pluginPermissions.spawnLimitInvalid', { max: SPAWN_LIMIT_MAX }) : undefined}
            inputMode="numeric" autoComplete="off" value={missions}
            onChange={(event) => { setMissions(event.target.value); setInvalid(false); }}
          />
        )}
      </Dialog>
      <Dialog
        variant="alert" open={confirming} busy={saving}
        onOpenChange={(open) => { if (!open) { setConfirming(false); setError(null); } }}
        title={t('pluginPermissions.spawnLimitConfirmTitle', { plugin: name })} description={t('pluginPermissions.spawnLimitConfirm')}
        action={t('pluginPermissions.spawnLimitConfirmAction')} onAction={() => void save('unlimited')} error={error}
      />
    </>
  );
}
