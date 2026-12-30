/** The pieces the card is made of: a heading, a progress ring, a line that unfolds, the row of what is folded. */
import { createElement, Fragment, useEffect, useId, useRef, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { RunningDots } from '@timon/system';
import { cn, formatNumber, formatPercent, KitCount } from '@timon/ui';
import { t } from '../strings.js';
import type { WorkstreamProgress } from './types.js';

const FOCUS = 'outline-none focus-visible:ring-2 focus-visible:ring-ring';
export const LINE = cn(FOCUS, 'flex w-full min-w-0 items-center gap-2 rounded-md px-2 py-1 text-left text-[13px] leading-5 transition-colors hover:bg-foreground/[0.06] [@media_(pointer:coarse)]:min-h-11');

/*
 * Inside `[@container …]`, a class that answers a plain one carries `!`: the
 * app's sheet has the plain one too, comes later, and weighs as much.
 */

export function Section({ title, count, aside, children }: { title: string; count?: number; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="min-w-0 space-y-1">
      <div className="flex min-h-7 min-w-0 items-center gap-2 px-2">
        <h3 className="min-w-0 text-[13px] font-semibold">{title}</h3>
        {!!count && <KitCount value={count} />}
        {aside && <div className="ml-auto min-w-0">{aside}</div>}
      </div>
      {children}
    </section>
  );
}

/** The percentage and nothing else: the milestones are counted at the end of the row. */
function ProgressRing({ progress: { percent, total } }: { progress: WorkstreamProgress }) {
  const circle = { cx: 20, cy: 20, r: 18, fill: 'none', strokeWidth: 3, pathLength: 100 };
  return (
    <span className="relative grid size-10 shrink-0 place-items-center" title={total ? undefined : t('progress.none')}>
      <svg viewBox="0 0 40 40" className="absolute inset-0 size-full -rotate-90" aria-hidden>
        <circle {...circle} className="stroke-foreground/[0.12]" />
        {percent > 0 && <circle {...circle} className="stroke-primary" strokeDasharray={`${percent} 100`} />}
      </svg>
      <span className="relative text-[10px] font-semibold tabular-nums tracking-[-0.03em]">{formatPercent(percent / 100)}</span>
    </span>
  );
}

type Unfolding = { open: boolean; onToggle: () => void; detail: ReactNode };

/** Coming from "Your turn", what unfolds scrolls into view. */
function useShownOnceOpen(open: boolean) {
  const line = useRef<HTMLLIElement>(null);
  useEffect(() => { if (open) line.current?.scrollIntoView({ block: 'nearest' }); }, [open]);
  return line;
}

/** A line that unfolds its detail. */
export function Foldable({ open, onToggle, detail, children }: Unfolding & { children: ReactNode }) {
  return (
    <li ref={useShownOnceOpen(open)}>
      <button type="button" aria-expanded={open} onClick={onToggle} className={LINE}>{children}</button>
      {open && detail}
    </li>
  );
}

/**
 * An active workstream, one row: its progress, its title, how many milestones
 * are validated, and the dots of the Tasks card while a mission runs. The whole
 * row is the one button that unfolds it; the dots only say something. In a
 * narrow card the project and the count go under the title, which needs the width.
 */
export function ActiveItem({ open, onToggle, detail, title, project, progress, live }: Unfolding & {
  title: string;
  project: string | null;
  progress: WorkstreamProgress;
  live: boolean;
}) {
  const { validated, total } = progress;
  return (
    <li ref={useShownOnceOpen(open)}>
      <button type="button" aria-expanded={open} onClick={onToggle} className={cn(LINE, 'gap-2.5')}>
        <ProgressRing progress={progress} />
        <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 text-xs text-muted-foreground [@container_(min-width:500px)]:!flex-nowrap">
          <span className={cn('min-w-0 basis-full text-[13px] font-semibold leading-5 text-foreground [overflow-wrap:anywhere] [@container_(min-width:500px)]:!basis-auto', !open && 'line-clamp-2')} title={title}>{title}</span>
          {project && <span className="min-w-0 flex-1 truncate [@container_(min-width:500px)]:!max-w-[40%] [@container_(min-width:500px)]:!flex-none">{project}</span>}
          {total > 0 && <span className="ml-auto shrink-0 whitespace-nowrap tabular-nums">{t('progress.milestones', { validated, total })}</span>}
        </span>
        {/* The same room without the dots, so that the counts line up. */}
        <span className="flex w-[18px] shrink-0 justify-center">{live && <RunningDots label={t('state.working')} />}</span>
        <ChevronDown className={cn('size-4 shrink-0 text-muted-foreground motion-safe:transition-transform', open && 'rotate-180')} aria-hidden />
      </button>
      {open && detail}
    </li>
  );
}

export type Fold = { key: string; title: string; count: number; alert?: boolean; content: ReactNode };

/** What asks for nothing now, folded in one row of buttons. One is open at a time, under the row. */
export function Folds({ folds, open, onOpen }: { folds: readonly Fold[]; open: string | null; onOpen: (key: string | null) => void }) {
  const panel = useId();
  const shown = folds.find(fold => fold.key === open);
  if (folds.length === 0) return null;
  return (
    <div className="space-y-1">
      <div className="flex flex-wrap gap-1">
        {folds.map(({ key, title, count, alert }) => {
          const active = key === shown?.key;
          return (
            <button key={key} type="button" aria-expanded={active} aria-controls={active ? panel : undefined} onClick={() => onOpen(active ? null : key)}
              className={cn(FOCUS, 'flex h-7 min-w-0 items-center gap-1.5 rounded-md px-2 text-xs transition-colors hover:bg-foreground/[0.08] hover:text-foreground [@media_(pointer:coarse)]:h-11',
                active ? 'bg-foreground/[0.08] text-foreground' : 'text-muted-foreground')}>
              <span className="min-w-0 truncate">{title}</span>
              <span className={cn('font-semibold tabular-nums', alert ? 'text-destructive' : 'text-foreground')}>{formatNumber(count)}</span>
              <ChevronDown className={cn('size-3.5 shrink-0 motion-safe:transition-transform', active && 'rotate-180')} aria-hidden />
            </button>
          );
        })}
      </div>
      {shown && <section id={panel} aria-label={shown.title}>{shown.content}</section>}
    </div>
  );
}
