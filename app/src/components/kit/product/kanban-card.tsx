'use client';

import { useId, useState, type ComponentProps, type ReactNode } from 'react';
import { Hourglass } from 'lucide-react';
import { agentLabel } from '@/lib/agent-display-name-rule';
import { t } from '@/lib/i18n';
import { Button } from '../actions/button';
import { cn } from '../cn';
import { statusLabel } from '../display/status-dot';
import { KIT_FOCUS } from '../states';
import { headOf, type KitAgent } from './agent-head';

type Action = 'graph' | 'merge' | 'open' | 'stop';
type CardState = 'rest' | 'dependency' | 'permission' | 'interrupted' | 'blocked' | 'scheduled' | 'working';

export interface KanbanCardProps extends ComponentProps<'article'> {
  title: string;
  kind: ReactNode;
  agent: KitAgent;
  duration?: string;
  state?: CardState;
  detail?: string;
  actions?: Partial<Record<Action, () => void>>;
  dragged?: boolean;
  /** Preview the move locally. Only a drop commits it to the board. */
  move?: { columns: readonly string[]; index: number; onMove: (index: number) => void; onPreview?: (index: number | null) => void };
}

const ACTIONS: Action[] = ['graph', 'merge', 'open', 'stop'];

export function KanbanCard({ title, kind, agent, duration, state = 'rest', detail, actions, dragged, move, className, onKeyDown, onBlur, ...props }: KanbanCardProps) {
  const heading = useId();
  const [target, setTarget] = useState<number | null>(null);
  const [message, setMessage] = useState('');
  const lifted = dragged || target !== null;
  const announce = (step: 'taken' | 'moved' | 'dropped' | 'cancelled', index: number | null) => {
    if (!move) return;
    setTarget(step === 'dropped' ? null : index);
    move.onPreview?.(step === 'dropped' ? null : index);
    setMessage(t(`kitProduct.${step}`, { title, column: move.columns[index ?? move.index] ?? '' }));
    if (step === 'dropped' && index !== null) move.onMove(index);
  };
  return <article tabIndex={move ? 0 : undefined} {...props} aria-labelledby={heading}
    onBlur={event => {
      onBlur?.(event);
      if (target !== null && event.target === event.currentTarget) announce('cancelled', null);
    }}
    onKeyDown={event => {
      onKeyDown?.(event);
      if (!move || !move.columns.length || event.defaultPrevented || event.target !== event.currentTarget) return;
      if (event.key === ' ') {
        event.preventDefault();
        if (!event.repeat) announce(target === null ? 'taken' : 'dropped', target ?? move.index);
      } else if (target !== null && event.key === 'Escape') {
        event.preventDefault();
        announce('cancelled', null);
      } else if (target !== null && ['ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowUp'].includes(event.key)) {
        event.preventDefault();
        const delta = event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 1;
        announce('moved', Math.max(0, Math.min(move.columns.length - 1, target + delta)));
      }
    }}
    className={cn('relative grid min-w-0 gap-2 rounded-kit-card p-kit-card-padding text-kit-foreground motion-safe:transition-[transform,box-shadow] motion-safe:duration-kit-fast',
      KIT_FOCUS, lifted ? 'bg-kit-surface-3 shadow-kit-2 motion-safe:rotate-[1.5deg]' : 'bg-kit-surface-1', className)}>
    <h3 id={heading} className="break-words text-kit-ui font-semibold">{title}</h3>
    <div className="flex flex-wrap items-center gap-2 text-kit-small">{kind}{headOf(agent, 20)}
      <span className="min-w-0 truncate">{agentLabel(agent)}</span><span className="tabular-nums text-kit-muted-foreground">{duration}</span>
    </div>
    {state !== 'rest' && <p className={cn('flex w-fit max-w-full items-center gap-1 rounded-kit-chip px-2 py-1 text-kit-small text-kit-foreground-2',
      state === 'permission' && 'bg-[color:color-mix(in_srgb,var(--kit-warning)_var(--kit-status-tint),transparent)] text-kit-warning',
      state === 'blocked' && 'bg-[color:color-mix(in_srgb,var(--kit-destructive)_var(--kit-status-tint),transparent)] text-kit-destructive')}>
      {state === 'dependency' && <Hourglass aria-hidden="true" className="size-kit-icon-size shrink-0" />}
      <span className="min-w-0 break-words">{state === 'working' || state === 'blocked' ? statusLabel(state) : t(`kitProduct.${state}`)}{detail && <span className="tabular-nums"> · {detail}</span>}</span>
    </p>}
    {actions && <div className="flex flex-wrap gap-1 kit-coarse:gap-4">
      {ACTIONS.map(action => actions[action] && <Button key={action} size="sm" variant="ghost" onClick={actions[action]}>{t(`kitProduct.${action}`)}</Button>)}
    </div>}
    {state === 'working' && <span aria-hidden="true" className="pointer-events-none absolute inset-x-4 bottom-0 h-0.5 bg-kit-indicator-fill [filter:var(--kit-indicator-glow)]">
      <span className="absolute inset-x-0 bottom-0 h-8 bg-[radial-gradient(ellipse_at_bottom,var(--kit-glow-warm),transparent_70%)] opacity-[.18] [.light_&]:hidden [[data-kit-theme=light]_&]:hidden" />
    </span>}
    {move && <span className="sr-only" role="status">{message}</span>}
  </article>;
}
