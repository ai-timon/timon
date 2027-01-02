'use client';

/**
 * The look every line of a missions list shares: a title on one line with its
 * time, and under it one small line, only when there is something to say.
 *
 * The button covers the whole line, and what acts on its own (the chevron of
 * what unfolds) stands above it: a button cannot hold another one.
 */

import { createContext, useContext, useId, type ComponentProps, type ReactElement, type ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import { cn } from '@/components/kit/cn';
import { KIT_FILL, KIT_FOCUS } from '@/components/kit/states';

/** Above the surface of the line's button, whose click it lets through: what has a tooltip or an action of its own. */
const ABOVE = 'relative z-[1]';

/** Where the title starts: the content under a line with a head stands there. */
const UNDER_TITLE = 'ps-[2.375rem]';

const InTree = createContext(false);
export const useInTree = (): boolean => useContext(InTree);

/** Opaque: the pieces of the thread overlap. */
const THREAD = '[--mission-thread:color-mix(in_srgb,var(--kit-foreground)_26%,var(--kit-surface-0))]';
const TRUNK = [
  '[&>*]:relative',
  '[&>:not(:last-child)]:before:pointer-events-none [&>:not(:last-child)]:before:absolute [&>:not(:last-child)]:before:inset-y-0 [&>:not(:last-child)]:before:-start-4',
  "[&>:not(:last-child)]:before:w-px [&>:not(:last-child)]:before:bg-[color:var(--mission-thread)] [&>:not(:last-child)]:before:content-['']",
].join(' ');
/** From the head of the line above down to its first branch. */
const ROOT = "before:pointer-events-none before:absolute before:start-[1.375rem] before:w-px before:bg-[color:var(--mission-thread)] before:content-['']";
const REACH = { none: '', line: `${ROOT} before:-top-1 before:h-1`, 'two-lines': `${ROOT} before:-top-5 before:h-5` };

/**
 * What a line unfolds, tied to it by a thread: it comes down from the line's
 * head and sends a curve to each line under it, the last one ending it. Each
 * direct child is one branch; a tree inside a branch draws its own.
 *
 * The thread between two branches is a pseudo-element of the branch itself,
 * which grows with what that branch unfolds.
 */
export function Tree({ head, reach = 'none', className, children, ...props }: ComponentProps<'div'> & {
  /** The line above has a head, which the thread comes down from; without one, it starts under the title. */
  head: boolean;
  /** How far up the head is: right above, or past the second line of its row. */
  reach?: keyof typeof REACH;
}): ReactElement {
  return (
    <InTree.Provider value>
      <div {...props} className={cn('relative', THREAD, TRUNK, head ? UNDER_TITLE : 'ps-6', head && REACH[reach], className)}>
        {children}
      </div>
    </InTree.Provider>
  );
}

/**
 * The curve that ends on a line of a tree. Left out of the flow in a flex box
 * that centres its items, it stands at mid-height by itself, whatever the
 * height of the line: only its upper half is drawn.
 */
export function Branch({ inset = false }: {
  /** Drawn from inside the padding of the line. */
  inset?: boolean;
}): ReactElement {
  return (
    <svg aria-hidden="true" data-mission-branch="" viewBox="0 0 14 44" fill="none"
      className={cn('pointer-events-none absolute h-11 w-3.5 shrink-0 text-[color:var(--mission-thread)] rtl:-scale-x-100', inset ? '-ms-6' : '-ms-4')}>
      <path d="M.5 0v14a8 8 0 0 0 8 8H14" stroke="currentColor" />
    </svg>
  );
}

export type LineTone = 'waiting' | 'working' | 'failed';
const TONE: Record<LineTone, string> = { waiting: 'text-warning', working: 'text-kit-state-working', failed: 'text-kit-destructive' };

export function Tone({ tone, children }: { tone: LineTone; children: ReactNode }): ReactElement {
  return <span className={cn('font-medium', TONE[tone])}>{children}</span>;
}

export type MissionLineProps = Omit<ComponentProps<'button'>, 'title' | 'children' | 'className'> & {
  title: string;
  /** 28 px: a face, a progress. */
  head?: ReactNode;
  /** What the line does not write: read on the head, or on the line without one, and by a screen reader. */
  about?: string;
  end?: ReactNode;
  /** The second line; nothing to say, no line. */
  below?: ReactNode;
  selected?: boolean;
  /** Belongs to the line above it. */
  nested?: boolean;
};

export function MissionLine({ title, head, about, end, below, selected = false, nested = false, disabled, ...props }: MissionLineProps): ReactElement {
  const detail = useId();
  const branch = useInTree();
  return (
    <div className={cn(
      'relative flex min-w-0 flex-col justify-center rounded-kit-item px-2 py-1.5 kit-coarse:min-h-kit-touch-target',
      selected ? '[--kit-fill:var(--kit-surface-4)]' : '[--kit-fill:transparent]', KIT_FILL, disabled && 'opacity-kit-disabled',
    )}>
      <button type="button" {...props} disabled={disabled}
        title={head || !about ? title : `${title}\n${about}`}
        aria-current={selected || undefined}
        aria-describedby={below ? detail : undefined}
        className={cn(
          'flex w-full min-w-0 items-center gap-2.5 text-start disabled:cursor-not-allowed',
          "after:absolute after:inset-0 after:rounded-kit-item after:content-['']",
          'outline-none focus-visible:after:outline focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-kit-ring',
        )}>
        {branch && <Branch inset />}
        {head && <span title={about} className={cn(ABOVE, 'grid size-7 shrink-0 place-items-center')}><span aria-hidden="true" className="contents">{head}</span></span>}
        <span data-title="" className={cn('min-w-0 flex-1 truncate text-kit-ui font-medium', nested ? 'text-kit-foreground-2' : 'text-kit-foreground')}>{title}</span>
        {about && <span className="sr-only">{` · ${about}`}</span>}
        {end != null && <span data-time="" className={cn(ABOVE, 'flex shrink-0 items-center gap-1.5 text-kit-micro tabular-nums text-kit-muted-foreground')}>{end}</span>}
      </button>
      {below && (
        <div id={detail} data-secondary="" className={cn('flex min-w-0 items-center gap-1 whitespace-nowrap text-kit-small text-kit-muted-foreground', head && UNDER_TITLE)}>
          {below}
        </div>
      )}
    </div>
  );
}

export function Chevron({ open }: { open: boolean }): ReactElement {
  return <ChevronRight aria-hidden="true" className={cn('size-3.5 shrink-0 text-kit-muted-foreground motion-safe:transition-transform', open ? 'rotate-90' : 'rtl:rotate-180')} />;
}

/** What a line holds, and the gesture that unfolds it, on its second line. */
export function LineFold({ open, controls, onToggle, children }: { open: boolean; controls: string; onToggle: () => void; children: ReactNode }): ReactElement {
  return (
    <button type="button" aria-expanded={open} aria-controls={open ? controls : undefined} onClick={onToggle} data-mission-works-toggle=""
      className={cn(
        ABOVE, 'inline-flex min-w-0 items-center gap-1 rounded-kit-inline tabular-nums kit-hover:text-kit-foreground', KIT_FOCUS,
        // A finger needs more than the height of the words.
        "kit-coarse:before:absolute kit-coarse:before:-inset-x-2 kit-coarse:before:-bottom-2 kit-coarse:before:-top-1 kit-coarse:before:content-['']",
      )}>
      <span className="truncate">{children}</span>
      <Chevron open={open} />
    </button>
  );
}
