'use client';

import { useId, type ComponentProps, type ReactElement, type ReactNode } from 'react';
import { CircleAlert } from 'lucide-react';
import { t } from '@/lib/i18n';
import { cn } from '../cn';
import { description, fieldClass, InputField, type FieldCopy } from './input-field';

export interface InputProps extends Omit<ComponentProps<'input'>, 'size'>, Omit<FieldCopy, 'label'> {
  /** Omit when a SettingsRow names the field through `aria-labelledby`. */
  label?: ReactNode;
  /** `sm`: the height of a small Select, at the end of a SettingsRow. */
  size?: 'md' | 'sm';
  icon?: ReactNode;
  /** A trailing icon action, such as Copy. */
  end?: ReactNode;
  loading?: boolean;
}

export function Input({ label, size = 'md', help, error, icon, end, loading, id, type = 'text', className, onKeyDown, ...props }: InputProps): ReactElement {
  const generated = useId();
  const field = id ?? generated;
  return (
    <InputField id={field} label={label} help={help} error={error} marked required={props.required}>
      <div className="relative flex min-w-0 items-center">
        {icon && <span aria-hidden="true" className="pointer-events-none absolute start-4 text-kit-muted-foreground [&_svg]:size-kit-icon-size [&_svg]:stroke-[1.75]">{icon}</span>}
        <input {...props} id={field} type={type}
          aria-invalid={error ? true : props['aria-invalid']}
          aria-describedby={description(field, { help, error }, props['aria-describedby'])}
          aria-busy={loading || undefined}
          className={cn(fieldClass(error, props.readOnly), 'kit-coarse:text-base', size === 'sm' && 'h-kit-button-height-sm px-3', icon && 'ps-[calc(var(--kit-icon-size)+1.5rem)]',
            error ? 'pe-[calc(var(--kit-icon-size)+1.5rem)]' : loading ? 'pe-[calc(38%+1.5rem)]' : end && 'pe-12', className)}
          onKeyDown={(event) => {
            onKeyDown?.(event);
            const input = event.currentTarget;
            if (event.defaultPrevented || event.nativeEvent.isComposing || event.key !== 'Escape' ||
                type !== 'search' || input.readOnly || input.disabled || !input.value) return;
            event.preventDefault();
            // The browser's editing operation also notifies a controlled field.
            input.setRangeText('', 0, input.value.length);
            input.dispatchEvent(new Event('input', { bubbles: true }));
          }} />
        {error ? <CircleAlert aria-hidden="true" strokeWidth={1.75} className="pointer-events-none absolute end-4 size-kit-icon-size text-kit-destructive" /> :
          loading ? <span role="status" className="pointer-events-none absolute end-4 max-w-[38%] truncate text-kit-micro text-kit-muted-foreground">{t('kitActions.searching')}</span> :
            end && <span className="absolute end-1">{end}</span>}
      </div>
    </InputField>
  );
}
