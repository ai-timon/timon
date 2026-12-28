'use client';

import { useEffect, useId, useRef, useState, type ComponentProps, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { usePrefersReducedMotion } from '@/components/mascot/reduced-motion';
import { agentLabel } from '@/lib/agent-display-name-rule';
import { t } from '@/lib/i18n';
import { NativeViewCover } from '@/lib/native-view-cover';
import { cn } from '../cn';
import { KIT_FILL, KIT_FOCUS, KIT_PRESS } from '../states';
import { agentName, headOf, type KitAgent } from './agent-head';

export interface AgentWheelProps extends ComponentProps<'div'> {
  agents: readonly KitAgent[];
  variant?: 'right-handed' | 'left-handed';
  chosen?: string;
  /** Optional Alt + letter binding, assigned by the host. */
  shortcut?: string;
  onChoose: (agent: KitAgent) => void;
  onShowAll: () => void;
}

const LIMIT = 4;
const SWEEP = 90;

export function AgentWheel({ agents, variant = 'right-handed', chosen, onChoose, onShowAll, shortcut, className, ...props }: AgentWheelProps) {
  const id = useId();
  const fab = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const start = useRef<number | null>(null);
  const [rotation, setRotation] = useState(0);
  const [open, setOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const [cursor, setCursor] = useState(0);
  const reduced = usePrefersReducedMotion();
  const left = variant === 'left-handed';
  const waiting = agents.filter(a => a.state === 'waiting').length;
  const label = t('kitProduct.wheel', { waiting });
  const visible = agents.slice(0, LIMIT);
  const selected = agents.find(agent => agent.name === chosen);
  if (selected && !visible.includes(selected)) visible[LIMIT - 1] = selected;
  const current = Math.min(cursor, visible.length);
  const show = () => {
    setClosing(false);
    setCursor(Math.max(0, visible.findIndex(agent => agent.name === chosen)));
    setOpen(true);
  };
  const close = () => {
    setClosing(!reduced && typeof list.current?.getAnimations === 'function');
    setOpen(false);
    setRotation(0);
    start.current = null;
    fab.current?.focus();
  };
  const pick = (index: number) => {
    close();
    const agent = visible[index];
    if (agent) onChoose(agent);
    else onShowAll();
  };

  useEffect(() => {
    if (open) list.current?.focus();
    else if (closing) {
      const animation = list.current?.getAnimations?.()[0];
      if (!animation) setClosing(false);
      else animation.finished.then(() => setClosing(false), () => setClosing(false));
    }
  }, [open, closing]);
  useEffect(() => {
    if (!shortcut || !agents.length) return;
    const invoke = (event: KeyboardEvent) => {
      if (!event.altKey || event.repeat || event.key.toLowerCase() !== shortcut.toLowerCase() || event.defaultPrevented) return;
      event.preventDefault();
      fab.current?.click();
    };
    document.addEventListener('keydown', invoke);
    return () => document.removeEventListener('keydown', invoke);
  }, [shortcut, agents.length]);

  if (typeof document === 'undefined' || !agents.length) return null;
  const angle = (x: number, y: number) => {
    const rect = fab.current!.getBoundingClientRect();
    return Math.atan2(rect.top + rect.height / 2 - y, (left ? 1 : -1) * (x - rect.left - rect.width / 2)) * 180 / Math.PI;
  };
  return createPortal(<div {...props} className={cn('fixed bottom-kit-fab-inset z-50 text-kit-foreground', left ? 'left-kit-fab-inset' : 'right-kit-fab-inset', className)}>
    {(open || closing) && <>
      <NativeViewCover />
      {open && <div aria-hidden="true" className="fixed inset-0" onMouseDown={event => event.preventDefault()} onClick={close} />}
      <div id={id} ref={list} role="listbox" inert={!open} aria-hidden={!open} aria-label={label} aria-activedescendant={id + '-' + current} tabIndex={-1}
        className={cn('absolute bottom-0 bg-kit-surface-3 shadow-kit-3', KIT_FOCUS,
          reduced ? 'bottom-full mb-2 grid w-48 rounded-kit-menu p-2' : 'size-[calc(var(--kit-wheel-radius)+2*var(--kit-fab-size))] touch-none',
          open ? 'motion-safe:animate-in motion-safe:zoom-in motion-safe:duration-kit-slow' : 'motion-safe:animate-out motion-safe:zoom-out motion-safe:duration-kit-fast',
          left ? 'left-0 origin-bottom-left' : 'right-0 origin-bottom-right',
          !reduced && (left ? 'rounded-tr-full' : 'rounded-tl-full'))}
        onBlur={() => { setOpen(false); setRotation(0); start.current = null; }}
        onKeyDown={event => {
          if (event.altKey || event.metaKey || event.ctrlKey) return;
          const key = event.key;
          if (key === 'Escape') close();
          else if (key === 'Enter' || key === ' ') pick(current);
          else if (key === 'ArrowDown' || key === 'ArrowUp') setCursor((current + (key === 'ArrowDown' ? 1 : visible.length)) % (visible.length + 1));
          else if (key.length === 1) {
            const index = visible.findIndex(agent => agentLabel(agent).toLocaleLowerCase().startsWith(key.toLocaleLowerCase()));
            if (index >= 0) setCursor(index);
          } else return;
          event.preventDefault();
        }}
        onPointerDown={event => {
          event.preventDefault();
          if (!reduced) start.current = angle(event.clientX, event.clientY);
        }}
        onPointerMove={event => {
          if (start.current === null) return;
          const delta = angle(event.clientX, event.clientY) - start.current;
          if (Math.abs(delta) > 4) {
            event.currentTarget.setPointerCapture(event.pointerId);
            setRotation(Math.min(6, Math.max(-10, delta)));
          }
        }}
        onPointerUp={() => {
          if (rotation) setCursor(Math.max(0, Math.min(visible.length, current + Math.sign(rotation))));
          start.current = null;
          setRotation(0);
        }}
        onPointerCancel={() => { start.current = null; setRotation(0); }}>
        {[...visible, null].map((agent, index) => {
          // Keep the full arc for heads. The list shortcut sits inside it, clear of the touch targets.
          const degrees = visible.length === 1 ? 50 : 95 - SWEEP * index / (visible.length - 1);
          const radians = (degrees + rotation) * Math.PI / 180;
          const position = { '--arc-x': agent ? Math.cos(radians) : 0.27, '--arc-y': agent ? Math.sin(radians) : 0.32 } as CSSProperties;
          const name = agent ? agentName(agent) : t('kitProduct.allCount', { count: agents.length });
          return <div key={agent?.name ?? id} role="option" id={id + '-' + index} aria-label={name}
            aria-selected={!!agent && chosen === agent.name} title={name} onClick={() => pick(index)}
            style={reduced ? undefined : position}
            className={cn('flex min-h-kit-touch-target cursor-pointer items-center justify-center rounded-kit-item text-kit-micro kit-hover:bg-kit-control',
              current === index && 'bg-kit-surface-4', agent && chosen === agent.name && 'font-semibold text-kit-primary-text',
              reduced ? 'gap-2' : 'absolute w-14 translate-y-1/2 flex-col [bottom:calc(var(--kit-fab-size)+var(--kit-wheel-radius)*var(--arc-y))]',
              !reduced && (left ? '-translate-x-1/2 [left:calc(var(--kit-fab-size)+var(--kit-wheel-radius)*var(--arc-x))]' : 'translate-x-1/2 [right:calc(var(--kit-fab-size)+var(--kit-wheel-radius)*var(--arc-x))]'),
              !rotation && 'motion-safe:transition-[left,right,bottom] motion-safe:duration-kit-base')}>
            {agent && headOf(agent, 36)}
            <span className="max-w-full truncate">{agent ? agentLabel(agent) : name}</span>
          </div>;
        })}
      </div>
    </>}
    <button ref={fab} type="button" aria-label={label} aria-expanded={open} aria-haspopup="listbox" aria-controls={open ? id : undefined}
      aria-keyshortcuts={shortcut ? 'Alt+' + shortcut : undefined}
      onMouseDown={event => event.preventDefault()} onClick={open ? close : show}
      className={cn('relative flex size-kit-fab-size items-center justify-center rounded-full shadow-kit-2 [--kit-fill:var(--kit-surface-3)]', KIT_FILL, KIT_FOCUS, KIT_PRESS)}>
      {agents.slice(0, 2).map(agent => <span key={agent.name} className="inline-flex [&+span]:-ml-2">{headOf(agent, 24)}</span>)}
      {!!waiting && <span className="absolute right-0 top-0 min-w-kit-badge-size rounded-full bg-kit-primary text-kit-micro tabular-nums text-kit-primary-foreground">{waiting}</span>}
    </button>
  </div>, document.body);
}
