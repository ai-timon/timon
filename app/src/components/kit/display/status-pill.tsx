import type { ComponentProps, ReactElement } from 'react';
import { cn } from '../cn';
import { statusLabel, type Status } from './status-dot';

const ink = {
  working: 'text-kit-state-working',
  done: 'text-kit-state-done',
  waiting: 'text-kit-state-waiting',
  blocked: 'text-kit-state-blocked',
  idle: 'text-kit-state-idle',
};

export interface StatusPillProps extends Omit<ComponentProps<'span'>, 'children'> {
  state: Status;
  detail?: string;
  /** Mix against the resting surface so a selected row cannot lower contrast. */
  surface?: 'island' | 'card';
}

export function StatusPill({ state, detail, surface = 'card', className, ...props }: StatusPillProps): ReactElement {
  return (
    <span {...props} className={cn(
      'inline-flex h-kit-pill-height max-w-full items-center gap-1.5 whitespace-nowrap rounded-kit-chip ps-2 pe-3 text-kit-small font-semibold',
      ink[state],
      state === 'idle' ? 'bg-kit-surface-2' : surface === 'island'
        ? 'bg-[color:color-mix(in_srgb,currentColor_var(--kit-status-tint),var(--kit-surface-0))]'
        : 'bg-[color:color-mix(in_srgb,currentColor_var(--kit-status-tint),var(--kit-surface-1))]',
      className,
    )}>
      <span aria-hidden="true" className="size-kit-dot-size shrink-0 rounded-full bg-current" />
      <span className="truncate">{statusLabel(state)}{detail && ` · ${detail}`}</span>
    </span>
  );
}
