'use client';

import { useId, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { t } from '@/lib/i18n';
import { cn } from '../cn';
import { FORM_FIELD, Layer, SLIDE, usePhone, type LayerProps } from './dialog-layer';
import { CLOSE, Sheet } from './sheet';

export interface DrawerProps extends LayerProps {
  title: ReactNode;
  actions?: ReactNode;
  variant?: 'modal' | 'non-modal';
}

export function Drawer({ title, actions, variant = 'non-modal', children, className, ...props }: DrawerProps) {
  const id = useId();
  const modal = variant === 'modal';
  const field = modal ? FORM_FIELD : undefined;
  if (usePhone()) return <Sheet initialFocus={field} {...props} className={className} variant="tall" title={title} actions={actions}>{children}</Sheet>;
  return (
    <Layer modal={modal} dismissOnScrim={false} initialFocus={field} {...props} role={modal ? 'dialog' : 'complementary'} aria-labelledby={id}
      placement="justify-end p-kit-island-gap" animation={cn(SLIDE, 'w-kit-drawer-width motion-safe:slide-in-from-right motion-safe:slide-out-to-right')}
      className={cn('gap-4 rounded-kit-island px-5 py-4', className)}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="truncate text-kit-title" id={id}>{title}</h2>
        <button type="button" disabled={props.busy} className={cn(CLOSE, 'size-8 kit-coarse:size-kit-touch-target')}
          aria-label={t('kitOverlays.close')} onClick={() => props.onOpenChange(false)}><X className="size-kit-icon-size" /></button>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto">{children}</div>
      {actions && <div className="flex justify-end gap-2">{actions}</div>}
    </Layer>
  );
}
