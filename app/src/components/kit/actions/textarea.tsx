'use client';

import { useId, useState, type ComponentProps, type ReactElement, type ReactNode } from 'react';
import { t } from '@/lib/i18n';
import { cn } from '../cn';
import { KIT_FIELD_FILL, KIT_FOCUS } from '../states';
import { description, fieldClass, fieldFill, InputField, type FieldCopy } from './input-field';

const WARNING_FRACTION = 0.9;

export type TextareaProps = ComponentProps<'textarea'> & Omit<FieldCopy, 'label'> & {
  /** Omit when a SettingsRow names the field through `aria-labelledby`. */
  label?: ReactNode;
  /** A few words at the foot of the field, facing the counter: "Plain text". */
  note?: ReactNode;
} & (
  | { variant?: 'default'; limit?: never }
  | { variant: 'with-counter'; /** A soft limit, unlike native maxLength. */ limit: number }
);

export function Textarea({ label, help, error, note, variant, limit, rows = 3, id, className, onChange, ...props }: TextareaProps): ReactElement {
  const generated = useId();
  const field = id ?? generated;
  const [length, setLength] = useState(String(props.defaultValue ?? '').length);
  const count = props.value == null ? length : String(props.value).length;
  const over = limit !== undefined && count > limit;
  const near = limit !== undefined && count >= WARNING_FRACTION * limit;
  const counted = variant === 'with-counter';
  const foot = counted || note != null;
  const area = (
    <textarea {...props} id={field} rows={Math.max(3, rows)}
      aria-invalid={error ? true : props['aria-invalid']}
      aria-describedby={description(field, { help, error }, props['aria-describedby'], note != null ? field + '-note' : undefined, limit !== undefined ? field + '-count' : undefined)}
      className={cn(fieldClass(error, props.readOnly), 'h-auto min-h-[calc(3lh+1.5rem)] resize-y rounded-kit-card py-3 text-kit-body kit-coarse:text-base',
        // The box around both draws the field: the text area is only its upper part.
        foot && 'block min-h-[3lh] rounded-none bg-transparent p-0 kit-hover:bg-transparent kit-press:bg-transparent focus-visible:outline-none disabled:opacity-100 aria-disabled:opacity-100', className)}
      onChange={(event) => {
        if (limit !== undefined && props.value == null) setLength(event.currentTarget.value.length);
        onChange?.(event);
      }} />
  );
  return (
    <InputField id={field} label={label} help={help} error={error} required={props.required}>
      {!foot ? area : (
        <div data-disabled={props.disabled || undefined} className={cn(
          'flex min-w-0 flex-col gap-2 rounded-kit-card px-4 py-3', KIT_FIELD_FILL, fieldFill(error, props.readOnly),
          'has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-kit-ring',
          props.disabled && 'cursor-not-allowed opacity-kit-disabled',
        )}>
          {area}
          <span className="flex justify-between gap-3 text-kit-micro text-kit-faint-foreground">
            <span id={field + '-note'}>{note}</span>
            {counted && <span id={field + '-count'} className={cn('tabular-nums', over ? 'text-kit-destructive' : near && 'text-kit-warning')}>
              {t('kitActions.counter', { count, limit })}
            </span>}
          </span>
          {counted && <span className="sr-only" aria-live="polite">
            {over ? t('kitActions.over') : near ? t('kitActions.near') : ''}
          </span>}
        </div>
      )}
    </InputField>
  );
}
