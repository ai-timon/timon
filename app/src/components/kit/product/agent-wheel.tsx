'use client';

import { useEffect, useId, useRef, useState, type ComponentProps, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { Search, X } from 'lucide-react';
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
  // The full list only takes a place on the arc when some TIMs have none.
  const options: (KitAgent | null)[] = agents.length > LIMIT ? [...visible, null] : visible;
  const current = Math.min(cursor, options.length - 1);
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
      {open && <div aria-hidden="true" className="fixed inset-0 bg-kit-scrim/60 motion-safe:animate-in motion-safe:fade-in motion-safe:duration-kit-base"
        onMouseDown={event => event.preventDefault()} onClick={close} />}
      {/* A whole disc centred on the button: the corner of the screen cuts it into a quarter. The active option carries the focus. */}
      <div id={id} ref={list} role="listbox" inert={!open} aria-hidden={!open} aria-label={label} aria-activedescendant={id + '-' + current} tabIndex={-1}
        className={cn('absolute bg-kit-surface-3 shadow-kit-3 focus-visible:outline-none',
          reduced ? cn('bottom-full mb-2 grid w-48 rounded-kit-menu p-2', left ? 'left-0' : 'right-0')
            : 'touch-none rounded-full inset-[calc(var(--kit-fab-size)/2-var(--kit-wheel-radius)-52px)]',
          open ? 'motion-safe:animate-in motion-safe:zoom-in-[.3] motion-safe:duration-kit-slow' : 'motion-safe:animate-out motion-safe:fade-out motion-safe:zoom-out-[.3] motion-safe:duration-kit-fast')}
        onBlur={() => { setOpen(false); setRotation(0); start.current = null; }}
        onKeyDown={event => {
          if (event.altKey || event.metaKey || event.ctrlKey) return;
          const key = event.key;
          if (key === 'Escape') close();
          else if (key === 'Enter' || key === ' ') pick(current);
          else if (key === 'ArrowDown' || key === 'ArrowUp') setCursor((current + (key === 'ArrowDown' ? 1 : options.length - 1)) % options.length);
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
          if (rotation) setCursor(Math.max(0, Math.min(options.length - 1, current + Math.sign(rotation))));
          start.current = null;
          setRotation(0);
        }}
        onPointerCancel={() => { start.current = null; setRotation(0); }}>
        {options.map((agent, index) => {
          // From just past the top down to the thumb's side.
          const degrees = options.length === 1 ? 50 : 95 - SWEEP * index / (options.length - 1);
          const radians = (degrees + rotation) * Math.PI / 180;
          const position = { '--arc-x': (left ? 1 : -1) * Math.cos(radians), '--arc-y': -Math.sin(radians) } as CSSProperties;
          const name = agent ? agentName(agent) : t('kitProduct.allCount', { count: agents.length });
          return <div key={agent?.name ?? id} role="option" id={id + '-' + index} aria-label={name}
            aria-selected={!!agent && chosen === agent.name} title={name} onClick={() => pick(index)}
            style={reduced ? undefined : position}
            className={cn('group flex min-h-kit-touch-target cursor-pointer items-center text-kit-micro text-kit-foreground-2',
              agent && chosen === agent.name && 'font-[650] text-kit-foreground',
              reduced ? 'gap-2' : 'absolute -ml-8 -mt-5 w-16 [left:calc(50%+var(--kit-wheel-radius)*var(--arc-x))] [top:calc(50%+var(--kit-wheel-radius)*var(--arc-y))]',
              !rotation && 'motion-safe:transition-[left,top] motion-safe:duration-kit-base')}>
            {/* The heads arrive one after the other. */}
            <span className={cn('flex w-full items-center', reduced ? 'gap-2' : 'flex-col gap-1',
              open && 'motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-75 motion-safe:fill-mode-backwards motion-safe:duration-kit-base')}
              style={{ animationDelay: 60 + 40 * index + 'ms' }}>
              <span className="relative inline-flex shrink-0">
                {/* A disc behind the head stands for the charter's ring: nothing here has an outline. */}
                <span aria-hidden="true" className={cn('absolute -inset-1 rounded-full group-hover:bg-kit-control', current === index && 'bg-kit-primary/25 group-hover:bg-kit-primary/25')} />
                <span className="relative inline-flex">{agent ? headOf(agent, 36)
                  : <span className="grid size-9 place-items-center rounded-full bg-kit-surface-4 text-kit-foreground"><Search aria-hidden="true" className="size-kit-icon-size" /></span>}</span>
              </span>
              <span className="max-w-full truncate">{agent ? agentLabel(agent) : name}</span>
            </span>
          </div>;
        })}
      </div>
    </>}
    <button ref={fab} type="button" aria-label={label} aria-expanded={open} aria-haspopup="listbox" aria-controls={open ? id : undefined}
      aria-keyshortcuts={shortcut ? 'Alt+' + shortcut : undefined}
      onMouseDown={event => event.preventDefault()} onClick={open ? close : show}
      className={cn('relative flex size-kit-fab-size items-center justify-center rounded-full shadow-kit-2 [--kit-fill:var(--kit-surface-3)]', KIT_FILL, KIT_FOCUS, KIT_PRESS)}>
      {open ? <X aria-hidden="true" className="size-5" />
        : agents.slice(0, 2).map(agent => <span key={agent.name} className="inline-flex [&+span]:-ml-2">{headOf(agent, 24)}</span>)}
      {!open && !!waiting && <span className="absolute right-0.5 top-0.5 grid h-kit-badge-size min-w-kit-badge-size place-items-center rounded-kit-chip bg-kit-warning px-1 text-kit-micro font-[650] tabular-nums text-kit-primary-foreground">{waiting}</span>}
    </button>
  </div>, document.body);
}
