'use client';

import { useState, type ComponentProps, type KeyboardEvent, type ReactElement, type ReactNode } from 'react';
import { t } from '@/lib/i18n';
import { Button } from '../actions/button';
import { cn } from '../cn';
import { KIT_DISABLED, KIT_FILL, KIT_FOCUS_INSET } from '../states';

export interface Choice {
  value: string;
  label: string;
  preview: ReactNode;
  /** A few words under the label, such as where the choice comes from. */
  note?: string;
  disabled?: boolean;
}

export interface ChoiceGridProps extends Omit<ComponentProps<'div'>, 'onChange' | 'children'> {
  label: string;
  value: string;
  options: readonly Choice[];
  onValueChange: (value: string) => void;
  /** How many show before "See more". The chosen one always shows. */
  limit?: number;
}

/** One choice among pictures, such as a theme or a style. */
export function ChoiceGrid({ label, value, options, onValueChange, limit = options.length, className, ...props }: ChoiceGridProps): ReactElement {
  const [all, setAll] = useState(false);
  const at = options.findIndex((option) => option.value === value);
  const shown = all || limit >= options.length ? options : at < limit ? options.slice(0, limit) : [...options.slice(0, Math.max(0, limit - 1)), options[at]!];
  const open = shown.filter((option) => !option.disabled);
  const stop = open.find((option) => option.value === value) ?? open[0];
  const walk = (event: KeyboardEvent<HTMLDivElement>) => {
    const rtl = getComputedStyle(event.currentTarget).direction === 'rtl';
    const by = ({ ArrowDown: 1, ArrowUp: -1, ArrowRight: rtl ? -1 : 1, ArrowLeft: rtl ? 1 : -1 } as Record<string, number>)[event.key];
    if (!by || !open.length) return;
    event.preventDefault();
    const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button:enabled'));
    const next = (buttons.indexOf(event.target as HTMLButtonElement) + by + open.length) % open.length;
    buttons[next]?.focus();
    onValueChange(open[next]!.value);
  };
  return (
    <div {...props} className={cn('flex flex-col items-center gap-2 p-1', className)}>
      <div role="radiogroup" aria-label={label} onKeyDown={walk} className="grid w-full grid-cols-[repeat(auto-fill,minmax(6rem,1fr))] gap-1">
        {shown.map((option) => {
          const chosen = option.value === value;
          return <button key={option.value} type="button" role="radio" aria-checked={chosen} disabled={option.disabled} tabIndex={option === stop ? 0 : -1}
            onClick={() => onValueChange(option.value)}
            className={cn('flex min-w-0 flex-col items-center gap-2 rounded-kit-item px-1 pb-2.5 pt-4 text-kit-small',
              chosen ? 'font-semibold text-kit-foreground [--kit-fill:var(--kit-surface-4)]' : 'text-kit-muted-foreground [--kit-fill:transparent] kit-hover:text-kit-foreground',
              KIT_FILL, KIT_FOCUS_INSET, KIT_DISABLED)}>
            <span aria-hidden="true" className="flex">{option.preview}</span>
            <span className="max-w-full truncate" title={option.label}>{option.label}</span>
            {option.note && <span className="-mt-2 max-w-full truncate text-kit-micro font-normal text-kit-muted-foreground" title={option.note}>{option.note}</span>}
          </button>;
        })}
      </div>
      {options.length > limit && <Button variant="ghost" size="sm" className="mb-1" aria-expanded={all} onClick={() => setAll(!all)}>
        {all ? t('kitSettings.seeLess') : t('kitSettings.seeMore')}
      </Button>}
    </div>
  );
}
