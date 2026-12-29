import type { ReactNode } from 'react';
import { X } from 'lucide-react';
import { cn } from '../cn';
import { KIT_FILL, KIT_FOCUS } from '../states';

const chip = 'inline-flex h-kit-pill-height min-w-0 max-w-[220px] items-center gap-1.5 rounded-kit-chip px-2.5 text-kit-small font-medium text-kit-foreground-2 [&_svg]:size-kit-icon-size-sm [&_svg]:shrink-0 [&_svg]:text-kit-muted-foreground';

/** A file joined to the message, which can be taken off. */
export function ComposerChip({ icon, label, onRemove, removeLabel }: {
  icon: ReactNode; label: string; onRemove?: () => void; removeLabel?: string;
}) {
  return (
    <span title={label} className={cn(chip, 'bg-kit-surface-4', onRemove && 'pr-0.5')}>
      <span aria-hidden="true" className="flex shrink-0">{icon}</span><span className="truncate">{label}</span>
      {onRemove && <button type="button" aria-label={removeLabel} onClick={onRemove}
        className={cn(KIT_FILL, KIT_FOCUS, "relative grid size-5 shrink-0 place-items-center rounded-full [--kit-fill:transparent] kit-coarse:before:absolute kit-coarse:before:-inset-3 kit-coarse:before:content-['']")}>
        <X aria-hidden="true" />
      </button>}
    </span>
  );
}
