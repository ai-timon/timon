import type { ComponentProps, ReactElement, ReactNode } from 'react';
import { cn } from '../cn';
import { KIT_DISABLED, KIT_FILL, KIT_FOCUS } from '../states';

export interface PillTabsProps extends Omit<ComponentProps<'div'>, 'children'> {
  'aria-label': string;
  options: readonly { label: ReactNode; value: string; disabled?: boolean }[];
  value: string;
  onValueChange: (value: string) => void;
  size?: 'md' | 'sm';
  /** Separate pills on narrow screens. */
  phonePills?: boolean;
}

export function PillTabs({ value, options, onValueChange, size = 'md', phonePills, className, ...props }: PillTabsProps): ReactElement {
  const selected = options.findIndex((option) => option.value === value);
  const tabStop = options[selected] && !options[selected].disabled ? selected : options.findIndex((option) => !option.disabled);
  const disabled = props['aria-disabled'] === true || props['aria-disabled'] === 'true';
  return (
    <div {...props} role="radiogroup" className={cn(
      'inline-flex max-w-full rounded-kit-control bg-kit-surface-sunken p-1',
      size === 'sm' ? 'h-8' : 'h-kit-control-height', 'kit-coarse:h-auto',
      phonePills && 'max-sm:h-auto max-sm:gap-2 max-sm:bg-transparent max-sm:p-0', className,
    )}>
      <div className="relative grid min-w-0 flex-1 auto-cols-fr grid-flow-col">
        {selected >= 0 && <span aria-hidden="true"
          className={cn('absolute inset-y-0 rounded-kit-control bg-kit-segment-active motion-safe:transition-[inset-inline-start] motion-safe:duration-kit-base motion-safe:ease-kit-out',
            phonePills && 'max-sm:hidden')}
          style={{ width: 100 / options.length + '%', insetInlineStart: selected * 100 / options.length + '%' }} />}
        {options.map((option, index) => (
          <button key={option.value} type="button" role="radio" aria-checked={selected === index}
            disabled={disabled || option.disabled} tabIndex={index === tabStop ? 0 : -1}
            onClick={() => { if (index !== selected) onValueChange(option.value); }}
            onKeyDown={(event) => {
              if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return;
              event.preventDefault();
              const enabled = Array.from(event.currentTarget.parentElement!.querySelectorAll<HTMLButtonElement>('button:enabled'));
              const rtl = getComputedStyle(event.currentTarget).direction === 'rtl';
              const next = event.key === 'ArrowDown' || event.key === (rtl ? 'ArrowLeft' : 'ArrowRight');
              const target = event.key === 'Home' ? enabled[0] : event.key === 'End' ? enabled.at(-1) :
                enabled[(enabled.indexOf(event.currentTarget) + (next ? 1 : -1) + enabled.length) % enabled.length];
              target?.focus();
              target?.click();
            }}
            className={cn(
              'relative min-h-6 truncate rounded-kit-control px-3 text-kit-ui kit-coarse:min-h-kit-touch-target',
              '[--kit-fill:transparent]', KIT_FILL, KIT_DISABLED, KIT_FOCUS,
              selected === index ? 'font-semibold text-kit-foreground' : 'text-kit-muted-foreground',
              phonePills && 'max-sm:min-h-kit-touch-target max-sm:mx-1',
              phonePills && (selected === index ? 'max-sm:[--kit-fill:var(--kit-segment-active)]' : 'max-sm:[--kit-fill:var(--kit-surface-sunken)]'),
            )}>
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}
