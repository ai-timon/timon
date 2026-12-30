'use client';

import { useEffect, useRef, useState } from 'react';
import { Menu, type MenuProps } from './menu';
import type { Point } from './popover';

const HOLD_MS = 500;
const MOVE_LIMIT = 10;

export type ContextMenuProps = MenuProps;

export function ContextMenu({ open, onOpenChange, ...props }: ContextMenuProps) {
  const [point, setPoint] = useState<Point>();
  const hold = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const start = useRef<Point | null>(null);
  const cancel = () => { clearTimeout(hold.current); start.current = null; };
  useEffect(() => cancel, []);
  function show(target: HTMLElement, at: Point) {
    cancel();
    target.focus();
    setPoint(at);
    onOpenChange?.(true);
  }
  return (
    <Menu {...props} context point={point} open={open ?? !!point} onOpenChange={next => {
      if (!next) setPoint(undefined);
      onOpenChange?.(next);
    }} triggerEvents={{
      onContextMenu: e => {
        e.preventDefault();
        if (!(open ?? !!point)) show(e.currentTarget, { x: e.clientX, y: e.clientY });
      },
      onKeyDown: e => {
        if (e.key !== 'ContextMenu' && !(e.shiftKey && e.key === 'F10')) return;
        e.preventDefault();
        const rect = e.currentTarget.getBoundingClientRect();
        show(e.currentTarget, { x: rect.left, y: rect.bottom });
      },
      onPointerDown: e => {
        cancel();
        if (e.pointerType !== 'touch') return;
        const target = e.currentTarget;
        const at = { x: e.clientX, y: e.clientY };
        start.current = at;
        hold.current = setTimeout(() => show(target, at), HOLD_MS);
      },
      onPointerMove: e => {
        const at = start.current;
        if (at && Math.hypot(e.clientX - at.x, e.clientY - at.y) > MOVE_LIMIT) cancel();
      },
      onPointerUp: cancel, onPointerCancel: cancel, onPointerLeave: cancel,
    }} />
  );
}
