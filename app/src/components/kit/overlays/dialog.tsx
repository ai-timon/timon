'use client';

import { useId, type ReactNode } from 'react';
import { TriangleAlert } from 'lucide-react';
import { t } from '@/lib/i18n';
import { Button } from '../actions/button';
import { cn } from '../cn';
import { FORM_FIELD, Layer, usePhone, type LayerProps } from './dialog-layer';
import { Sheet } from './sheet';

export interface DialogProps extends LayerProps {
  variant?: 'confirm' | 'alert' | 'form' | 'creation';
  title: ReactNode;
  description?: ReactNode;
  scene?: ReactNode;
  error?: ReactNode;
  action: string;
  onAction: (data: FormData) => void;
}

export function Dialog({ variant = 'confirm', title, description, scene, error, action, onAction, busy, children, className, ...props }: DialogProps) {
  const id = useId();
  const phone = usePhone();
  const alert = variant === 'alert';
  const form = variant === 'creation' || variant === 'form';
  const shared = {
    dismissOnScrim: false, initialFocus: form ? FORM_FIELD : '[data-cancel]',
    ...props, busy, role: alert ? 'alertdialog' : 'dialog', 'aria-describedby': description ? id + '-description' : undefined,
  };
  const icon = alert && <span aria-hidden="true" className="grid size-10 place-items-center rounded-kit-chip bg-[color:color-mix(in_srgb,var(--kit-destructive)_var(--kit-status-tint),transparent)] text-kit-destructive"><TriangleAlert className="size-5" /></span>;
  const body = (
    <form id={id} className="flex flex-col gap-3 text-kit-body text-kit-foreground-2" onSubmit={event => {
      event.preventDefault();
      if (props.open && !busy) onAction(new window.FormData(event.currentTarget));
    }}>
      {description && <div id={id + '-description'}>{description}</div>}
      {children}
      {error && <div role="alert" className="text-kit-destructive">{error}</div>}
    </form>
  );
  const cancel = <Button data-cancel="" variant="ghost" size={phone ? 'lg' : 'md'} disabled={busy} onClick={() => props.onOpenChange(false)}>{t('kitOverlays.cancel')}</Button>;
  const submit = <Button form={id} type="submit" variant={alert ? 'danger' : 'primary'} size={phone ? 'lg' : 'md'} loading={busy}>{action}</Button>;
  if (phone) return (
    <Sheet {...shared} className={className} title={<>{icon}{title}</>} scene={scene} actions={<>{submit}{cancel}</>}>{body}</Sheet>
  );
  return (
    <Layer {...shared} aria-labelledby={id + '-title'} placement="items-center justify-center p-4"
      animation={cn('max-h-full data-[state=open]:animate-in data-[state=closed]:animate-out fade-in fade-out motion-safe:zoom-in-[.96] motion-safe:zoom-out-[.96] duration-kit-fast motion-safe:data-[state=open]:duration-kit-base ease-kit-out', form ? 'w-kit-dialog-width-lg' : 'w-kit-dialog-width')}
      className={cn('gap-3 overflow-y-auto rounded-kit-dialog p-6', className)}>
      {scene && <div className="-mx-6 -mt-6 h-kit-scene-height-create shrink-0">{scene}</div>}
      {icon}
      <h2 id={id + '-title'} className="text-kit-h2">{title}</h2>
      {body}
      <div className="mt-3 flex justify-end gap-2">{cancel}{submit}</div>
    </Layer>
  );
}
