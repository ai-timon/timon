'use client';

import { useId, useState, type ComponentProps, type ReactElement } from 'react';
import { t } from '@/lib/i18n';
import { cn } from '../cn';
import { description, fieldClass, InputField, type FieldCopy } from './input-field';

const WARNING_FRACTION = 0.9;

export type TextareaProps = ComponentProps<'textarea'> & FieldCopy & (
  | { variant?: 'default'; limit?: never }
  | { variant: 'with-counter'; /** A soft limit, unlike native maxLength. */ limit: number }
);

export function Textarea({ label, help, error, variant, limit, rows = 3, id, className, onChange, ...props }: TextareaProps): ReactElement {
  const generated = useId();
  const field = id ?? generated;
  const [length, setLength] = useState(String(props.defaultValue ?? '').length);
  const count = props.value == null ? length : String(props.value).length;
  const over = limit !== undefined && count > limit;
  const near = limit !== undefined && count >= WARNING_FRACTION * limit;
  return (
    <InputField id={field} label={label} help={help} error={error} required={props.required}>
      <textarea {...props} id={field} rows={Math.max(3, rows)}
        aria-invalid={error ? true : props['aria-invalid']}
        aria-describedby={description(field, { help, error }, props['aria-describedby'], limit !== undefined ? field + '-count' : undefined)}
        className={cn(fieldClass(error, props.readOnly), 'h-auto min-h-[calc(3lh+1.5rem)] resize-y rounded-kit-card py-3 text-kit-body kit-coarse:text-base', className)}
        onChange={(event) => {
          if (limit !== undefined && props.value == null) setLength(event.currentTarget.value.length);
          onChange?.(event);
        }} />
      {variant === 'with-counter' && (
        <span className="self-end">
          <span id={field + '-count'} className={cn('text-kit-micro tabular-nums',
            over ? 'text-kit-destructive' : near ? 'text-kit-warning' : 'text-kit-faint-foreground')}>
            {t('kitActions.counter', { count, limit })}
          </span>
          <span className="sr-only" aria-live="polite">
            {over ? t('kitActions.over') : near ? t('kitActions.near') : ''}
          </span>
        </span>
      )}
    </InputField>
  );
}
