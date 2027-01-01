'use client';

/**
 * Fallback pane of the Models settings (the "Auto switch" tab).
 *
 * It replaces the two free-text rows that used to ask for the fallback
 * backend and its exact model slug by hand — a pair written from memory that
 * broke as soon as a provider renamed a slug. The control now shows the
 * current pair (logo, model, backend) and opens the composer's own model menu;
 * a pick writes BOTH `TIMON_FALLBACK_BACKEND` and `TIMON_FALLBACK_MODEL` so the
 * pair can never disagree.
 *
 * The on/off switch and the two cooldowns stay ordinary settings rows: they
 * are single values, no pairing to protect.
 */

import { useCallback, useContext, useEffect, useMemo, useState, type ReactElement } from 'react';
import { toast } from 'sonner';
import { ChevronDown, RotateCcw, X } from 'lucide-react';

import { IconButton } from '@/components/kit/actions/icon-button';
import { Select } from '@/components/kit/actions/select';
import { SettingsRow as Row } from '@/components/kit/display/settings-row';
import { SettingsSection } from '@/components/kit/settings/settings-section';
import { KIT_DISABLED, KIT_FIELD_FILL, KIT_FOCUS } from '@/components/kit/states';
import { BrandMark } from '@/components/brand-mark';
import { LlmMenu } from '@/components/chat/llm-menu';
import { SettingsRow, type Setting } from '@/components/settings/settings-row';
import { KEY_POOL, ModelPoolSettings } from '@/components/model-pool-settings';
import { AccountStateBadge } from '@/components/account-state-badge';
import { accountStateLabel, backendLabel, useBackendCatalog, type BackendName } from '@/lib/backends';
import { NativeSettingsContext } from '@/lib/plugin-host/settings-graft';
import { setSettingsDraft, settingsDrafts, useSettingsDrafts } from '@/lib/settings-drafts';
import { t } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { apiErrorMessage } from '@/lib/api-error';

const KEY_PREFERRED = 'TIMON_PREFERRED_BACKEND';
const KEY_ENABLED = 'TIMON_FALLBACK_ENABLED';
const KEY_BACKEND = 'TIMON_FALLBACK_BACKEND';
const KEY_MODEL = 'TIMON_FALLBACK_MODEL';
const KEY_COOLDOWN = 'TIMON_FALLBACK_COOLDOWN_MS';
const KEY_EXHAUSTED = 'TIMON_BACKEND_EXHAUSTED_COOLDOWN_MS';

