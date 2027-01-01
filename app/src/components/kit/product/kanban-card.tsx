'use client';

import { useId, useState, type ComponentProps, type ReactNode } from 'react';
import { CircleAlert, CirclePause, Clock, GitMerge, Hourglass, Network, ShieldAlert, Square, SquareArrowOutUpRight, type LucideIcon } from 'lucide-react';
import { agentLabel } from '@/lib/agent-display-name-rule';
import { t } from '@/lib/i18n';
import { IconButton } from '../actions/icon-button';
import { cn } from '../cn';
import { statusLabel } from '../display/status-dot';
import { KIT_FOCUS } from '../states';
import { headOf, type KitAgent } from './agent-head';

type Action = 'graph' | 'merge' | 'open' | 'stop';
type CardState = 'rest' | 'dependency' | 'permission' | 'interrupted' | 'blocked' | 'scheduled' | 'working';

export interface KanbanCardProps extends ComponentProps<'article'> {
  title: string;
  /** Its tags, under the title. */
  kind?: ReactNode;
  agent: KitAgent;
  /** The time spent, or an estimate; an icon may come before it. */
  duration?: ReactNode;
  state?: CardState;
  detail?: string;
  actions?: Partial<Record<Action, () => void>>;
  dragged?: boolean;
  /** Preview the move locally. Only a drop commits it to the board. */
  move?: { columns: readonly string[]; index: number; onMove: (index: number) => void; onPreview?: (index: number | null) => void };
}

const ACTIONS: [Action, LucideIcon][] = [['graph', Network], ['merge', GitMerge], ['open', SquareArrowOutUpRight], ['stop', Square]];
/** The states written on a strip across the card. A card at work only says it next to its time. */
const STRIPS: Partial<Record<CardState, LucideIcon>> = {
  dependency: Hourglass, permission: ShieldAlert, interrupted: CirclePause, blocked: CircleAlert, scheduled: Clock,
};

export function KanbanCard({ title, kind, agent, duration, state = 'rest', detail, actions, dragged, move, className, onKeyDown, onBlur, ...props }: KanbanCardProps) {
  const heading = useId();
  const [target, setTarget] = useState<number | null>(null);
  const [message, setMessage] = useState('');
  const lifted = dragged || target !== null;
  const Strip = STRIPS[state];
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
    className={cn('relative isolate grid min-w-0 gap-2 overflow-hidden rounded-kit-card p-3 text-kit-foreground motion-safe:transition-[transform,box-shadow,background-color] motion-safe:duration-kit-fast',
      KIT_FOCUS, lifted ? 'bg-kit-surface-3 shadow-kit-2 motion-safe:rotate-[1.5deg]'
        : 'bg-kit-surface-1 kit-hover:bg-[color:color-mix(in_srgb,var(--kit-surface-1),var(--kit-foreground)_var(--kit-state-hover))]', className)}>
    <h3 id={heading} className="break-words text-kit-ui font-semibold">{title}</h3>
    {kind && <div className="flex flex-wrap gap-1.5">{kind}</div>}
    {Strip && state !== 'working' && <p className={cn('flex min-w-0 items-start gap-1.5 rounded-kit-inline bg-[color:color-mix(in_srgb,currentColor_var(--kit-status-tint),transparent)] px-2 py-1 text-kit-small font-medium',
      state === 'permission' ? 'text-kit-warning' : state === 'blocked' ? 'text-kit-destructive' : 'text-kit-muted-foreground')}>
      <Strip aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
      <span className="min-w-0 break-words">{state === 'blocked' ? statusLabel(state) : t(`kitProduct.${state}`)}{detail && <span className="tabular-nums"> · {detail}</span>}</span>
    </p>}
    {state === 'working' && detail && <p className="min-w-0 truncate text-kit-small text-kit-muted-foreground">{detail}</p>}
    <div className="flex min-w-0 items-center gap-2 text-kit-small text-kit-foreground-2">{headOf(agent, 20)}
      <span className="min-w-0 flex-1 truncate">{agentLabel(agent)}</span>
      {(duration || state === 'working') && <span className="flex shrink-0 items-center gap-1 text-kit-micro tabular-nums text-kit-faint-foreground [&_svg]:size-3.5">
        {state === 'working' && statusLabel(state)}{state === 'working' && duration && ' · '}{duration}
      </span>}
    </div>
    {actions && <div className="-mb-1 -me-1 -mt-1 flex justify-end gap-0.5">
      {ACTIONS.map(([action, Icon]) => actions[action] && <IconButton key={action} size="sm" aria-label={t(`kitProduct.${action}`)}
        icon={<Icon />} className={action === 'stop' ? 'text-kit-destructive kit-hover:text-kit-destructive' : undefined} onClick={actions[action]} />)}
    </div>}
    {state === 'working' && <>
      <span aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_70%_60%_at_50%_120%,color-mix(in_srgb,var(--kit-glow-warm)_18%,transparent),transparent_70%)] [.light_&]:hidden [[data-kit-theme=light]_&]:hidden" />
      <span aria-hidden="true" className="pointer-events-none absolute inset-x-[12%] bottom-0 h-0.5 rounded-full bg-kit-indicator-fill [filter:var(--kit-indicator-glow)]" />
    </>}
    {move && <span className="sr-only" role="status">{message}</span>}
  </article>;
}
