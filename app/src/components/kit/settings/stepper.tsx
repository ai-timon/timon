import type { ComponentProps, ReactElement } from 'react';
import { Minus, Plus } from 'lucide-react';
import { t } from '@/lib/i18n';
import { formatNumber } from '@/lib/intl';
import { IconButton } from '../actions/icon-button';
import { cn } from '../cn';

export interface StepperProps extends Omit<ComponentProps<'div'>, 'onChange' | 'children'> {
  value: number;
  min: number;
  max: number;
  step?: number;
  onValueChange: (value: number) => void;
  formatValue?: (value: number) => string;
  disabled?: boolean;
}

/** A value moved one notch at a time, each notch seen at once, like the size of the interface. */
export function Stepper({ value, min, max, step = 1, onValueChange, formatValue = (n) => formatNumber(n), disabled, className, ...props }: StepperProps): ReactElement {
  const move = (by: number) => onValueChange(Math.min(max, Math.max(min, Number((value + by).toFixed(10)))));
  return (
    <div {...props} role="group" className={cn('flex shrink-0 items-center rounded-kit-control bg-kit-surface-sunken', className)}>
      <IconButton size="sm" icon={<Minus />} aria-label={t('kitSettings.decrease')} disabled={disabled || value <= min} onClick={() => move(-step)} />
      <output aria-live="polite" className="min-w-12 px-1 text-center text-kit-ui tabular-nums text-kit-foreground">{formatValue(value)}</output>
      <IconButton size="sm" icon={<Plus />} aria-label={t('kitSettings.increase')} disabled={disabled || value >= max} onClick={() => move(step)} />
    </div>
  );
}
