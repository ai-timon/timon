import type { ReactElement, ReactNode } from 'react';
import { CircleAlert } from 'lucide-react';
import { t } from '@/lib/i18n';
import { cn } from '../cn';
import { KIT_DISABLED, KIT_FILL, KIT_FOCUS } from '../states';

export interface FieldCopy {
  label: ReactNode;
  help?: ReactNode;
  /** Supply only after blur or a submit attempt. */
  error?: ReactNode;
}

export function description(id: string, { help, error }: Pick<FieldCopy, 'help' | 'error'>, ...extra: (string | undefined)[]): string | undefined {
  return [error && id + '-error', help && id + '-help', ...extra].filter(Boolean).join(' ') || undefined;
}

export function FieldMessages({ id, help, error }: Pick<FieldCopy, 'help' | 'error'> & { id: string }): ReactElement {
  return (
    <>
      {error && <span id={id + '-error'} className="flex items-start gap-1 text-kit-small font-medium text-kit-destructive">
        <CircleAlert aria-hidden="true" className="mt-0.5 size-kit-icon-size-sm shrink-0" />{error}
      </span>}
      {help && <span id={id + '-help'} className="text-kit-small text-kit-muted-foreground">{help}</span>}
    </>
  );
}

export function InputField({ id, label, required, children, ...messages }: FieldCopy & {
  id: string;
  required?: boolean;
  children: ReactNode;
}): ReactElement {
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <label id={id + '-label'} htmlFor={id} className="text-kit-ui text-kit-foreground">
        {label}{required && <span className="ms-2 text-kit-small text-kit-muted-foreground"> {t('kitActions.required')}</span>}
      </label>
      {children}
      <FieldMessages id={id} {...messages} />
    </div>
  );
}

export function fieldClass(error: ReactNode, readOnly = false): string {
  return cn(
    'w-full min-w-0 appearance-none rounded-kit-control px-4 h-kit-control-height kit-coarse:min-h-kit-touch-target',
    'text-kit-ui font-normal text-kit-foreground caret-kit-primary placeholder:text-kit-faint-foreground',
    KIT_FOCUS, KIT_DISABLED, KIT_FILL,
    error ? '[--kit-fill:color-mix(in_srgb,var(--kit-destructive)_var(--kit-status-tint),transparent)]' :
      readOnly ? '[--kit-fill:transparent] text-kit-foreground-2' : '[--kit-fill:var(--kit-surface-sunken)]',
  );
}
