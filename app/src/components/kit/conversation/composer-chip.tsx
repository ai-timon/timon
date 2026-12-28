import type { ReactNode } from 'react';
import { X } from 'lucide-react';
import { cn } from '../cn';
import { KIT_FILL, KIT_FOCUS } from '../states';

const chip = 'inline-flex h-kit-pill-height min-w-0 max-w-[220px] items-center gap-1.5 rounded-kit-chip px-2.5 text-kit-small font-medium text-kit-foreground-2 [&_svg]:size-kit-icon-size-sm [&_svg]:shrink-0 [&_svg]:text-kit-muted-foreground';

/** One piece of context above the message: a project, a branch, a file that can be taken off. */
export function ComposerChip({ icon, label, onClick, onRemove, removeLabel }: {
  icon: ReactNode; label: string; onClick?: () => void; onRemove?: () => void; removeLabel?: string;
}) {
  const content = <><span aria-hidden="true" className="flex shrink-0">{icon}</span><span className="truncate">{label}</span></>;
  if (onClick) return (
    <button type="button" title={label} onClick={onClick}
      className={cn(chip, KIT_FILL, KIT_FOCUS, "relative [--kit-fill:var(--kit-surface-4)] kit-coarse:before:absolute kit-coarse:before:-inset-y-2 kit-coarse:before:inset-x-0 kit-coarse:before:content-['']")}>
      {content}
    </button>
  );
  return (
    <span title={label} className={cn(chip, 'bg-kit-surface-4', onRemove && 'pr-0.5')}>
      {content}
      {onRemove && <button type="button" aria-label={removeLabel} onClick={onRemove}
        className={cn(KIT_FILL, KIT_FOCUS, "relative grid size-5 shrink-0 place-items-center rounded-full [--kit-fill:transparent] kit-coarse:before:absolute kit-coarse:before:-inset-3 kit-coarse:before:content-['']")}>
        <X aria-hidden="true" />
      </button>}
    </span>
  );
}
