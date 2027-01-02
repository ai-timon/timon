'use client';

/**
 * The settings of the daemon, placed one by one by a page that knows them:
 * what it draws in its own way (a number in a readable unit, a day and a night
 * side by side), and what it folds away. A page names its keys; the rows the
 * daemon did not send, or that this account does not see, are not there.
 */
import { createContext, useContext, useEffect, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { RotateCcw } from 'lucide-react';
import { IconButton } from '@/components/kit/actions/icon-button';
import { Select, type SelectOption } from '@/components/kit/actions/select';
import { Switch } from '@/components/kit/actions/switch';
import { Count } from '@/components/kit/display/count';
import { SettingsRow as Row } from '@/components/kit/display/settings-row';
import { Tooltip } from '@/components/kit/overlays/tooltip';
import { Disclosure } from '@/components/kit/settings/disclosure';
import { NumberField } from '@/components/kit/settings/number-field';
import { SettingsSection, type SettingsSectionProps } from '@/components/kit/settings/settings-section';
import { t } from '@/lib/i18n';
import { formatNumber } from '@/lib/intl';
import { settingCopy } from '@/lib/settings-copy';
import { isSettingLocked, settingLockedBy, settingRowProps, SettingsRow, type Setting } from './settings-row';

export type KeyRowsValue = {
  rows: ReadonlyMap<string, Setting>;
  drafts: Readonly<Record<string, string>>;
  saving: string | null;
  /** The row a search led to. */
  highlighted: string | null;
  onDraft: (key: string, value: string) => void;
  onSave: (key: string, value: string | null) => void;
  /** The field of this setting shows a number it refuses: an earlier draft of it must not be saved meanwhile. */
  onRefused?: (key: string, refused: boolean) => void;
};

const KeyRowsContext = createContext<KeyRowsValue | null>(null);
export const KeyRowsProvider = KeyRowsContext.Provider;

export function useKeyRows(): KeyRowsValue {
  const value = useContext(KeyRowsContext);
  if (!value) throw new Error('useKeyRows outside KeyRowsProvider');
  return value;
}

/** How a number is read and typed, when the daemon stores it otherwise. */
export type NumberShape = {
  /** How many stored units one shown unit is worth: 1000 for seconds stored in ms. */
  scale?: number;
  unit?: string;
  /** What 0 means when it is no quantity. */
  zero?: { label: string; start: number };
};

const DURATIONS = [[3_600_000, 'hours'], [60_000, 'minutes'], [1000, 'seconds']] as const;

/** A delay the daemon keeps in milliseconds, in the largest unit that leaves its default whole. */
function durationShape(setting: Setting): NumberShape | undefined {
  const usual = Number(setting.default);
  if (setting.unit !== 'ms' || !(usual > 0)) return undefined;
  const found = DURATIONS.find(([scale]) => usual % scale === 0);
  return found && { scale: found[0], unit: t(`settingsPages.unit.${found[1]}`) };
}

type Copy = { title?: string; description?: ReactNode };

/** One setting, drawn from its type. */
export function KeyRow({ id, shape, ...copy }: { id: string; shape?: NumberShape } & Copy): ReactElement | null {
  const page = useKeyRows();
  const setting = page.rows.get(id);
  if (!setting) return null;
  if (setting.type === 'int' || setting.type === 'float') {
    if (!setting.options?.length) return <NumberRow setting={setting} shape={shape ?? durationShape(setting)} {...copy} />;
  }
  return <SettingsRow setting={setting} {...copy} draft={page.drafts[id]} saving={page.saving === id} highlighted={page.highlighted === id}
    onDraft={page.onDraft} onSave={page.onSave} />;
}

/** A choice the page knows better than the daemon, which takes any text. */
export function KeySelectRow({ id, options, ...copy }: { id: string; options: readonly SelectOption[] } & Copy): ReactElement | null {
  const { rows, saving, highlighted, onSave } = useKeyRows();
  const setting = rows.get(id);
  if (!setting) return null;
  const value = String(setting.value);
  // What is stored may have left the list: it stays readable, and chosen.
  const shown = options.some((option) => option.value === value) ? options : [...options, { value, label: value }];
  return (
    <Row {...settingRowProps(setting, { ...copy, saving: saving === id, highlighted: highlighted === id, onSave, choices: shown })} variant="select"
      control={(p) => <Select {...p} size="sm" disabled={p.disabled || saving === id} className="max-w-64" value={value} options={shown} onValueChange={(next) => onSave(id, next)} />} />
  );
}

/** The switch of a setting, for a row that leads elsewhere. */
export function KeySwitch({ id, label, className }: { id: string; label: string; className?: string }): ReactElement | null {
  const { rows, saving, onSave } = useKeyRows();
  const setting = rows.get(id);
  return setting ? <Switch aria-label={label} className={className} checked={Boolean(setting.value)} disabled={isSettingLocked(setting) || saving === id}
    onCheckedChange={(checked) => onSave(id, checked ? 'true' : 'false')} /> : null;
}

function NumberRow({ setting, shape, ...copy }: { setting: Setting; shape?: NumberShape } & Copy): ReactElement {
  const { saving, highlighted, onSave } = useKeyRows();
  const [error, setError] = useState<string | null>(null);
  return (
    <Row {...settingRowProps(setting, { ...copy, saving: saving === setting.key, highlighted: highlighted === setting.key, onSave, defaultLabel: numberText(setting, Number(setting.default), shape) })}
      variant="field" error={error ?? undefined}
      control={(p) => <KeyNumber {...p} setting={setting} shape={shape} onRefusal={setError} />} />
  );
}

function unitOf(setting: Setting, shape: NumberShape | undefined): string | undefined {
  return shape?.unit ?? settingCopy(setting.key, 'unit', setting.unit) ?? undefined;
}

/** A stored value as its field writes it. */
export function numberText(setting: Setting, stored: number, shape?: NumberShape): string {
  if (shape?.zero && stored === 0) return shape.zero.label;
  const unit = unitOf(setting, shape);
  const text = formatNumber(stored / (shape?.scale ?? 1), { maximumFractionDigits: 3, useGrouping: false });
  return unit ? `${text} ${unit}` : text;
}

/** The field of a number: left, its value waits for the save bar; Enter keeps it at once. */
export function KeyNumber({ setting, shape, onRefusal, className, disabled, ...props }: {
  setting: Setting;
  shape?: NumberShape;
  onRefusal: (reason: string | null) => void;
  className?: string;
  disabled?: boolean;
  'aria-label'?: string;
  'aria-labelledby'?: string;
  'aria-describedby'?: string;
}): ReactElement {
  const { drafts, saving, onDraft, onSave, onRefused } = useKeyRows();
  const { key } = setting;
  // Gone with its page, the field no longer shows what it refused.
  useEffect(() => () => onRefused?.(key, false), [key, onRefused]);
  const scale = shape?.scale ?? 1;
  const whole = setting.type === 'int';
  const store = (shown: number): string => String(whole ? Math.round(shown * scale) : shown * scale);
  const bound = (stored: number | null | undefined): number | undefined => (stored == null ? undefined : stored / scale);
  // The field tells its value after the key: Enter is remembered until then.
  const entered = useRef(false);
  const draft = drafts[key];
  return (
    <NumberField {...props} className={className} unit={unitOf(setting, shape)} zero={shape?.zero}
      value={Number(draft ?? setting.value) / scale} min={bound(setting.min)} max={bound(setting.max)}
      integer={whole && scale === 1} step={whole ? 1 : 0.1}
      disabled={disabled || isSettingLocked(setting) || saving === key}
      onRefusal={(reason) => { if (reason) entered.current = false; onRefused?.(key, reason !== null); onRefusal(reason); }}
      onKeyDown={(event) => {
        if (event.key !== 'Enter') return;
        entered.current = true;
        queueMicrotask(() => {
          if (entered.current && draft !== undefined) onSave(key, draft);
          entered.current = false;
        });
      }}
      onValueChange={(shown) => {
        const value = store(shown);
        if (!entered.current) { onDraft(key, value); return; }
        entered.current = false;
        onSave(key, value);
      }} />
  );
}

/** Two settings that only mean something together: the day and the night, the start and the end. */
export function KeyPairRow({ title, description, ids, labels, shape, between }: {
  title: string;
  description?: ReactNode;
  ids: readonly [string, string];
  /** What each field is, for those who do not see where it stands. */
  labels: readonly [string, string];
  shape?: NumberShape;
  /** `columns`: under the headings of the section, each named above it once they no longer fit. `range`: read as a sentence. */
  between: 'columns' | 'range';
}): ReactElement | null {
  const { rows, highlighted, saving, onSave } = useKeyRows();
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const fields = ids.flatMap((id, index) => {
    const setting = rows.get(id);
    return setting ? [{ setting, label: labels[index]! }] : [];
  });
  if (fields.length === 0) return null;
  const changed = fields.filter(({ setting }) => setting.overridden && !isSettingLocked(setting));
  const locked = fields.filter(({ setting }) => isSettingLocked(setting));
  const error = fields.map(({ setting }) => errors[setting.key]).find(Boolean);
  const range = between === 'range';
  return (
    <Row variant="select" title={title} hint={fields.map(({ setting }) => setting.key).join(' · ')}
      description={description || locked.length > 0 ? <>
        {description}
        {locked.map(({ setting, label }) => <span key={setting.key} className="block">{label} · {settingLockedBy(setting)}</span>)}
      </> : undefined}
      error={error ?? undefined}
      highlighted={fields.some(({ setting }) => setting.key === highlighted)}
      aside={changed.length > 0 ? (
        <Tooltip label={t('settingsPage.defaultValue', { value: changed.map(({ setting, label }) => `${label} ${numberText(setting, Number(setting.default), shape)}`).join(' · ') })}>
          <IconButton size="sm" icon={<RotateCcw />} title="" aria-label={t('settingsPage.restoreDefault')} disabled={saving !== null}
            className="text-kit-muted-foreground" onClick={() => { for (const { setting } of changed) onSave(setting.key, null); }} />
        </Tooltip>
      ) : undefined}
      control={({ 'aria-describedby': describedBy }) => (
        <div className="flex items-end gap-2 text-kit-small text-kit-muted-foreground">
          {fields.map(({ setting, label }) => (
            <div key={setting.key} data-setting={setting.key} className={range ? 'flex items-center gap-2' : 'flex flex-col gap-1'}>
              <span aria-hidden className={range ? undefined : 'hidden ps-3 [.key-columns_&]:block [@container(max-width:359px)]:block'}>{label}</span>
              <KeyNumber setting={setting} shape={shape} aria-label={`${title} · ${label}`} aria-describedby={describedBy} className={range ? 'w-20' : 'w-24'}
                onRefusal={(reason) => setErrors((now) => ({ ...now, [setting.key]: reason }))} />
            </div>
          ))}
        </div>
      )} />
  );
}

/** A section of rows; with none of its keys on this machine, nothing. */
export function KeySection({ keys, children, ...props }: { keys: readonly string[] } & SettingsSectionProps): ReactElement | null {
  const { rows } = useKeyRows();
  if (!keys.some((key) => rows.has(key))) return null;
  return <SettingsSection {...props}>{children ?? keys.map((key) => <KeyRow key={key} id={key} />)}</SettingsSection>;
}

/** What few people need, folded at the end of a page, and opened by the search that leads into it. */
export function TechnicalRows({ keys, children }: { keys: readonly string[]; children?: ReactNode }): ReactElement | null {
  const { rows, highlighted } = useKeyRows();
  const present = keys.flatMap((key) => rows.get(key) ?? []);
  const sought = highlighted !== null && keys.includes(highlighted);
  const [open, setOpen] = useState(sought);
  useEffect(() => { if (sought) setOpen(true); }, [sought]);
  if (present.length === 0) return null;
  const changed = present.filter((setting) => setting.overridden).length;
  return (
    <Disclosure className="key-columns" title={t('settingsPages.technical')} open={open || sought} onOpenChange={setOpen}
      summary={<>{changed > 0 && t('settingsPages.changed', { count: changed })}<Count value={present.length} /></>}>
      <SettingsSection>{children ?? present.map((setting) => <KeyRow key={setting.key} id={setting.key} />)}</SettingsSection>
    </Disclosure>
  );
}

/** The keys filed in the page that it does not place itself: a daemon newer than this screen, a plugin. */
export function otherKeys(rows: ReadonlyMap<string, Setting>, placed: readonly string[]): string[] {
  return [...rows.keys()].filter((key) => !placed.includes(key));
}
