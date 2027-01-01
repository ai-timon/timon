'use client';

import { useId, useState, type ReactNode } from 'react';
import { cn } from '../cn';
import { CloseButton } from './dialog-close';
import { Layer, SLIDE, type LayerProps } from './dialog-layer';
import { SheetHandle } from './sheet-handle';

export interface SheetProps extends LayerProps {
  title: ReactNode;
  variant?: 'content' | 'tall' | 'over-keyboard';
  /**
   * `title` drops the cross when the actions already hold a way out; `hidden`
   * leaves only the handle, for a list that explains itself (a menu). The title
   * still names the sheet for a screen reader, which keeps its close button.
   */
  header?: 'full' | 'title' | 'hidden';
  /** Above the title: the picto of an alert. */
  icon?: ReactNode;
  actions?: ReactNode;
  scene?: ReactNode;
}

export function Sheet({ title, variant = 'content', header = 'full', icon, scene, actions, children, className, busy, onOpenChange, ...props }: SheetProps) {
  const id = useId();
  const [distance, setDistance] = useState(0);
  const close = () => onOpenChange(false);
  const heading = (
    <div className={header === 'hidden' ? 'sr-only' : 'flex shrink-0 items-start gap-2'}>
      <h2 id={id} className="min-w-0 flex-1 break-words text-kit-h2">{title}</h2>
      {/* The cross is a full target; it must not make the title's line taller. */}
      {header !== 'title' && <CloseButton className="-my-0.5 max-sm:-my-2.5 max-sm:-mr-3" disabled={busy} onClick={close} />}
    </div>
  );
  return (
    <Layer {...props} onOpenChange={onOpenChange} busy={busy} keepMounted aria-labelledby={id}
      placement="items-end" size={cn('w-full max-h-[90%]', variant === 'tall' && 'h-[90%]')}
      animation={cn(SLIDE, 'motion-safe:slide-in-from-bottom motion-safe:slide-out-to-bottom')}
      className={cn('gap-2 overflow-hidden rounded-t-kit-sheet px-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))]', className)}
      style={{ ...props.style, translate: distance ? '0 ' + distance + 'px' : undefined }}>
      {scene && <div className="relative -mx-4 mb-2 shrink-0 [&>section>div]:rounded-none">
        {scene}
        <div className="absolute inset-x-4 top-6">{heading}</div>
      </div>}
      <SheetHandle busy={busy} onDrag={setDistance} onClose={close} className={scene ? 'absolute inset-x-0 top-0' : '-mx-4'} />
      {icon && <div className="shrink-0">{icon}</div>}
      {!scene && heading}
      {/* The room a field's focus ring needs: a scroller clips on both axes. */}
      <div className="-m-1 min-h-0 overflow-y-auto overscroll-contain scroll-p-4 p-1">{children}</div>
      {actions && <div className="mt-4 flex shrink-0 flex-col gap-2 [&_button]:min-h-kit-touch-target [&_button]:w-full">{actions}</div>}
    </Layer>
  );
}
