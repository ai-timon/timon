'use client';

/**
 * What a provider's row unfolds to be filled in: a key, a model, a connection.
 * It opens under the row it is about, never in a second window over Settings,
 * and closes with its own Cancel or with Escape.
 */
import { useEffect, useId, useRef, type FormEvent, type KeyboardEvent, type ReactElement, type ReactNode } from 'react';
import { Button } from '@/components/kit/actions/button';
import { cn } from '@/components/kit/cn';
import { KIT_FOCUS } from '@/components/kit/states';
import { t } from '@/lib/i18n';

const FIELD = 'input:not(:disabled):not([type=hidden]):not([type=file]), select:not(:disabled), textarea:not(:disabled)';

export function RowForm({ title, description, children, submitLabel, disabled = false, busy = false, onSubmit, onClose, ...data }: {
  title: string;
  /** What the row cannot say. */
  description?: ReactNode;
  children: ReactNode;
  submitLabel: string;
  disabled?: boolean;
  busy?: boolean;
  onSubmit: () => void;
  onClose: () => void;
  [data: `data-${string}`]: string | boolean | undefined;
}): ReactElement {
  const id = useId();
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    const node = form.current;
    const opener = document.activeElement;
    // Nothing to fill in, only to read and accept: the form itself, never its button.
    (node?.querySelector<HTMLElement>(FIELD) ?? node)?.focus({ preventScroll: true });
    node?.scrollIntoView?.({ block: 'nearest' });
    return () => {
      // Only when the focus would be lost with the form.
      if (opener instanceof HTMLElement && opener.isConnected && (document.activeElement === document.body || node?.contains(document.activeElement))) opener.focus({ preventScroll: true });
    };
  }, []);
  return (
    <form {...data} ref={form} tabIndex={-1} aria-labelledby={id} className={cn('flex min-w-0 flex-col gap-4 rounded-kit-item py-2 motion-safe:animate-in motion-safe:fade-in motion-safe:duration-kit-fast', KIT_FOCUS)}
      onKeyDown={(event: KeyboardEvent) => {
        if (event.key !== 'Escape' || event.defaultPrevented || busy) return;
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }}
      onSubmit={(event: FormEvent) => {
        event.preventDefault();
        event.stopPropagation();
        if (!busy && !disabled) onSubmit();
      }}>
      <div className="flex flex-col gap-1">
        <h4 id={id} className="m-0 text-kit-ui font-semibold text-kit-foreground">{title}</h4>
        {description ? <div className="text-kit-small text-kit-muted-foreground">{description}</div> : null}
      </div>
      {children}
      <div className="flex flex-wrap justify-end gap-2">
        <Button size="sm" variant="ghost" disabled={busy} onClick={onClose}>{t('common.cancel')}</Button>
        <Button size="sm" variant="primary" type="submit" loading={busy} disabled={disabled}>{submitLabel}</Button>
      </div>
    </form>
  );
}
