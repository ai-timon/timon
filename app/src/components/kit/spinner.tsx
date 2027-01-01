import type { ReactElement } from 'react';
import { cn } from './cn';

/**
 * The spinner a busy control shows in the place of its content. A part, not a
 * component of its own: whoever holds it carries `aria-busy` and keeps its name.
 * Drawn here rather than taken from Lucide, whose ring leaves a margin in its
 * box and thins out at this size. Under reduced motion it turns slowly rather
 * than stopping: stopped, it would no longer say that something is going on.
 */
export function Spinner({ className }: { className?: string }): ReactElement {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 18 18"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      className={cn('size-kit-icon-size-sm shrink-0 animate-spin [animation-duration:.8s] motion-reduce:[animation-duration:2s]', className)}
    >
      <path d="M14.66 14.66A8 8 0 1 1 14.66 3.34" />
    </svg>
  );
}
