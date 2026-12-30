'use client';

import { useId, useImperativeHandle, useLayoutEffect, useRef, type ComponentProps, type ReactElement } from 'react';
import { Check } from 'lucide-react';
import { cn } from '../cn';
import { KIT_FOCUS } from '../states';
import { description, FieldMessages, type FieldCopy } from './input-field';

export interface CheckboxProps extends Omit<ComponentProps<'input'>, 'type' | 'checked'>, FieldCopy {
  checked?: boolean | 'mixed';
}

export const choiceRow = 'flex min-h-6 items-start gap-3 text-kit-ui text-kit-foreground kit-coarse:min-h-kit-touch-target kit-coarse:items-center has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-kit-disabled';
export const choiceInput = cn(
  'peer size-kit-check-size shrink-0 appearance-none bg-kit-control-off checked:bg-kit-primary aria-[invalid=true]:bg-kit-destructive',
  'kit-hover:brightness-110 motion-safe:kit-press:scale-[.94] motion-safe:transition-[background-color,transform] motion-safe:duration-kit-fast',
  'forced-colors:appearance-auto', KIT_FOCUS,
);
export const choiceMark = 'pointer-events-none absolute text-kit-primary-foreground opacity-0 peer-checked:opacity-100 motion-safe:transition-opacity motion-safe:duration-kit-fast forced-colors:hidden';

export function Checkbox({ label, help, error, id, checked, ref, className, onChange, ...props }: CheckboxProps): ReactElement {
  const generated = useId();
  const field = id ?? generated;
  const input = useRef<HTMLInputElement>(null);
  const mixed = checked === 'mixed';
  useImperativeHandle(ref, () => input.current!, []);
  useLayoutEffect(() => { input.current!.indeterminate = mixed; }, [mixed]);
  return (
    <label className={choiceRow}>
      <span className="relative flex min-h-6 shrink-0 items-center justify-center">
        <input {...props} type="checkbox" ref={input} id={field} checked={mixed ? false : checked}
          aria-labelledby={props['aria-labelledby'] ?? field + '-label'}
          aria-invalid={error ? true : props['aria-invalid']}
          aria-describedby={description(field, { help, error }, props['aria-describedby'])}
          className={cn(choiceInput, 'rounded-kit-inline indeterminate:bg-kit-primary', className)}
          onChange={(event) => {
            onChange?.(event);
            // Browsers clear indeterminate on activation even if the owner declines the change.
            if (mixed) event.currentTarget.indeterminate = true;
          }} />
        {mixed ? <span aria-hidden="true" className={cn(choiceMark, 'h-0.5 w-2 bg-current peer-indeterminate:opacity-100')} /> :
          <Check aria-hidden="true" strokeWidth={2.5} className={cn(choiceMark, 'size-kit-icon-size-sm')} />}
      </span>
      <span className="flex min-w-0 flex-col gap-1">
        <span id={field + '-label'} className="flex min-h-6 items-center">{label}</span>
        <FieldMessages id={field} help={help} error={error} />
      </span>
    </label>
  );
}
