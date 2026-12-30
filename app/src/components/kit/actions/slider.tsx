'use client';

import { useId, type ComponentProps, type CSSProperties, type ReactElement } from 'react';
import { cn } from '../cn';
import { KIT_DISABLED } from '../states';

export interface SliderProps extends Omit<ComponentProps<'input'>, 'type' | 'defaultValue' | 'value' | 'step' | 'min' | 'max'> {
  label: string;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  variant?: 'default' | 'with-bounds';
  formatValue?: (value: number) => string;
  onValueChange: (value: number) => void;
}

const PAGE_STEPS = 10;

export function Slider({ label, variant, value, min = 0, max = 100, step = 1, formatValue = String,
  onValueChange, onChange, onKeyDown, className, id, ...props }: SliderProps): ReactElement {
  const generated = useId();
  const field = id ?? generated;
  const fraction = max > min ? Math.min(1, Math.max(0, (value - min) / (max - min))) : 0;
  const at: CSSProperties & Record<'--fraction', number> = { '--fraction': fraction };
  const text = formatValue(value);
  return (
    <div className="flex min-w-0 flex-col gap-1 text-kit-ui text-kit-foreground has-[:disabled]:opacity-kit-disabled">
      <div className="flex justify-between gap-2">
        <label htmlFor={field}>{label}</label>
        <span aria-hidden="true" className="font-semibold tabular-nums">{text}</span>
      </div>
      <div data-disabled={props.disabled || undefined} className={cn(
        'relative flex items-center',
        'kit-hover:[&_.halo]:bg-[color:color-mix(in_srgb,var(--kit-foreground)_var(--kit-state-hover),transparent)]',
        'kit-press:[&_.halo]:bg-[color:color-mix(in_srgb,var(--kit-foreground)_var(--kit-state-press),transparent)]',
        // The ring goes around the thumb, not around the whole row.
        'has-[:focus-visible]:[&_.thumb]:outline has-[:focus-visible]:[&_.thumb]:outline-2 has-[:focus-visible]:[&_.thumb]:outline-offset-2 has-[:focus-visible]:[&_.thumb]:outline-kit-ring',
      )}>
        {/* Cut out around the thumb: the surface shows between them, whatever it is, and the thumb stays legible on the filled part. */}
        <span aria-hidden="true" style={at} className={cn(
          'pointer-events-none absolute inset-x-0 flex h-kit-slider-track items-center overflow-hidden rounded-full bg-kit-surface-sunken rtl:-scale-x-100',
          // The browser keeps the thumb inside the track: its centre runs from half a thumb to half a thumb.
          '[--thumb-at:calc(var(--kit-slider-thumb)_/_2_+_(100%_-_var(--kit-slider-thumb))_*_var(--fraction))]',
          '[mask-image:radial-gradient(circle_at_var(--thumb-at)_50%,transparent_calc(var(--kit-slider-thumb)_/_2_+_1.5px),black_calc(var(--kit-slider-thumb)_/_2_+_2px))]',
        )}>
          <span className="block h-full w-[var(--thumb-at)] bg-kit-primary" />
        </span>
        <span aria-hidden="true" className="pointer-events-none absolute inset-x-2 flex items-center">
          <span className="halo absolute size-8 -translate-x-1/2 rounded-full motion-safe:transition-colors motion-safe:duration-kit-fast rtl:translate-x-1/2"
            style={{ insetInlineStart: fraction * 100 + '%' }} />
          <span className="thumb absolute size-kit-slider-thumb -translate-x-1/2 rounded-full rtl:translate-x-1/2"
            style={{ insetInlineStart: fraction * 100 + '%' }} />
        </span>
        <input {...props} type="range" id={field} min={min} max={max} step={step} value={value}
          aria-valuetext={text}
          onChange={(event) => {
            onChange?.(event);
            onValueChange(event.currentTarget.valueAsNumber);
          }}
          onKeyDown={(event) => {
            onKeyDown?.(event);
            if (event.defaultPrevented || (event.key !== 'PageUp' && event.key !== 'PageDown')) return;
            event.preventDefault();
            // The browser's Page increment varies with the range. Let it handle step alignment.
            const input = event.currentTarget;
            if (event.key === 'PageUp') input.stepUp(PAGE_STEPS);
            else input.stepDown(PAGE_STEPS);
            input.dispatchEvent(new Event('input', { bubbles: true }));
          }}
          className={cn(
            'relative h-6 w-full cursor-pointer appearance-none rounded-full bg-transparent kit-coarse:h-kit-touch-target',
            '[&::-webkit-slider-thumb]:size-kit-slider-thumb [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-kit-foreground',
            '[&::-moz-range-thumb]:size-kit-slider-thumb [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:bg-kit-foreground',
            'motion-safe:[&::-webkit-slider-thumb]:transition-transform motion-safe:[&::-moz-range-thumb]:transition-transform',
            'motion-safe:[&::-webkit-slider-thumb]:duration-kit-fast motion-safe:[&::-moz-range-thumb]:duration-kit-fast',
            'motion-safe:kit-press:[&::-webkit-slider-thumb]:scale-[1.125] motion-safe:kit-press:[&::-moz-range-thumb]:scale-[1.125]',
            'forced-colors:appearance-auto focus-visible:outline-none', KIT_DISABLED, 'disabled:opacity-100', className,
          )} />
      </div>
      {variant === 'with-bounds' && (
        <div aria-hidden="true" className="flex justify-between text-kit-small tabular-nums text-kit-muted-foreground">
          <span>{formatValue(min)}</span><span>{formatValue(max)}</span>
        </div>
      )}
    </div>
  );
}
