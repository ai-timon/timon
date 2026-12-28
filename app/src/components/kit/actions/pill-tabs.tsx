'use client';

import { useEffect, useLayoutEffect, useRef, useState, type ComponentProps, type ReactElement, type ReactNode } from 'react';
import { cn } from '../cn';
import { KIT_DISABLED, KIT_FOCUS } from '../states';

export interface PillTabsProps extends Omit<ComponentProps<'div'>, 'children'> {
  'aria-label': string;
  options: readonly { label: ReactNode; value: string; disabled?: boolean; icon?: ReactNode }[];
  value: string;
  onValueChange: (value: string) => void;
  /** `sm`: Basic or Expert, a dense bar. `xs`: at the end of a SettingsRow. */
  size?: 'md' | 'sm' | 'xs';
  /** Separate pills on narrow screens. */
  phonePills?: boolean;
}

const RAIL = { md: 'h-kit-control-height p-1', sm: 'h-8 p-1', xs: 'h-kit-button-height-sm p-0.5' };

const useIsomorphicLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

export function PillTabs({ value, options, onValueChange, size = 'md', phonePills, className, ...props }: PillTabsProps): ReactElement {
  const rail = useRef<HTMLDivElement>(null);
  const [pill, setPill] = useState<{ left: number; width: number }>();
  const selected = options.findIndex((option) => option.value === value);
  const tabStop = options[selected] && !options[selected].disabled ? selected : options.findIndex((option) => !option.disabled);
  const disabled = props['aria-disabled'] === true || props['aria-disabled'] === 'true';

  // Each segment is as wide as its word, so the pill that slides under them has to be measured.
  useIsomorphicLayoutEffect(() => {
    const node = rail.current;
    if (!node) return;
    const measure = (): void => {
      const chosen = node.querySelector<HTMLElement>('[aria-checked=true]');
      setPill((old) => {
        if (!chosen?.offsetWidth) return undefined;
        const next = { left: chosen.offsetLeft, width: chosen.offsetWidth };
        return old?.left === next.left && old.width === next.width ? old : next;
      });
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    node.querySelectorAll('[role=radio]').forEach((segment) => observer.observe(segment));
    return () => observer.disconnect();
  }, [value, options, size]);

  return (
    <div {...props} role="radiogroup" className={cn(
      'inline-flex w-fit max-w-full rounded-kit-control bg-kit-surface-sunken', RAIL[size], 'kit-coarse:h-auto',
      phonePills && 'max-sm:h-auto max-sm:gap-2 max-sm:bg-transparent max-sm:p-0', className,
    )}>
      <div ref={rail} className={cn('relative flex min-w-0 flex-1 gap-0.5', phonePills && 'max-sm:gap-2')}>
        {pill && <span aria-hidden="true"
          className={cn('absolute inset-y-0 left-0 rounded-kit-control bg-kit-segment-active motion-safe:transition-[transform,width] motion-safe:duration-kit-base motion-safe:ease-kit-out',
            phonePills && 'max-sm:hidden')}
          style={{ width: pill.width, transform: `translateX(${pill.left}px)` }} />}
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
              'relative inline-flex min-h-6 min-w-0 flex-auto items-center justify-center gap-1.5 rounded-kit-control px-3 text-kit-ui kit-coarse:min-h-kit-touch-target',
              'motion-safe:transition-colors motion-safe:duration-kit-fast', KIT_DISABLED, KIT_FOCUS, 'focus-visible:outline-offset-0',
              selected === index ? 'font-semibold text-kit-foreground' : 'text-kit-muted-foreground kit-hover:text-kit-foreground kit-press:text-kit-foreground',
              // Until it is measured (first paint, no layout), the chosen segment carries the fill itself.
              selected === index && !pill && 'bg-kit-segment-active',
              phonePills && 'max-sm:min-h-kit-touch-target',
              phonePills && (selected === index ? 'max-sm:bg-kit-segment-active' : 'max-sm:bg-kit-surface-sunken'),
            )}>
            {option.icon && <span aria-hidden="true" className="flex shrink-0 [&_svg]:size-kit-icon-size [&_svg]:stroke-[1.75]">{option.icon}</span>}
            <span className="truncate">{option.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
