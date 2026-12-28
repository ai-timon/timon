import type { ComponentProps, ReactElement } from 'react';
import { cn } from '../cn';

export interface KbdProps extends ComponentProps<'kbd'> {
  /** The search trigger already sits on a sunken surface. */
  sunken?: boolean;
}

export function Kbd({ sunken, className, ...props }: KbdProps): ReactElement {
  return (
    <kbd {...props} className={cn(
      'hidden h-5 items-center whitespace-nowrap rounded-kit-inline px-1.5 font-sans text-kit-micro text-kit-foreground-2 sm:inline-flex',
      sunken ? 'bg-kit-surface-3' : 'bg-kit-surface-sunken',
      className,
    )} />
  );
}
