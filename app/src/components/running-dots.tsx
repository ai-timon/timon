import { cn } from '@/lib/utils';

/**
 * The mark of a mission in a turn: three amber dots that bounce one after the
 * other. The Tasks card and the Workstreams card share it. Its keyframes live in
 * `globals.css` (`.timon-running`), still under `prefers-reduced-motion`.
 */
export function RunningDots({ label, className }: { label: string; className?: string }) {
  return (
    <span role="img" aria-label={label} className={cn('timon-running shrink-0', className)}>
      <i />
      <i />
      <i />
    </span>
  );
}
