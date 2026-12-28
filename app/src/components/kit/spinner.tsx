import type { ReactElement } from 'react';
import { LoaderCircle } from 'lucide-react';
import { cn } from './cn';

/**
 * The spinner a busy control shows in the place of its content. A part, not a
 * component of its own: whoever holds it carries `aria-busy` and keeps its name.
 * Under reduced motion it turns slowly rather than stopping: stopped, it would
 * no longer say that something is going on.
 */
export function Spinner({ className }: { className?: string }): ReactElement {
  return (
    <LoaderCircle
      aria-hidden="true"
      className={cn('size-kit-icon-size-sm shrink-0 animate-spin motion-reduce:[animation-duration:2s]', className)}
    />
  );
}
