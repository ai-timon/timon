'use client';

import { useId, useLayoutEffect, useRef, useState, type ComponentProps, type ReactElement, type ReactNode, type RefObject } from 'react';
import { Slot } from '@radix-ui/react-slot';
import { placePopover, POPOVER_GAP } from '@/lib/popover-placement';
import { cn } from '../cn';
import { KIT_FOCUS, KIT_FOCUS_INSET } from '../states';
import { CONTROLS, Portal, usePhone } from './dialog-layer';
import { Sheet } from './sheet';

export type Point = { x: number; y: number };

export function useAnchor(anchor: RefObject<HTMLElement | null>, panel: RefObject<HTMLDivElement | null>, open: boolean, point?: Point, gap?: number) {
  useLayoutEffect(() => {
    const target = anchor.current;
    const node = panel.current;
    if (!target || !node || !open) return;
    const move = () => {
      const box = target.getBoundingClientRect();
      const bounds = point ? { left: point.x, right: point.x, top: point.y, bottom: point.y } : box;
      const { side, top, bottom, left, maxHeight } = placePopover(bounds, { width: window.innerWidth, height: window.innerHeight },
        { width: node.offsetWidth, maxHeight: node.scrollHeight, align: 'start' });
      const offset = (gap ?? POPOVER_GAP) - POPOVER_GAP;
      Object.assign(node.style, {
        left: left + 'px', top: top === undefined ? '' : top + offset + 'px',
        bottom: bottom === undefined ? '' : bottom + offset + 'px', maxHeight: Math.max(0, maxHeight - offset) + 'px',
        transformOrigin: side === 'above' ? 'bottom left' : 'top left',
      });
    };
    move();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(move);
    observer?.observe(node);
    if (node.firstElementChild) observer?.observe(node.firstElementChild);
    observer?.observe(target);
    window.addEventListener('resize', move);
    document.addEventListener('scroll', move, true);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', move);
      document.removeEventListener('scroll', move, true);
    };
  }, [open, point, gap, anchor, panel]);
}

export interface PopoverProps extends Omit<ComponentProps<'div'>, 'title'> {
  trigger: ReactElement;
  title: ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Draws the open panel under its trigger, in the page. For a preview or a guide. */
  inline?: boolean;
}

const PANEL = 'overflow-auto rounded-kit-menu bg-kit-surface-3 text-kit-ui text-kit-foreground shadow-kit-2';

type FloatingProps = PopoverProps & {
  menu?: boolean;
  point?: Point;
  context?: boolean;
  triggerEvents?: ComponentProps<'div'>;
  focusLast?: boolean;
  triggerRef?: RefObject<HTMLElement | null>;
};

function firstControl(node: HTMLElement, menu?: boolean, last?: boolean) {
  const items = node.querySelectorAll<HTMLElement>(menu ? '[role^="menuitem"]' : CONTROLS);
  return items[last ? items.length - 1 : 0] ?? null;
}

function Panel({ anchor, point, focusLast, menu, close, className, children, ...props }: Omit<FloatingProps, 'trigger' | 'title'> & {
  anchor: RefObject<HTMLElement | null>; close: () => void;
}) {
  const panel = useRef<HTMLDivElement>(null);
  useAnchor(anchor, panel, true, point);
  useLayoutEffect(() => {
    const node = panel.current!;
    (firstControl(node, menu, focusLast) ?? node).focus();
  }, [menu, focusLast]);
  useLayoutEffect(() => {
    const outside = (e: Event) => {
      if (e.target instanceof Node && !panel.current?.contains(e.target) && !anchor.current?.contains(e.target)) close();
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
    };
  }, [anchor, close]);
  return (
    <div ref={panel} tabIndex={-1} className={cn('fixed z-[60] max-w-[calc(100vw-1rem)]', PANEL, 'motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-[.97] motion-safe:duration-kit-fast', KIT_FOCUS_INSET)}
      onKeyDown={event => {
        if (event.defaultPrevented || event.nativeEvent.isComposing || !['Escape', 'Tab'].includes(event.key)) return;
        const edge = firstControl(panel.current!, false, !event.shiftKey);
        if (event.key === 'Escape' || (event.key === 'Tab' && (menu || !edge || edge === event.target))) {
          if (event.key === 'Escape') event.preventDefault();
          anchor.current?.focus();
          close();
        }
      }}>
      <div {...props} className={cn('p-3', className)}>{children}</div>
    </div>
  );
}

export function Popover({ trigger, title, open, onOpenChange, point, context, triggerEvents, triggerRef, menu, focusLast, inline, id, children, ...props }: FloatingProps) {
  const [local, setLocal] = useState(false);
  const expanded = open ?? local;
  const ownAnchor = useRef<HTMLElement>(null);
  const anchor = triggerRef ?? ownAnchor;
  const phone = usePhone();
  const uid = useId();
  const panelId = id ?? uid;
  const titleId = uid + '-title';
  function change(next: boolean) {
    setLocal(next);
    onOpenChange?.(next);
  }
  if (inline) return (
    <div className="grid min-w-0 max-w-full justify-items-start gap-2">
      {trigger}
      <div className={cn('max-w-full', PANEL)}>
        <div {...props} id={panelId} role={menu ? 'menu' : 'group'} aria-labelledby={titleId} className={cn('p-3', props.className)}>
          <span id={titleId} className="sr-only">{title}</span>
          {children}
        </div>
      </div>
    </div>
  );
  return (
    <>
      <Slot ref={anchor} aria-haspopup={menu ? 'menu' : 'dialog'} aria-expanded={expanded} aria-controls={expanded ? panelId : undefined}
        className={KIT_FOCUS} onClick={context ? undefined : () => change(!expanded)} {...triggerEvents}>{trigger}</Slot>
      {phone ? (
        <Sheet open={expanded} onOpenChange={change} header={menu ? 'hidden' : 'full'} title={<span id={titleId}>{title}</span>}
          initialFocus={content => firstControl(content.querySelector<HTMLElement>('[data-popup]')!, menu, focusLast)}>
          <div {...props} data-popup="" id={panelId} role={menu ? 'menu' : undefined} aria-labelledby={menu ? titleId : undefined}>{children}</div>
        </Sheet>
      ) : expanded && (
        <Portal anchor={anchor.current}>
          <Panel {...props} anchor={anchor} point={point} focusLast={focusLast} menu={menu} close={() => change(false)}
            id={panelId} role={menu ? 'menu' : 'dialog'} aria-labelledby={titleId}>
            <span id={titleId} className="sr-only">{title}</span>
            {children}
          </Panel>
        </Portal>
      )}
    </>
  );
}
