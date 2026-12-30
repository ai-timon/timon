import type { ReactElement } from 'react';
import { cn } from '@/lib/utils';

/**
 * The short thick mark at the middle of a resize separator, shown with the
 * pointer, the keyboard or a drag. The separator carries `group`. `dir` is the
 * way its splits run, as in the island tree: `row` moves sideways.
 */
export function ResizeGrip({ dir, active }: { dir: 'row' | 'column'; active: boolean }): ReactElement {
  return (
    <span
      aria-hidden
      className={cn(
        'absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary opacity-0 shadow-sm transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100',
        dir === 'row' ? 'h-10 w-1.5' : 'h-1.5 w-10',
        active && 'opacity-100',
      )}
    />
  );
}
