import type { ComponentProps, ReactElement } from 'react';
import { t } from '@/lib/i18n';
import { cn } from '../cn';

const states = {
  working: ['bg-kit-state-working', 'kitDisplay.working'],
  done: ['bg-kit-state-done', 'kitDisplay.done'],
  waiting: ['bg-kit-state-waiting', 'kitDisplay.waiting'],
  blocked: ['bg-kit-state-blocked', 'kitDisplay.blocked'],
  idle: ['bg-kit-state-idle', 'kitDisplay.idle'],
} as const;

export type Status = keyof typeof states;

export function statusLabel(state: Status): string {
  return t(states[state][1]);
}

export interface StatusDotProps extends Omit<ComponentProps<'span'>, 'children'> {
  state: Status;
  size?: 'micro' | 'small';
  /** Keep the word in the tab's accessible name even when only the dot fits. */
  compact?: boolean;
  /** The words this state has here, such as "Connected", in place of the general one. */
  label?: string;
}

export function StatusDot({ state, size = 'small', compact, label, className, ...props }: StatusDotProps): ReactElement {
  return (
    <span {...props} className={cn('inline-flex items-center gap-2 whitespace-nowrap text-kit-muted-foreground', size === 'micro' ? 'text-kit-micro' : 'text-kit-small font-medium', className)}>
      <span aria-hidden="true" className={cn('size-kit-dot-size shrink-0 rounded-full', states[state][0])} />
      <span className={compact ? 'max-lg:sr-only' : undefined}>{label ?? statusLabel(state)}</span>
    </span>
  );
}
