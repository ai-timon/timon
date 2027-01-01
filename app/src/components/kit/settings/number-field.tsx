'use client';

import { useEffect, useId, useRef, useState, type ComponentProps, type ReactElement } from 'react';
import { ChevronDown } from 'lucide-react';
import { t } from '@/lib/i18n';
import { formatNumber } from '@/lib/intl';
import { IconButton } from '../actions/icon-button';
import { fieldFill } from '../actions/input-field';
import { Select, type SelectProps } from '../actions/select';
import { cn } from '../cn';
import { Menu } from '../overlays/menu';
import { KIT_FIELD_FILL } from '../states';

export interface NumberFieldProps extends Omit<ComponentProps<'input'>, 'value' | 'defaultValue' | 'onChange' | 'type' | 'min' | 'max' | 'step' | 'size'> {
  value: number;
  onValueChange: (value: number) => void;
  /** Written inside the field: "min", "GB". */
  unit?: string;
  min?: number;
  max?: number;
  step?: number;
  /** Whole numbers only. */
  integer?: boolean;
  /** What 0 stands for when it is no quantity, such as "Unlimited", and the number offered on leaving it. */
  zero?: { label: string; start: number };
  /** `live` reports each keystroke that makes a valid number; by default on leaving the field, or on Enter. */
  commit?: 'blur' | 'live';
  /** Why the number typed is refused, or null once it is valid. Show it in the row's `error`. */
  onRefusal?: (reason: string | null) => void;
  invalid?: boolean;
  sheet?: SelectProps['sheet'];
}

const show = (value: number): string => formatNumber(value, { useGrouping: false, maximumFractionDigits: 10, numberingSystem: 'latn' });

/** Reads a number typed with a point or a comma, spaces aside. */
function parse(text: string): number | null {
  const plain = text.replace(/[\s  '’]/g, '').replace(',', '.').replace('−', '-');
  return /^[-+]?(?:\d+\.?\d*|\.\d+)$/.test(plain) ? Number(plain) : null;
}

const decimals = (value: number): number => String(value).split('.')[1]?.length ?? 0;

/** A number with its unit, at the end of a SettingsRow. */
export function NumberField({ value, onValueChange, unit, min, max, step = 1, integer, zero, commit = 'blur', onRefusal, invalid, sheet,
  className, disabled, onBlur, onKeyDown, 'aria-describedby': describedBy, ...props }: NumberFieldProps): ReactElement {
  const unitId = useId();
  const [text, setText] = useState(() => show(value));
  const [refused, setRefused] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const entering = useRef(false);
  const zeroed = !!zero && value === 0;

  // A value given from outside (a cancelled draft, a default restored) takes
  // the place of what was typed, and the row must stop saying why that was refused.
  const wasRefused = useRef(false);
  const tellRefusal = useRef(onRefusal);
  useEffect(() => { wasRefused.current = refused; tellRefusal.current = onRefusal; });
  useEffect(() => {
    setText((now) => parse(now) === value ? now : show(value));
    setRefused(false);
    if (wasRefused.current) tellRefusal.current?.(null);
  }, [value]);
  useEffect(() => {
    if (!zeroed && entering.current) { entering.current = false; input.current?.focus(); input.current?.select(); }
  }, [zeroed]);

  const refusal = (n: number | null): string | null => {
    if (n === null) return t('kitSettings.notANumber');
    if (integer && !Number.isInteger(n)) return t('kitSettings.wholeNumber');
    if (zero && n === 0) return null;
    const low = min !== undefined && n < min;
    const high = max !== undefined && n > max;
    if (!low && !high) return null;
    if (min !== undefined && max !== undefined) return t('kitSettings.between', { min: show(min), max: show(max) });
    return low ? t('kitSettings.atLeast', { min: show(min!) }) : t('kitSettings.atMost', { max: show(max!) });
  };
  const judge = (n: number | null): boolean => {
    const reason = refusal(n);
    setRefused(reason !== null);
    onRefusal?.(reason);
    return reason === null;
  };
  const send = (n: number) => { if (n !== value) onValueChange(n); };
  const settle = () => {
    const n = parse(text);
    if (judge(n)) { setText(show(n!)); send(n!); }
    // With nowhere to say why, the field goes back to the value it holds.
    else if (!onRefusal) { setRefused(false); setText(show(value)); }
  };

  if (zeroed) {
    return <Select id={props.id} size="sm" disabled={disabled} sheet={sheet} className={cn('min-w-32 max-w-56', className)} value="zero"
      aria-label={props['aria-label']} aria-labelledby={props['aria-labelledby']} aria-describedby={describedBy}
      options={[{ value: 'zero', label: zero.label }, { value: 'custom', label: t('kitSettings.custom') }]}
      onValueChange={() => { entering.current = true; onValueChange(zero.start); }} />;
  }
  const wrong = invalid || refused;
  return (
    <label className={cn('flex h-kit-button-height-sm w-32 max-w-full items-center gap-1 rounded-kit-control px-3 text-kit-ui kit-coarse:min-h-kit-touch-target',
      'has-[input:focus-visible]:outline has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-kit-ring',
      KIT_FIELD_FILL, fieldFill(wrong || undefined), zero && 'pe-0.5', disabled && 'cursor-not-allowed opacity-kit-disabled', className)}>
      <input {...props} ref={input} type="text" inputMode={integer && (min ?? 0) >= 0 ? 'numeric' : 'decimal'} autoComplete="off"
        role="spinbutton" aria-valuenow={value} aria-valuemin={min} aria-valuemax={max} aria-valuetext={unit ? `${show(value)} ${unit}` : undefined}
        aria-invalid={wrong || undefined} aria-describedby={[describedBy, unit && unitId].filter(Boolean).join(' ') || undefined} disabled={disabled} value={text}
        onChange={(event) => {
          setText(event.target.value);
          const n = parse(event.target.value);
          if (commit === 'live') { if (judge(n) && !(zero && n === 0)) send(n!); }
          else if (refused) judge(n);
        }}
        onBlur={(event) => { settle(); onBlur?.(event); }}
        onKeyDown={(event) => {
          onKeyDown?.(event);
          if (event.defaultPrevented) return;
          if (event.key === 'Enter') { event.preventDefault(); settle(); }
          else if (event.key === 'Escape' && text !== show(value)) { event.preventDefault(); event.stopPropagation(); setText(show(value)); judge(value); }
          else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
            event.preventDefault();
            const from = parse(text) ?? value;
            let next = Number((from + (event.key === 'ArrowUp' ? step : -step)).toFixed(Math.max(decimals(from), decimals(step))));
            if (min !== undefined) next = Math.max(min, next);
            if (max !== undefined) next = Math.min(max, next);
            if (zero && next === 0) return;
            judge(next); setText(show(next)); send(next);
          }
        }}
        className="w-full min-w-0 flex-1 bg-transparent text-end font-medium tabular-nums text-kit-foreground caret-kit-primary focus-visible:outline-none disabled:cursor-not-allowed kit-coarse:text-base" />
      {unit && <span id={unitId} className="shrink-0 text-kit-small text-kit-muted-foreground">{unit}</span>}
      {zero && <Menu title={t('kitSettings.moreChoices')} groups={[{ items: [{ label: zero.label, onSelect: () => { judge(0); onValueChange(0); } }] }]}
        trigger={<IconButton size="sm" className="size-6" disabled={disabled} icon={<ChevronDown />} aria-label={t('kitSettings.moreChoices')} />} />}
    </label>
  );
}