export function FallbackSettings(): ReactElement {
  const { includeAdvanced, revision, refresh, highlighted } = useContext(NativeSettingsContext) ?? {};
  const [settings, setSettings] = useState<Setting[]>([]);
  // Shared with the window, whose save bar keeps what is typed here too.
  const { drafts } = useSettingsDrafts();
  const [saving, setSaving] = useState<string | null>(null);

  const load = useCallback(async () => {
    const r = await fetch('/api/ui/settings', { cache: 'no-store' });
    if (!r.ok) return false;
    const data = (await r.json()) as { settings?: Setting[] };
    setSettings(data.settings ?? []);
    return true;
  }, []);
  useEffect(() => { void load(); }, [load, revision]);

  const byKey = useMemo(() => new Map(settings.map((s) => [s.key, s])), [settings]);

  const save = useCallback(async (key: string, value: string | null) => {
    const sent = settingsDrafts()[key];
    setSaving(key);
    const r = await fetch('/api/ui/settings', {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ key, value }),
    });
    setSaving(null);
    if (!r.ok) {
      const err = (await r.json().catch(() => ({}))) as { error?: string };
      toast.error(apiErrorMessage(err, t('settingsPage.saveError')));
      return;
    }
    toast.success(value === null ? t('settingsPage.resetToDefault') : t('settingsPage.saved'));
    // The window holds the same rows: its save bar and its search read them there.
    await Promise.all([load(), refresh?.()]);
    if (settingsDrafts()[key] === sent) setSettingsDraft(key, null);
  }, [load, refresh]);

  const onDraft = useCallback((key: string, value: string) => {
    setSettingsDraft(key, value === String(byKey.get(key)?.value) ? null : value);
  }, [byKey]);

  const preferred = byKey.get(KEY_PREFERRED);
  const enabled = byKey.get(KEY_ENABLED);
  const backendRow = byKey.get(KEY_BACKEND);
  const modelRow = byKey.get(KEY_MODEL);
  const poolRow = byKey.get(KEY_POOL);
  const cooldown = byKey.get(KEY_COOLDOWN);
  const exhausted = byKey.get(KEY_EXHAUSTED);

  const backend = String(backendRow?.value ?? '');
  const model = String(modelRow?.value ?? '');
  const locked = [backendRow, modelRow].some((row) => row?.source === 'env' || row?.source === 'config');
  const lockedBy = [backendRow, modelRow].find((row) => row?.source === 'env' || row?.source === 'config')?.source ?? null;
  const overridden = !!(backendRow?.overridden || modelRow?.overridden);
  // The pool replaces the single fallback, which stays editable only where one
  // was set before and still applies.
  const showPair = !poolRow || (!String(poolRow.value ?? '') && !!backend);

  // Sequential on purpose: a failure on the first key leaves the old pair
  // whole instead of a new backend next to the previous provider's model.
  // `null` resets both keys to their defaults.
  const savePair = useCallback(async (b: string | null, m: string | null): Promise<boolean> => {
    setSaving(KEY_BACKEND);
    const put = (key: string, value: string | null) => fetch('/api/ui/settings', {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ key, value }),
    });
    try {
      const first = await put(KEY_BACKEND, b);
      const second = first.ok ? await put(KEY_MODEL, m) : null;
      if (!first.ok || !second?.ok) {
        toast.error(t('fallbackSettings.saveFailed'));
        return false;
      }
      toast.success(b === null ? t('settingsPage.resetToDefault') : t('settingsPage.saved'));
      return true;
    } catch {
      toast.error(t('fallbackSettings.saveFailed'));
      return false;
    } finally {
      setSaving(null);
      await load();
    }
  }, [load]);

  const daemonRow = (row: Setting): ReactElement => (
    <SettingsRow
      key={row.key}
      setting={row}
      draft={drafts[row.key]}
      saving={saving === row.key}
      highlighted={highlighted === row.key}
      onDraft={onDraft}
      onSave={save}
    />
  );

  return (
    <div className="flex min-w-0 flex-col gap-5">
      <p className="m-0 text-kit-ui text-kit-muted-foreground">{t('fallbackSettings.description')}</p>

      <SettingsSection>
        {preferred && <PreferredProviderRow setting={preferred} busy={saving === KEY_PREFERRED} onSave={save} />}
        {enabled && daemonRow(enabled)}
        {showPair && (
          <FallbackModelRow
            backend={backend}
            model={model}
            locked={locked}
            lockedBy={lockedBy}
            overridden={overridden}
            busy={saving === KEY_BACKEND}
            onPick={(b, m) => void savePair(b, m)}
            onClear={() => void savePair('', '')}
            onReset={() => void savePair(null, null)}
          />
        )}
        {includeAdvanced && [cooldown, exhausted].map((row) => row && daemonRow(row))}
      </SettingsSection>

      {poolRow && <ModelPoolSettings setting={poolRow} busy={saving === KEY_POOL} onSave={save} />}
    </div>
  );
}

/** The fallback pair as a settings row: the control IS the current choice,
 *  so it reads at a glance and one click opens the composer's model menu. */
