'use client';

import { useId, type ReactNode } from 'react';
import { TriangleAlert } from 'lucide-react';
import { t } from '@/lib/i18n';
import { Button } from '../actions/button';
import { cn } from '../cn';
import { CloseButton } from './dialog-close';
import { FORM_FIELD, Layer, usePhone, type LayerProps } from './dialog-layer';
import { Sheet } from './sheet';

export interface DialogProps extends LayerProps {
  variant?: 'confirm' | 'alert' | 'form' | 'creation';
  title: ReactNode;
  description?: ReactNode;
  /** The picto of an alert, a warning sign unless the action has its own (a bin). */
  icon?: ReactNode;
  scene?: ReactNode;
  error?: ReactNode;
  action: string;
  onAction: (data: FormData) => void;
}

export function Dialog({ variant = 'confirm', title, description, icon, scene, error, action, onAction, busy, children, className, ...props }: DialogProps) {
  const id = useId();
  const phone = usePhone();
  const alert = variant === 'alert';
  const form = variant === 'creation' || variant === 'form';
  const shared = {
    dismissOnScrim: false, initialFocus: form ? FORM_FIELD : '[data-cancel]',
    ...props, busy, role: alert ? 'alertdialog' : 'dialog', 'aria-describedby': description ? id + '-description' : undefined,
  };
  const badge = alert && <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-kit-chip bg-[color:color-mix(in_srgb,var(--kit-destructive)_var(--kit-status-tint),transparent)] text-kit-destructive [&_svg]:size-5">{icon ?? <TriangleAlert />}</span>;
  const body = (
    <form id={id} className="flex flex-col gap-3 text-kit-body text-kit-foreground-2" onSubmit={event => {
      event.preventDefault();
      if (props.open && !busy) onAction(new window.FormData(event.currentTarget));
    }}>
      {description && <div id={id + '-description'} className="text-pretty">{description}</div>}
      {children}
      {error && <div role="alert" className="text-kit-destructive">{error}</div>}
    </form>
  );
  const cancel = <Button data-cancel="" variant="ghost" size={phone ? 'lg' : 'md'} disabled={busy} onClick={() => props.onOpenChange(false)}>{t('kitOverlays.cancel')}</Button>;
  const submit = <Button form={id} type="submit" variant={alert ? 'danger' : 'primary'} size={phone ? 'lg' : 'md'} loading={busy}>{action}</Button>;
  // The creation form keeps its cross in the sky, so its foot holds the one action.
  if (phone) return (
    <Sheet {...shared} className={className} header={scene ? 'full' : 'title'} icon={badge} title={title} scene={scene}
      actions={<>{submit}{!scene && cancel}</>}>{body}</Sheet>
  );
  const heading = <h2 id={id + '-title'} className="min-w-0 break-words text-kit-h2">{title}</h2>;
  return (
    <Layer {...shared} aria-labelledby={id + '-title'} placement="items-center justify-center p-4"
      size={cn('max-h-full', form ? 'w-kit-dialog-width-lg' : 'w-kit-dialog-width')}
      animation="data-[state=open]:animate-in data-[state=closed]:animate-out fade-in fade-out motion-safe:zoom-in-[.96] motion-safe:zoom-out-[.96] duration-kit-fast motion-safe:data-[state=open]:duration-kit-base ease-kit-out"
      className={cn('gap-2 overflow-y-auto rounded-kit-dialog', scene ? 'p-5' : 'p-6', className)}>
      {scene ? <div className="relative -mx-5 -mt-5 mb-2 shrink-0 [&>section>div]:rounded-none">
        {scene}
        <div className="absolute inset-x-5 top-4 flex items-center justify-between gap-2">
          {heading}
          <CloseButton disabled={busy} onClick={() => props.onOpenChange(false)} />
        </div>
      </div> : <>{badge}{heading}</>}
      {body}
      <div className="mt-4 flex shrink-0 justify-end gap-2">{cancel}{submit}</div>
    </Layer>
  );
}
