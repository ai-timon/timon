'use client';

import { useRef } from 'react';
import { cn } from '../cn';

const DRAG_DISTANCE = 72;

export interface SheetHandleProps {
  busy?: boolean;
  className?: string;
  /** How far the finger has pulled the sheet down, back to 0 when it lets go. */
  onDrag: (distance: number) => void;
  onClose: () => void;
}

/** The bar at the top of a sheet. A pointer only: Escape and the close button do the same for everyone else. */
export function SheetHandle({ busy, className, onDrag, onClose }: SheetHandleProps) {
  const start = useRef<number | null>(null);
  return (
    <div aria-hidden="true" className={cn('flex h-6 shrink-0 touch-none items-start justify-center pt-2', className)}
      onPointerDown={e => {
        if (busy || e.button !== 0) return;
        start.current = e.clientY;
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={e => { if (start.current !== null) onDrag(Math.max(0, e.clientY - start.current)); }}
      onPointerCancel={() => { start.current = null; onDrag(0); }}
      onPointerUp={e => {
        if (!busy && start.current !== null && e.clientY - start.current >= DRAG_DISTANCE) onClose();
        start.current = null;
        onDrag(0);
      }}>
      <span className="h-kit-sheet-handle-height w-kit-sheet-handle-width rounded-kit-chip bg-kit-foreground/[.28]" />
    </div>
  );
}
