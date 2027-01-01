'use client';

import { useEffect, useId, useRef, type ComponentProps, type ReactElement } from 'react';
import { t } from '@/lib/i18n';
import { Button } from '../actions/button';
import { cn } from '../cn';

export interface InlineConfirmProps extends Omit<ComponentProps<'div'>, 'children'> {
  /** What will happen, in one sentence. */
  message: string;
  /** The verb of the action: "Revoke". */
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
  /** `primary` for a step that can be undone. */
  variant?: 'danger' | 'primary';
  busy?: boolean;
}

/** Asks before a weighty step, where it was asked for, without opening a second window. */
export function InlineConfirm({ message, confirmLabel, onConfirm, onCancel, variant = 'danger', busy, className, onKeyDown, ...props }: InlineConfirmProps): ReactElement {
  const id = useId();
  const cancel = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const box = cancel.current?.closest('[role=alertdialog]');
    cancel.current?.focus({ preventScroll: true });
    box?.scrollIntoView?.({ block: 'nearest' });
    return () => {
      // Only when the focus would be lost with the question.
      if (before?.isConnected && (!document.activeElement || document.activeElement === document.body || box?.contains(document.activeElement))) before.focus({ preventScroll: true });
    };
  }, []);
  return (
    <div {...props} role="alertdialog" aria-labelledby={id}
      onKeyDown={(event) => {
        onKeyDown?.(event);
        if (event.key !== 'Escape' || event.defaultPrevented || busy) return;
        event.preventDefault(); event.stopPropagation(); onCancel();
      }}
      className={cn('flex flex-wrap items-center gap-2 rounded-kit-item py-2.5 pe-2.5 ps-3 motion-safe:animate-in motion-safe:fade-in motion-safe:duration-kit-fast',
        variant === 'danger' ? 'bg-[color:color-mix(in_srgb,var(--kit-destructive)_var(--kit-status-tint),transparent)]' : 'bg-kit-surface-3', className)}>
      <p id={id} className="min-w-48 flex-1 text-kit-ui text-kit-foreground">{message}</p>
      <div className="ms-auto flex gap-2">
        <Button ref={cancel} variant="ghost" size="sm" disabled={busy} onClick={onCancel}>{t('kitOverlays.cancel')}</Button>
        <Button variant={variant} size="sm" loading={busy} onClick={onConfirm}>{confirmLabel}</Button>
      </div>
    </div>
  );
}
