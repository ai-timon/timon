'use client';

import { useId, type ComponentProps, type ReactElement, type ReactNode } from 'react';
import { cn } from '../cn';
import { choiceInput, choiceMark, choiceRow } from './checkbox';
import { description, FieldMessages, type FieldCopy } from './input-field';

export interface RadioProps extends ComponentProps<'fieldset'>, FieldCopy {
  options: readonly { value: string; label: ReactNode; help?: ReactNode; disabled?: boolean }[];
  value?: string;
  defaultValue?: string;
  required?: boolean;
  onValueChange?: (value: string) => void;
}

export function Radio({ id, name, label, help, error, options, value, defaultValue, required, onValueChange, className, ...props }: RadioProps): ReactElement {
  const generated = useId();
  const group = id ?? generated;
  return (
    <fieldset {...props} id={group} role="radiogroup" aria-required={required}
      aria-invalid={error ? true : props['aria-invalid']}
      aria-describedby={description(group, { help, error }, props['aria-describedby'])}
      className={cn('min-w-0 text-kit-foreground', className)}>
      <legend className="mb-3 text-kit-ui font-semibold">{label}</legend>
      <div className="flex flex-col gap-3">
        {options.map((option, index) => {
          const field = group + '-' + index;
          return (
            <label key={option.value} className={choiceRow}>
              <span className="relative flex min-h-6 shrink-0 items-center justify-center">
                <input type="radio" name={name ?? group} value={option.value} disabled={option.disabled} required={required}
                  aria-labelledby={field + '-label'} aria-describedby={option.help ? field + '-help' : undefined}
                  aria-invalid={error ? true : undefined}
                  checked={value === undefined ? undefined : value === option.value}
                  defaultChecked={value !== undefined || defaultValue === undefined ? undefined : defaultValue === option.value}
                  onChange={() => onValueChange?.(option.value)} className={cn(choiceInput, 'rounded-full')} />
                <span aria-hidden="true" className={cn(choiceMark, 'size-1.5 rounded-full bg-current')} />
              </span>
              <span className="flex min-w-0 flex-col gap-1">
                <span id={field + '-label'} className="flex min-h-6 items-center">{option.label}</span>
                <FieldMessages id={field} help={option.help} />
              </span>
            </label>
          );
        })}
        <FieldMessages id={group} help={help} error={error} />
      </div>
    </fieldset>
  );
}
