'use client';

import type { ReactElement, ReactNode } from 'react';
import { RotateCcw } from 'lucide-react';
import { reportDirectoryPick, useDirectoryPicker } from '@/components/directory-browser';
import { Button } from '@/components/kit/actions/button';
import { IconButton } from '@/components/kit/actions/icon-button';
import { Input } from '@/components/kit/actions/input';
import { PillTabs } from '@/components/kit/actions/pill-tabs';
import { Select } from '@/components/kit/actions/select';
import { Switch } from '@/components/kit/actions/switch';
import { SettingsRow as Row } from '@/components/kit/display/settings-row';
import { Tooltip } from '@/components/kit/overlays/tooltip';
import { t } from '@/lib/i18n';
import { settingCopy } from '@/lib/settings-copy';

export type Setting = {
  key: string;
  type: 'bool' | 'int' | 'float' | 'string';
  group: string;
  label: string;
  description: string | null;
  unit: string | null;
  advanced: boolean;
  value: boolean | number | string;
  default: boolean | number | string;
  source: 'env' | 'config' | 'db' | 'default';
  overridden: boolean;
  /** Bundled plugin the setting belongs to (catalog id), if any. */
  owner?: string | null;
  /** `directory`: a folder path, pickable with the OS dialog on desktop. */
  input?: 'directory' | null;
  options?: string[];
  /** Inclusive bounds of a numeric setting; the daemon refuses a value outside them. */
  min?: number | null;
  max?: number | null;
};

/** More choices than this no longer fit beside their label as segments. */
const SEGMENTS_MAX = 4;

/** Inline sentence for a numeric draft outside the setting's bounds, null when
 *  it fits (or is not a number yet: the daemon names a type error itself). */
export function settingRangeError(setting: Setting, draft: string): string | null {
  if (setting.type !== 'int' && setting.type !== 'float') return null;
  const value = Number(draft);
  if (draft.trim() === '' || !Number.isFinite(value)) return null;
  const min = setting.min ?? null;
  const max = setting.max ?? null;
  if (min !== null && max !== null) return value < min || value > max ? t('settingsPage.outOfRange', { min, max }) : null;
  if (min !== null && value < min) return t('settingsPage.belowMin', { min });
  if (max !== null && value > max) return t('settingsPage.aboveMax', { max });
  return null;
}

/**
 * One setting of the daemon. A switch and a choice apply at once; what is typed
 * waits as a draft for the window's save bar, or for Enter in the field.
 */
