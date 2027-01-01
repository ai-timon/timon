'use client';

import { useEffect, useId, useRef, useState, type ComponentProps, type ReactElement, type ReactNode } from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cn } from '../cn';
import { KIT_FOCUS } from '../states';
import { Portal, usePhone } from './dialog-layer';
import { useAnchor } from './popover';

const DELAY = 500;
const NEIGHBOUR_DELAY = 300;
const CROSS_GAP_MS = 150;
let lastHidden = -Infinity;

export interface TooltipProps extends Omit<ComponentProps<'div'>, 'children'> {
  children: ReactElement;
  label: string;
  shortcut?: ReactNode;
  /** Draws the bubble under its trigger, in the page. For a preview or a guide. */
  inline?: boolean;
}

const BUBBLE = 'flex h-7 items-center gap-2 whitespace-nowrap rounded-kit-inline bg-kit-surface-3 px-2.5 text-kit-small font-medium text-kit-foreground shadow-kit-2';

function Words({ label, shortcut }: Pick<TooltipProps, 'label' | 'shortcut'>) {
  return <>
    <span className="truncate">{Array.from(label).slice(0, 40).join('')}</span>
    {shortcut && <span className="text-kit-muted-foreground">{shortcut}</span>}
  </>;
}

function Hint({ anchor, children, ...props }: ComponentProps<'div'> & { anchor: React.RefObject<HTMLElement | null> }) {
  const panel = useRef<HTMLDivElement>(null);
  useAnchor(anchor, panel, true, undefined, 8);
  return <div ref={panel} className="fixed z-[70] max-w-[calc(100vw-1rem)]"><div {...props}>{children}</div></div>;
}

export function Tooltip({ children, label, shortcut, inline, className, id, ...props }: TooltipProps) {
  const phone = usePhone();
  const uid = useId();
  const anchor = useRef<HTMLElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [shown, setShown] = useState(false);
  const stop = () => clearTimeout(timer.current);
  function hide() {
    stop();
    setShown(false);
  }
  const visible = shown && !phone;
  useEffect(() => {
    if (phone) setShown(false);
    if (!visible) return stop;
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape') { e.preventDefault(); hide(); }
    }
    document.addEventListener('keydown', escape, true);
    return () => {
      stop();
      lastHidden = Date.now();
      document.removeEventListener('keydown', escape, true);
    };
  }, [visible, phone]);
  if (inline) return <span className="inline-grid max-w-full justify-items-start gap-2">
    {children}
    <span {...props} id={id ?? uid} role="tooltip" className={cn(BUBBLE, 'max-w-full', className)}><Words label={label} shortcut={shortcut} /></span>
  </span>;
  return (
    <>
      <Slot ref={anchor} className={KIT_FOCUS} aria-describedby={visible ? id ?? uid : undefined}
        onFocus={() => { stop(); if (!phone) setShown(true); }} onBlur={hide}
        onPointerEnter={event => {
          if (phone || event.pointerType === 'touch') return;
          stop();
          timer.current = setTimeout(() => setShown(true), Date.now() - lastHidden < NEIGHBOUR_DELAY ? 0 : DELAY);
        }}
        onPointerLeave={() => { stop(); if (document.activeElement !== anchor.current) timer.current = setTimeout(hide, CROSS_GAP_MS); }}>
        {children}
      </Slot>
      {visible && <Portal passive anchor={anchor.current}>
        <Hint {...props} anchor={anchor} id={id ?? uid} role="tooltip" onPointerEnter={stop} onPointerLeave={hide}
          className={cn(BUBBLE, 'motion-safe:animate-in motion-safe:fade-in motion-safe:duration-kit-fast', className)}>
          <Words label={label} shortcut={shortcut} />
        </Hint>
      </Portal>}
    </>
  );
}