function FallbackModelRow({
  backend,
  model,
  locked,
  lockedBy,
  overridden,
  busy,
  onPick,
  onClear,
  onReset,
}: {
  backend: string;
  model: string;
  locked: boolean;
  lockedBy: Setting['source'] | null;
  overridden: boolean;
  busy: boolean;
  onPick: (backend: BackendName, model: string) => void;
  onClear: () => void;
  onReset: () => void;
}): ReactElement {
  const catalog = useBackendCatalog();
  const entry = catalog.backends.find((b) => b.id === backend);
  const resolvedModel = model || entry?.defaultModel || '';
  const found = entry?.models.find((m) => m.slug === resolvedModel);
  const modelName = found ? (found.presetLabel ?? found.label) : resolvedModel;
  // An account the catalogue no longer lists reads as unavailable, not as
  // its raw instance id.
  const backendName = backendLabel(catalog, backend);

  const trigger = (
    <button
      type="button"
      disabled={locked || busy}
      aria-label={t('fallbackSettings.change')}
      className={cn('flex h-kit-button-height w-64 max-w-full items-center gap-2 rounded-kit-control px-3 text-start text-kit-small [--kit-fill:var(--kit-surface-sunken)] kit-coarse:min-h-kit-touch-target', KIT_FIELD_FILL, KIT_FOCUS, KIT_DISABLED)}
    >
      {backend ? (
        <>
          <BrandMark
            icon={found?.icon}
            brand={found?.brand}
            slug={resolvedModel || undefined}
            fallbackIcon={entry?.icon}
            fallbackBrand={entry?.brand}
            className="size-4 shrink-0"
          />
          <span className="min-w-0 flex-1 truncate">
            <span className="text-kit-foreground">{modelName || t('fallbackSettings.defaultModel')}</span>{' '}
            <span className="text-kit-muted-foreground">{model ? backendName : t('fallbackSettings.backendDefault', { backend: backendName })}</span>
          </span>
          <AccountStateBadge backend={entry} />
        </>
      ) : (
        <span className="min-w-0 flex-1 truncate text-kit-muted-foreground">{t('fallbackSettings.noneShort')}</span>
      )}
      <ChevronDown aria-hidden strokeWidth={1.75} className="size-kit-icon-size-sm shrink-0 text-kit-muted-foreground" />
    </button>
  );

  return (
    <Row
      variant="select"
      title={t('fallbackSettings.model')}
      description={<>
        {t('fallbackSettings.modelDescription')}
        {locked && <span className="block">{t(lockedBy === 'config' ? 'settingsPage.definedInConfig' : 'settingsPage.forcedByEnv')}</span>}
      </>}
      disabled={locked}
      aside={locked ? undefined : <>
        {overridden && (
          <IconButton size="sm" icon={<RotateCcw />} className="text-kit-muted-foreground" disabled={busy} title={t('settingsPage.restoreDefault')}
            aria-label={t('settingsPage.restoreDefault')} onClick={onReset} />
        )}
        {backend && (
          <IconButton size="sm" icon={<X />} className="text-kit-muted-foreground" disabled={busy} title={t('fallbackSettings.clear')}
            aria-label={t('fallbackSettings.clear')} onClick={onClear} />
        )}
      </>}
      control={() => (locked ? trigger : (
        <LlmMenu
          backend={backend}
          model={resolvedModel}
          reasoningEffort={null}
          onPick={(b, m) => onPick(b, m)}
          busy={busy}
          align="end"
          confirm={false}
        >
          {trigger}
        </LlmMenu>
      ))}
    />
  );
}

const AUTO = '__auto__';

/** The provider a blank agent, mission or chat runs on. Backend only: each
 *  provider keeps its own default model. */
function PreferredProviderRow({ setting, busy, onSave }: {
  setting: Setting;
  busy: boolean;
  onSave: (key: string, value: string | null) => void;
}): ReactElement {
  const catalog = useBackendCatalog();
  const locked = setting.source === 'env' || setting.source === 'config';
  const value = String(setting.value ?? '');
  // Accounts are a choice of subscription made per agent, never a machine-wide default.
  const providers = catalog.backends.filter((b) => !b.account);
  const known = providers.some((b) => b.id === value);
  return (
    <Row
      variant="select"
      title={t('fallbackSettings.preferred')}
      description={<>
        {t('fallbackSettings.preferredDescription')}
        {locked && <span className="block">{t(setting.source === 'config' ? 'settingsPage.definedInConfig' : 'settingsPage.forcedByEnv')}</span>}
      </>}
      disabled={locked}
      control={(props) => (
        <Select
          {...props}
          size="sm"
          disabled={props.disabled || busy}
          value={value && known ? value : AUTO}
          onValueChange={(next) => onSave(KEY_PREFERRED, next === AUTO ? null : next)}
          options={[
            { value: AUTO, label: t('fallbackSettings.preferredAuto') },
            ...providers.map((b) => ({ value: b.id, label: [b.label, accountStateLabel(b)].filter(Boolean).join(' · '), icon: <BrandMark brand={b.brand} fallbackIcon={b.icon} className="size-4" /> })),
          ]}
        />
      )}
    />
  );
}
