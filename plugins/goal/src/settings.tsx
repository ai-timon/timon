/** Settings → Goal: when a goal stops, when it changes provider, and who checks it. */
import { createElement, useCallback, useEffect, useRef, useState, type ReactElement } from 'react';
import { Button, KitSettingsRow } from '@timon/ui';
import { actingUser, ModelPickerPopover, NumberField, SettingsSection, toast, useMe, type ClientContext } from '@timon/system';
import { t } from './strings.js';

type Settings = ClientContext['settings'];
type Values = { maxHours: number; maxTurns: number; stallTurns: number; switchPercent: number; judgeBackend: string; judgeModel: string };
type Key = keyof Values;

const DEFAULTS: Values = { maxHours: 4, maxTurns: 0, stallTurns: 3, switchPercent: 90, judgeBackend: '', judgeModel: '' };

/** The daemon's list, over the defaults; `null` when the answer is none. */
function read(body: unknown): Values | null {
  const rows = (body as { settings?: unknown } | null)?.settings;
  if (!Array.isArray(rows)) return null;
  const values: Record<string, string | number> = { ...DEFAULTS };
  for (const { key, value } of rows as Array<{ key: string; value?: unknown }>) {
    if (key in DEFAULTS && typeof value === typeof DEFAULTS[key as Key]) values[key] = value as string | number;
  }
  return values as Values;
}

export function GoalSettings({ settings }: { settings: Settings }): ReactElement {
  const [values, setValues] = useState<Values | null>(null);
  const [unreadable, setUnreadable] = useState(false);
  const [refused, setRefused] = useState<Partial<Record<Key, string | null>>>({});
  const me = useMe();
  const locked = actingUser(me)?.is_superadmin !== true;

  const load = useCallback(async () => {
    setUnreadable(false);
    const next = read(await settings.get().catch(() => null));
    if (next) setValues(next);
    else setUnreadable(true);
  }, [settings]);
  useEffect(() => { void load(); }, [load]);

  /** One after the other: two quick changes of one value are stored in their order. */
  const queue = useRef<Promise<void>>(Promise.resolve());
  const save = (changes: Array<Partial<Values>>): void => {
    setValues((now) => now && Object.assign({}, now, ...changes) as Values);
    queue.current = queue.current.then(async () => {
      for (const change of changes) {
        for (const [key, value] of Object.entries(change)) {
          const response = await settings.set(key, value).catch(() => null);
          if (!response?.ok) {
            toast.error(t('settings.saveError'));
            await load();
            return;
          }
        }
      }
      toast.success(t('settings.saved'));
    });
  };

  if (!values) {
    return unreadable
      ? <div role="alert" className="flex items-center gap-3 text-[13px] text-muted-foreground">{t('settings.unreadable')}<Button type="button" size="sm" variant="secondary" onClick={() => void load()}>{t('settings.retry')}</Button></div>
      : <p role="status" className="text-[13px] text-muted-foreground">{t('settings.loading')}</p>;
  }

  const number = (key: 'maxHours' | 'maxTurns' | 'stallTurns' | 'switchPercent', hint: string | undefined, bounds: object): ReactElement => (
    <KitSettingsRow
      variant="field"
      title={t(`settings.${key}`)}
      description={hint}
      disabled={locked}
      error={refused[key] ?? undefined}
      control={(props) => (
        <NumberField
          {...props}
          {...bounds}
          value={values[key]}
          onValueChange={(value) => save([{ [key]: value }])}
          onRefusal={(reason) => setRefused((now) => ({ ...now, [key]: reason }))}
        />
      )}
    />
  );
  const judge = values.judgeBackend ? { backend: values.judgeBackend, model: values.judgeModel } : null;
  return (
    <div className="flex max-w-3xl flex-col gap-6">
      {me && locked && <p className="text-[12.5px] text-muted-foreground">{t('settings.locked')}</p>}
      <SettingsSection title={t('settings.bounds')} scope={t('settings.next')}>
        {number('maxHours', t('settings.maxHoursHint'), { min: 0.25, max: 24, step: 1 })}
        {number('maxTurns', undefined, { min: 1, max: 10_000, integer: true, zero: { label: t('settings.noLimit'), start: 20 } })}
        {number('stallTurns', t('settings.stallTurnsHint'), { min: 1, max: 5, integer: true })}
      </SettingsSection>
      <SettingsSection title={t('settings.providers')}>
        {number('switchPercent', t('settings.switchPercentHint'), { min: 50, max: 95, step: 5, unit: '%' })}
        <KitSettingsRow
          variant="select"
          title={t('settings.judge')}
          description={t('settings.judgeHint')}
          disabled={locked}
          control={() => (
            <ModelPickerPopover
              value={judge}
              // The model goes first and comes back last: a goal checked between two writes never pairs a provider with another's model.
              onChange={(pick) => save([{ judgeModel: '' }, { judgeBackend: pick?.backend ?? '' }, ...(pick ? [{ judgeModel: pick.model }] : [])])}
              inherit={{ label: t('settings.judgeAuto'), hint: t('settings.judgeAutoHint') }}
              disabled={locked}
              label={t('settings.judge')}
              triggerClassName="h-kit-button-height-sm max-w-56 rounded-full bg-[color:var(--kit-fill)] px-3 [--kit-fill:var(--kit-surface-sunken)]"
            />
          )}
        />
      </SettingsSection>
    </div>
  );
}
