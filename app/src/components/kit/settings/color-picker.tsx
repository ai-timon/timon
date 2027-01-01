import type { ComponentProps, ReactElement } from 'react';
import { Check } from 'lucide-react';
import { t } from '@/lib/i18n';
import { cn } from '../cn';
import { KIT_DISABLED, KIT_FOCUS } from '../states';

export interface ColorSwatch {
  /** `#rrggbb`. */
  value: string;
  label: string;
}

export interface ColorPickerProps extends Omit<ComponentProps<'div'>, 'onChange' | 'children'> {
  /** `#rrggbb`. */
  value: string;
  onValueChange: (value: string) => void;
  /** Colours offered in one click. Without any, the free choice stands alone. */
  swatches?: readonly ColorSwatch[];
  disabled?: boolean;
}

const DOT = 'relative flex size-6 shrink-0 items-center justify-center rounded-full kit-coarse:size-kit-touch-target';

/** Whether a dark mark reads better than a light one on this colour. */
function isLight(hex: string): boolean {
  const n = Number.parseInt(hex.slice(1, 7), 16);
  return ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000 > 140;
}

/** A few colours to choose from, and the system's picker for any other. */
export function ColorPicker({ value, onValueChange, swatches = [], disabled, className, ...props }: ColorPickerProps): ReactElement {
  const same = (a: string) => a.toLowerCase() === value.toLowerCase();
  const free = !swatches.some((swatch) => same(swatch.value));
  const wheel = `conic-gradient(${[...swatches, swatches[0]].map((swatch) => swatch?.value).join(', ')})`;
  const name = t('kitSettings.otherColor');
  return (
    <div {...props} role="group" aria-disabled={disabled || undefined} className={cn('flex flex-wrap items-center gap-2', KIT_DISABLED, className)}>
      {swatches.map((swatch) => <button key={swatch.value} type="button" aria-label={swatch.label} title={swatch.label} aria-pressed={same(swatch.value)} disabled={disabled}
        onClick={() => onValueChange(swatch.value)} style={{ backgroundColor: swatch.value, color: isLight(swatch.value) ? 'black' : 'white' }} className={cn(DOT, KIT_FOCUS)}>
        {same(swatch.value) && <Check aria-hidden="true" strokeWidth={2.5} className="size-kit-icon-size-sm" />}
      </button>)}
      <span title={name} style={{ background: free ? value : wheel }}
        className={cn(DOT, 'has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-kit-ring')}>
        <input type="color" aria-label={name} value={value} disabled={disabled} onChange={(event) => onValueChange(event.target.value)}
          className="absolute inset-0 size-full cursor-pointer opacity-0 disabled:cursor-not-allowed kit-coarse:text-base" />
      </span>
    </div>
  );
}