export function SettingsRow({
  setting,
  draft,
  saving,
  highlighted,
  title,
  description,
  onDraft,
  onSave,
}: {
  setting: Setting;
  draft: string | undefined;
  saving: boolean;
  /** The row a search led to. */
  highlighted?: boolean;
  /** Instead of the setting's own copy, for a page that names it in its own words. */
  title?: string;
  description?: ReactNode;
  onDraft: (key: string, value: string) => void;
  onSave: (key: string, value: string | null) => void;
}): ReactElement {
  const label = title ?? settingCopy(setting.key, 'label', setting.label);
  const unit = settingCopy(setting.key, 'unit', setting.unit);
  const locked = isSettingLocked(setting);
  const choices = setting.options?.map((id) => ({ value: id, label: settingCopy(setting.key, `options.${id}`, id) }));
  const current = draft ?? String(setting.value);
  const dirty = draft !== undefined && draft !== String(setting.value);
  const rangeError = dirty ? settingRangeError(setting, current) : null;
  // The folder is read by the active machine's daemon: the OS dialog on this
  // computer's own daemon, its folder browser anywhere else (TIM-0136).
  const isDirectory = setting.input === 'directory';
  const directoryPicker = useDirectoryPicker();
  const browse = async () => {
    const picked = await directoryPicker.pick(current);
    if (picked.status === 'chosen') void onSave(setting.key, picked.path);
    else reportDirectoryPick(picked);
  };

  const common = settingRowProps(setting, { saving, highlighted, onSave, unit, choices, title, description });

  if (choices?.length) {
    const value = String(setting.value);
    const choose = (id: string) => void onSave(setting.key, id);
    return choices.length > SEGMENTS_MAX
      ? <Row {...common} variant="select" control={(p) => <Select {...p} disabled={p.disabled || saving} size="sm" options={choices} value={value} onValueChange={choose} />} />
      : <Row {...common} variant="segmented" control={({ disabled, ...p }) => (
        <PillTabs {...p} aria-label={label} aria-disabled={disabled || saving || undefined} size="xs" options={choices} value={value} onValueChange={choose} />
      )} />;
  }
  if (setting.type === 'bool') {
    return <Row {...common} variant="switch" control={(p) => (
      <Switch {...p} disabled={p.disabled || saving} checked={Boolean(setting.value)}
        onCheckedChange={(checked) => void onSave(setting.key, checked ? 'true' : 'false')} />
    )} />;
  }
  const text = setting.type === 'string';
  return (
    <Row {...common} variant={isDirectory ? 'stacked' : text ? 'select' : 'field'} error={rangeError ?? undefined}
      control={(p) => (
        <div className="flex min-w-0 items-center gap-2">
          <div className={isDirectory ? 'min-w-0 flex-1' : text ? 'w-56 max-w-full' : 'w-28'}>
            <Input
              {...p}
              size="sm"
              type={text ? 'text' : 'number'}
              step={setting.type === 'float' ? 'any' : undefined}
              min={text ? undefined : setting.min ?? undefined}
              max={text ? undefined : setting.max ?? undefined}
              value={current}
              aria-invalid={rangeError !== null || undefined}
              className={text ? undefined : 'tabular-nums'}
              onChange={(event) => onDraft(setting.key, event.target.value)}
              onKeyDown={(event) => { if (event.key === 'Enter' && dirty && !rangeError && !saving) void onSave(setting.key, current); }}
            />
          </div>
          {unit && <span className="shrink-0 text-kit-small text-kit-muted-foreground">{unit}</span>}
          {isDirectory && !locked && <Button size="sm" disabled={saving} onClick={() => void browse()}>{t('setupPage.browse')}</Button>}
          {isDirectory && directoryPicker.dialog}
        </div>
      )} />
  );
}

/** A value the environment or the configuration file decides is read here, not changed. */
export function isSettingLocked(setting: Setting): boolean {
  return setting.source === 'env' || setting.source === 'config';
}

export function settingLockedBy(setting: Setting): string {
  return t(setting.source === 'config' ? 'settingsPage.definedInConfig' : 'settingsPage.forcedByEnv');
}

/** What the row of a setting says and offers around its control, whatever the control. */
export function settingRowProps(setting: Setting, { saving, highlighted, onSave, unit = null, choices, title, description, defaultLabel }: {
  saving: boolean;
  highlighted?: boolean;
  onSave: (key: string, value: string | null) => void;
  unit?: string | null;
  choices?: readonly { value: string; label: string }[];
  /** Instead of the setting's own copy, for a page that names it in its own words. */
  title?: string;
  description?: ReactNode;
  /** The default as the control writes it. */
  defaultLabel?: string;
}) {
  const locked = isSettingLocked(setting);
  const copy = description ?? settingCopy(setting.key, 'description', setting.description);
  return {
    title: title ?? settingCopy(setting.key, 'label', setting.label),
    // The setting's key, one hover away; the search finds it too.
    hint: setting.key,
    description: copy || locked ? <>
      {copy}
      {locked && <span className="block">{settingLockedBy(setting)}</span>}
    </> : undefined,
    disabled: locked,
    highlighted,
    'data-setting': setting.key,
    aside: setting.overridden && !locked ? (
      // What a switch goes back to is the side it is not on.
      <Tooltip label={setting.type === 'bool' ? t('settingsPage.restoreDefault') : t('settingsPage.defaultValue', { value: defaultLabel ?? defaultText(setting, unit, choices) })}>
        <IconButton size="sm" icon={<RotateCcw />} title="" aria-label={t('settingsPage.restoreDefault')} disabled={saving}
          className="text-kit-muted-foreground" onClick={() => void onSave(setting.key, null)} />
      </Tooltip>
    ) : undefined,
  };
}

function defaultText(setting: Setting, unit: string | null, choices: readonly { value: string; label: string }[] | undefined): string {
  const value = String(setting.default);
  if (value === '') return t('settingsPage.empty');
  return choices?.find((choice) => choice.value === value)?.label ?? (unit ? `${value} ${unit}` : value);
}
