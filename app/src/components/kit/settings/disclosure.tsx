'use client';

import { useId, useState, type ComponentProps, type ReactElement, type ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import { cn } from '../cn';
import { KIT_FOCUS } from '../states';

export interface DisclosureProps extends Omit<ComponentProps<'section'>, 'title'> {
  title: ReactNode;
  /** What is folded inside: a Count, "2 changed". */
  summary?: ReactNode;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
}

/** Folds away what few people need, at the end of a page. */
export function Disclosure({ title, summary, open, defaultOpen = false, onOpenChange, children, className, ...props }: DisclosureProps): ReactElement {
  const id = useId();
  const [local, setLocal] = useState(defaultOpen);
  const shown = open ?? local;
  return (
    <section {...props} className={cn('flex min-w-0 flex-col gap-3', className)}>
      <button type="button" aria-expanded={shown} aria-controls={id}
        onClick={() => { setLocal(!shown); onOpenChange?.(!shown); }}
        className={cn('flex min-h-kit-control-height items-center gap-2 rounded-kit-inline text-start text-kit-ui text-kit-muted-foreground kit-hover:text-kit-foreground kit-coarse:min-h-kit-touch-target', KIT_FOCUS)}>
        <ChevronRight aria-hidden="true" strokeWidth={1.75} className={cn('size-kit-icon-size shrink-0 motion-safe:transition-transform motion-safe:duration-kit-base motion-safe:ease-kit-out', shown ? 'rotate-90' : 'rtl:rotate-180')} />
        <span className="min-w-0">{title}</span>
        {summary != null && <span className="ms-auto flex shrink-0 items-center gap-2 text-kit-small">{summary}</span>}
      </button>
      <div id={id} hidden={!shown}>{shown ? children : null}</div>
    </section>
  );
}
