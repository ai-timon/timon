'use client';

import { useId, useRef, useState, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { t } from '@/lib/i18n';
import { cn } from '../cn';
import { KIT_FILL, KIT_FOCUS_INSET, KIT_PRESS, KIT_DISABLED } from '../states';
import { Layer, SLIDE, type LayerProps } from './dialog-layer';

export interface SheetProps extends LayerProps {
  title: ReactNode;
  variant?: 'content' | 'tall' | 'over-keyboard';
  actions?: ReactNode;
  scene?: ReactNode;
}

export const CLOSE = cn('inline-flex size-kit-touch-target shrink-0 items-center justify-center rounded-kit-control text-kit-foreground-2 [--kit-fill:transparent] kit-hover:text-kit-foreground', KIT_FILL, KIT_FOCUS_INSET, KIT_PRESS, KIT_DISABLED);
const DRAG_DISTANCE = 72;

export function Sheet({ title, variant = 'content', scene, actions, children, className, busy, onOpenChange, ...props }: SheetProps) {
  const id = useId();
  const start = useRef<number | null>(null);
  const [distance, setDistance] = useState(0);
  return (
    <Layer {...props} onOpenChange={onOpenChange} busy={busy} keepMounted aria-labelledby={id}
      placement="items-end" animation={cn(SLIDE, 'w-full max-h-[90%] motion-safe:slide-in-from-bottom motion-safe:slide-out-to-bottom', variant === 'tall' && 'h-[90%]')}
      className={cn('overflow-hidden rounded-t-kit-sheet px-4 pb-[calc(1rem+env(safe-area-inset-bottom))]', className)}
      style={{ ...props.style, translate: distance ? '0 ' + distance + 'px' : undefined }}>
      {scene && <div className="-mx-4 h-kit-scene-height-create shrink-0">{scene}</div>}
      <div aria-hidden="true" className={cn('flex h-6 shrink-0 touch-none items-center justify-center', scene && 'absolute inset-x-0 top-0')}
        onPointerDown={e => {
          if (busy || e.button !== 0) return;
          start.current = e.clientY;
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={e => { if (start.current !== null) setDistance(Math.max(0, e.clientY - start.current)); }}
        onPointerCancel={() => { start.current = null; setDistance(0); }}
        onPointerUp={e => {
          if (!busy && start.current !== null && e.clientY - start.current >= DRAG_DISTANCE) onOpenChange(false);
          start.current = null;
          setDistance(0);
        }}>
        <span className="h-kit-sheet-handle-height w-kit-sheet-handle-width rounded-kit-chip bg-kit-foreground/[.28]" />
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <h2 id={id} className="min-w-0 flex-1 truncate text-kit-h2">{title}</h2>
        <button type="button" className={CLOSE} disabled={busy} aria-label={t('kitOverlays.close')} onClick={() => onOpenChange(false)}><X className="size-kit-icon-size" /></button>
      </div>
      {/* The room a field's focus ring needs: a scroller clips on both axes. */}
      <div className="-m-1 min-h-0 overflow-y-auto overscroll-contain scroll-p-4 p-1">{children}</div>
      {actions && <div className="mt-4 flex shrink-0 flex-col gap-2 [&_button]:min-h-kit-touch-target [&_button]:w-full">{actions}</div>}
    </Layer>
  );
}
