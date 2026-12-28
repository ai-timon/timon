import type { ComponentProps } from 'react';
import { ChevronDown } from 'lucide-react';
import { agentLabel } from '@/lib/agent-display-name-rule';
import { cn } from '../cn';
import { KIT_DISABLED, KIT_FILL, KIT_FOCUS_INSET } from '../states';
import { statusLabel } from '../display/status-dot';
import { agentName, dotOf, headOf, type KitAgent } from './agent-head';

export interface AgentTabProps extends ComponentProps<'button'> {
  agent: KitAgent;
  variant?: 'capsule' | 'stacked' | 'two-rows' | 'state-dots' | 'team';
  selected?: boolean;
  dragged?: boolean;
  duration?: string;
  waiting?: number;
  group?: readonly KitAgent[];
  onClose?: () => void;
}

/** The tablist owns grouping, overflow, the team menu and the active panel. */
export function AgentTab({ agent, variant = 'capsule', selected = false, dragged, duration, waiting, group = [],
  onClose, className, onKeyDown, onClick, ...props }: AgentTabProps) {
  const disabled = props['aria-disabled'] === true || props['aria-disabled'] === 'true';
  const compact = variant === 'state-dots' || (variant === 'stacked' && !selected);
  const label = [agentName(agent), duration, ...group.map(agentName)].filter(Boolean).join(', ');
  return <button type="button" tabIndex={selected ? 0 : -1} aria-haspopup={variant === 'team' ? 'menu' : undefined}
    {...props} role="tab" aria-selected={selected} aria-label={label} title={props.title ?? label}
    className={cn('relative inline-flex h-kit-agent-tab-height shrink-0 items-center gap-2 rounded-kit-control px-3 text-left text-kit-foreground kit-coarse:min-h-kit-touch-target motion-safe:animate-in motion-safe:fade-in',
      KIT_FOCUS_INSET, KIT_FILL, KIT_DISABLED, 'motion-safe:duration-kit-base',
      selected || dragged ? '[--kit-fill:var(--kit-surface-3)]' : variant === 'capsule' ? '[--kit-fill:var(--kit-surface-0)]' : '[--kit-fill:transparent]',
      compact && 'px-2', dragged && 'shadow-kit-2', className)}
    onClick={event => disabled ? event.preventDefault() : onClick?.(event)}
    onKeyDown={event => {
      onKeyDown?.(event);
      if (event.defaultPrevented) return;
      if (!disabled && event.key === 'Delete' && onClose) { event.preventDefault(); onClose(); return; }
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      const bar = event.currentTarget.closest('[role="tablist"]');
      if (!bar) return;
      const tabs = Array.from(bar.querySelectorAll<HTMLButtonElement>('[role="tab"]:not(:disabled):not([aria-disabled="true"])'));
      const index = tabs.indexOf(event.currentTarget);
      const rtl = getComputedStyle(bar).direction === 'rtl';
      const delta = event.key === (rtl ? 'ArrowLeft' : 'ArrowRight') ? 1 : -1;
      event.preventDefault();
      tabs[event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : (index + delta + tabs.length) % tabs.length]?.focus();
    }}>
    {headOf(agent, variant === 'capsule' ? 20 : 24)}
    {variant === 'stacked' && group.length > 0 && <>
      {group.slice(0, 2).map(member => <span key={member.name} className="-ml-4">{headOf(member, 24)}</span>)}
      <span className="text-kit-small tabular-nums">{group.length + 1}</span>
    </>}
    <span className="min-w-0">
      {!compact && <span className="block truncate text-kit-ui font-semibold">{agentLabel(agent)}</span>}
      <span className="flex items-center gap-1 text-kit-micro text-kit-muted-foreground">{dotOf(agent)}{!compact && statusLabel(agent.state)}</span>
    </span>
    {variant === 'team' && <ChevronDown aria-hidden="true" className="size-kit-icon-size-sm" />}
    {!!waiting && <span className="grid min-h-kit-badge-size min-w-kit-badge-size place-items-center rounded-full bg-kit-primary px-1 text-kit-micro tabular-nums text-kit-primary-foreground">{waiting}</span>}
    <span aria-hidden="true" className={cn('absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-kit-indicator-fill [filter:var(--kit-indicator-glow)] motion-safe:transition-transform motion-safe:duration-kit-slow', !selected && 'scale-x-0')} />
  </button>;
}
