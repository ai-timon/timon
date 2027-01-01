'use client';

/**
 * A native select in the clothes of a kit field. The kit's own list is drawn
 * over the page, out of reach of the modal dialog these steps are on the full
 * page; the browser's is not, and it groups its options.
 */
import { useId, type ComponentProps, type ReactElement, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { fieldClass, InputField } from '@/components/kit/actions/input-field';
import { cn } from '@/components/kit/cn';

export function VaultSelect({ label, help, className, children, ...props }: ComponentProps<'select'> & {
  /** Omit with an `aria-label`. */
  label?: ReactNode;
  help?: ReactNode;
}): ReactElement {
  const id = useId();
  return (
    <InputField id={id} label={label} help={help}>
      <span className="relative flex min-w-0 items-center">
        <select {...props} id={id} aria-describedby={help ? id + '-help' : undefined} className={cn(fieldClass(undefined), 'truncate pe-10 kit-coarse:text-base', className)}>
          {children}
        </select>
        <ChevronDown aria-hidden strokeWidth={1.75} className="pointer-events-none absolute end-4 size-kit-icon-size-sm text-kit-muted-foreground" />
      </span>
    </InputField>
  );
}
