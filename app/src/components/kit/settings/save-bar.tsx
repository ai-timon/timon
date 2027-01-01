import type { ComponentProps, ReactElement } from 'react';
import { t } from '@/lib/i18n';
import { Button } from '../actions/button';
import { cn } from '../cn';

export interface SaveBarProps extends Omit<ComponentProps<'div'>, 'children'> {
  /** How many changes wait. */
  count: number;
  onSave: () => void;
  onCancel: () => void;
  saving?: boolean;
  /** A change is invalid: saving waits for it to be fixed. */
  blocked?: boolean;
}

/** Floats over a page while changes wait to be applied together. The caller places it. */
export function SaveBar({ count, onSave, onCancel, saving, blocked, className, ...props }: SaveBarProps): ReactElement {
  return (
    <div {...props} role="region" aria-label={t('kitSettings.unsaved')}
      className={cn('inline-flex max-w-full items-center gap-2 rounded-kit-control bg-kit-surface-3 py-1.5 pe-1.5 ps-4 shadow-kit-3 motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2 motion-safe:duration-kit-base', className)}>
      <span role="status" className="me-2 truncate text-kit-ui text-kit-foreground-2">{t('kitSettings.changes', { count })}</span>
      <Button variant="ghost" disabled={saving} onClick={onCancel}>{t('kitOverlays.cancel')}</Button>
      <Button variant="primary" loading={saving} disabled={blocked} onClick={onSave}>{t('kitSettings.save')}</Button>
    </div>
  );
}
