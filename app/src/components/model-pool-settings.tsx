'use client';

/**
 * The model pool (`TIMON_LLM_POOL`): the connections and models Timon may move
 * work to when the planned one is unavailable. One list for all work, plus an
 * optional one per kind of work. The order only settles ties: at each launch
 * the daemon takes the usable entry of the right level with the most quota left.
 */

import { useState, type ReactElement } from 'react';
import { ArrowDown, ArrowUp, Plus, X } from 'lucide-react';

import { Button } from '@/components/kit/actions/button';
import { IconButton } from '@/components/kit/actions/icon-button';
import { Select } from '@/components/kit/actions/select';
import { SettingsRow } from '@/components/kit/display/settings-row';
import { SettingsSection } from '@/components/kit/settings/settings-section';
import { BrandMark } from '@/components/brand-mark';
import { LlmMenu } from '@/components/chat/llm-menu';
import { AccountStateBadge } from '@/components/account-state-badge';
import type { Setting } from '@/components/settings/settings-row';
import { backendLabel, useBackendCatalog } from '@/lib/backends';
import { t } from '@/lib/i18n';
import {
  POOL_LEVELS, POOL_SCOPES, parsePool, serializePool,
  type PoolEntry, type PoolLevel, type PoolScope,
} from '@/lib/model-pool';

export const KEY_POOL = 'TIMON_LLM_POOL';

export function ModelPoolSettings({ setting, busy, onSave }: {
  setting: Setting;
  busy: boolean;
  onSave: (key: string, value: string | null) => void;
}): ReactElement {
  const catalog = useBackendCatalog();
  const [scope, setScope] = useState<PoolScope>('default');
  const pool = parsePool(String(setting.value ?? ''));
  const entries = pool[scope] ?? [];
  const locked = setting.source === 'env' || setting.source === 'config';
  const frozen = locked || busy;

  const write = (next: PoolEntry[]): void => onSave(KEY_POOL, serializePool({ ...pool, [scope]: next }));
  const add = (backend: string, model: string): void => {
    if (entries.some((e) => e.backend === backend && e.model === model)) return;
    const found = catalog.backends.find((b) => b.id === backend);
    const tier = found?.models.find((m) => m.slug === model)?.tier;
    // A provider's default model with no declared level is its large one.
    const level: PoolLevel = tier ?? (model === found?.defaultModel ? 'flagship' : 'mid');
    write([...entries, { backend, model, level }]);
  };
  const move = (index: number, by: -1 | 1): void => {
    const next = [...entries];
    [next[index], next[index + by]] = [next[index + by]!, next[index]!];
    write(next);
  };

  return (
    <section className="flex min-w-0 flex-col gap-2" aria-label={t('modelPool.title')}>
      <SettingsSection title={t('modelPool.title')}>
        <SettingsRow
          variant="select"
          title={t('modelPool.scope')}
          description={<>
            {t('modelPool.description')}
            {locked && <span className="block">{t(setting.source === 'config' ? 'settingsPage.definedInConfig' : 'settingsPage.forcedByEnv')}</span>}
          </>}
          control={(props) => (
            <Select {...props} size="sm" value={scope} onValueChange={(v) => setScope(v as PoolScope)}
              options={POOL_SCOPES.map((s) => ({ value: s, label: t(`modelPool.scopes.${s}`) }))} />
          )}
        />
      </SettingsSection>

      <div className="rounded-kit-card bg-kit-surface-1 p-1">
        {entries.length === 0 && (
          <p className="m-0 px-4 py-3 text-kit-ui text-kit-muted-foreground">
            {scope === 'default' ? t('modelPool.empty') : t('modelPool.inherits')}
          </p>
        )}
        <ol className="m-0 flex list-none flex-col p-0">
          {entries.map((entry, index) => {
            const backend = catalog.backends.find((b) => b.id === entry.backend);
            const model = backend?.models.find((m) => m.slug === entry.model);
            const name = model ? (model.presetLabel ?? model.label) : entry.model || t('fallbackSettings.defaultModel');
            return (
              <li key={`${entry.backend} ${entry.model}`} className="flex flex-wrap items-center gap-2 min-h-12 px-4 py-2 sm:flex-nowrap">
                <BrandMark
                  icon={model?.icon}
                  brand={model?.brand}
                  slug={entry.model || undefined}
                  fallbackIcon={backend?.icon}
                  fallbackBrand={backend?.brand}
                  className="size-4 shrink-0"
                />
                {/* Narrow: the name keeps its line, the controls go under it. */}
                <span className="min-w-0 flex-1 basis-[calc(100%-2rem)] sm:basis-0">
                  {/* The badge belongs to the name: beside the controls, it would shift them on its row only. */}
                  <span className="flex items-center gap-2">
                    <span className="truncate text-kit-ui font-semibold text-kit-foreground">{name}</span>
                    <AccountStateBadge backend={backend} />
                  </span>
                  <span className="block truncate text-kit-small text-kit-muted-foreground">
                    {backend ? backendLabel(catalog, entry.backend) : t('modelPool.gone')}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-2 pl-6 sm:pl-0">
                  <Select
                    size="sm"
                    value={entry.level}
                    disabled={frozen}
                    aria-label={t('modelPool.levelOf', { model: name })}
                    onValueChange={(v) => write(entries.map((e, i) => (i === index ? { ...e, level: v as PoolLevel } : e)))}
                    options={POOL_LEVELS.map((l) => ({ value: l, label: t(`modelPool.levels.${l}`) }))}
                  />
                  <span className="flex shrink-0">
                    <IconAction label={t('modelPool.up', { model: name })} disabled={frozen || index === 0} onClick={() => move(index, -1)}>
                      <ArrowUp className="size-3.5" aria-hidden />
                    </IconAction>
                    <IconAction label={t('modelPool.down', { model: name })} disabled={frozen || index === entries.length - 1} onClick={() => move(index, 1)}>
                      <ArrowDown className="size-3.5" aria-hidden />
                    </IconAction>
                    <IconAction label={t('modelPool.remove', { model: name })} disabled={frozen} onClick={() => write(entries.filter((_, i) => i !== index))}>
                      <X className="size-3.5" aria-hidden />
                    </IconAction>
                  </span>
                </span>
              </li>
            );
          })}
        </ol>
        {!locked && (
          <LlmMenu backend="" model="" reasoningEffort={null} onPick={(b, m) => add(b, m)} busy={busy} confirm={false}>
            <Button variant="ghost" size="sm" disabled={busy} icon={<Plus />}>{t('modelPool.add')}</Button>
          </LlmMenu>
        )}
      </div>
    </section>
  );
}

function IconAction({ label, disabled, onClick, children }: {
  label: string;
  disabled: boolean;
  onClick: () => void;
  children: ReactElement;
}): ReactElement {
  return (
    <IconButton size="sm" icon={children} className="text-kit-muted-foreground" title={label} aria-label={label} disabled={disabled} onClick={onClick} />
  );
}
