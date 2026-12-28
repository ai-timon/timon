'use client';

import { useId, type ReactNode } from 'react';
import { cn } from '../cn';
import { CloseButton } from './dialog-close';
import { FORM_FIELD, Layer, SLIDE, usePhone, type LayerProps } from './dialog-layer';
import { Sheet } from './sheet';

export interface DrawerProps extends LayerProps {
  title: ReactNode;
  actions?: ReactNode;
  variant?: 'modal' | 'non-modal';
}

export function Drawer({ title, actions, variant = 'non-modal', children, className, ...props }: DrawerProps) {
  const id = useId();
  const modal = variant === 'modal';
  const field = modal ? FORM_FIELD : undefined;
  if (usePhone()) return <Sheet initialFocus={field} {...props} className={className} variant="tall" title={title} actions={actions}>
    <div className="flex flex-col gap-4">{children}</div>
  </Sheet>;
  return (
    <Layer modal={modal} dismissOnScrim={false} initialFocus={field} {...props} role={modal ? 'dialog' : 'complementary'} aria-labelledby={id}
      placement="justify-end p-kit-island-gap" size="w-kit-drawer-width" animation={cn(SLIDE, 'motion-safe:slide-in-from-right motion-safe:slide-out-to-right')}
      className={cn('gap-4 rounded-kit-island py-4 pl-5 pr-4', className)}>
      <div className="flex shrink-0 items-center justify-between gap-2">
        <h2 className="truncate text-kit-title" id={id}>{title}</h2>
        <CloseButton disabled={props.busy} onClick={() => props.onOpenChange(false)} />
      </div>
      {/* The room a field's focus ring needs: a scroller clips on both axes. */}
      <div className="-m-1 flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-1">{children}</div>
      {actions && <div className="flex shrink-0 justify-end gap-2">{actions}</div>}
    </Layer>
  );
}
