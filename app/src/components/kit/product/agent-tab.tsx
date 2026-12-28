import type { ComponentProps } from 'react';
import { Check } from 'lucide-react';
import { agentLabel } from '@/lib/agent-display-name-rule';
import { cn } from '../cn';
import { KIT_DISABLED, KIT_FILL, KIT_FOCUS_INSET } from '../states';
import { Count } from '../display/count';
import { statusLabel } from '../display/status-dot';
import { agentName, dotOf, headOf, type KitAgent } from './agent-head';

export interface AgentTabProps extends ComponentProps<'button'> {
  agent: KitAgent;
  variant?: 'capsule' | 'stacked' | 'two-rows' | 'state-dots' | 'team';
  selected?: boolean;
  dragged?: boolean;
  /** The short form of a capsule: a smaller head, the name and the state's dot. */
  mini?: boolean;
  duration?: string;
  waiting?: number;
  group?: readonly KitAgent[];
  onClose?: () => void;
}

const HEADS = 3;

/** The tablist owns grouping, overflow, the team menu and the active panel. */
export function AgentTab({ agent, variant = 'capsule', selected = false, dragged, mini, duration, waiting, group = [],
  onClose, className, onKeyDown, onClick, ...props }: AgentTabProps) {
  const disabled = props['aria-disabled'] === true || props['aria-disabled'] === 'true';
  const others = group.filter(member => member.name !== agent.name);
  const label = [agentName(agent), duration, ...others.map(agentName)].filter(Boolean).join(', ');
  const rows = variant === 'two-rows';
  const team = variant === 'team';
  const named = <span className={cn('block max-w-kit-nav-width truncate', mini ? 'text-kit-small font-medium' : 'text-kit-ui', selected && 'font-semibold')}>
    {agentLabel(agent)}
  </span>;
  const main = <>
    {headOf(agent, mini ? 20 : rows ? 22 : 24)}
    {mini || rows || team ? <>{named}{!team && dotOf(agent)}</> : <span className="grid min-w-0">
      {named}
      {variant === 'state-dots'
        ? <span className="mt-0.5 flex gap-1">{[agent, ...others].map(member => <span key={member.name} className="flex">{dotOf(member)}</span>)}</span>
        : <span className="flex items-center gap-1 text-kit-micro font-normal tabular-nums text-kit-muted-foreground">
          {dotOf(agent)}{statusLabel(agent.state)}{duration && ' · ' + duration}
        </span>}
    </span>}
  </>;
  return <button type="button" tabIndex={selected ? 0 : -1} aria-haspopup={team ? 'menu' : undefined}
    {...props} role="tab" aria-selected={selected} aria-label={label} title={props.title ?? label}
    className={cn('relative inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full text-start text-kit-foreground kit-coarse:min-h-kit-touch-target motion-safe:animate-in motion-safe:fade-in motion-safe:duration-kit-base',
      KIT_FOCUS_INSET, KIT_FILL, KIT_DISABLED,
      mini ? 'h-7 gap-1.5 pe-2.5 ps-1' : rows ? 'flex-col items-start gap-0.5 rounded-kit-card p-1' : 'h-kit-agent-tab-height pe-3 ps-1.5',
      dragged ? 'shadow-kit-2 [--kit-fill:var(--kit-surface-3)]' : team ? '[--kit-fill:var(--kit-surface-0)]' : '[--kit-fill:transparent]', className)}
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
    {rows ? <span className="flex h-6 items-center gap-2 pe-2">{main}</span> : main}
    {rows && others.length > 0 && <span className="flex gap-0.5 ps-6">{others.map(member =>
      <span key={member.name} className="flex h-6 items-center gap-1.5 rounded-kit-chip bg-kit-surface-4 px-2.5 text-kit-small font-medium text-kit-foreground-2">
        {dotOf(member)}{agentLabel(member)}
      </span>)}</span>}
    {variant === 'stacked' && others.length > 0 && <span className="ms-2 inline-flex items-center gap-2">
      <span className="inline-flex">{others.slice(0, HEADS).map(member => <span key={member.name} className="inline-flex [&+span]:-ms-2">{headOf(member, 24)}</span>)}</span>
      <Count value={others.length} />
    </span>}
    {team && others.map(member => <span key={member.name} className="flex items-center gap-1.5 px-1.5 text-kit-small font-medium text-kit-foreground-2">
      {headOf(member, 16)}{agentLabel(member)}
      {member.state === 'done' && <Check aria-hidden="true" className="size-3.5 text-kit-success" />}
    </span>)}
    {!!waiting && <Count value={waiting} attention />}
    <span aria-hidden="true" className={cn('absolute inset-x-[12%] -bottom-2 h-0.5 rounded-full bg-kit-indicator-fill [filter:var(--kit-indicator-glow)] motion-safe:transition-transform motion-safe:duration-kit-slow', !selected && 'scale-x-0')} />
  </button>;
}
