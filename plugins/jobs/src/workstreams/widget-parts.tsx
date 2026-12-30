/** The pieces the card is made of: a heading, a progress ring, the missions at work, a line that unfolds. */
import { createElement, Fragment, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { ChatLink, RunningDots } from '@timon/system';
import { cn, formatNumber, formatPercent, KitCount } from '@timon/ui';
import { t } from '../strings.js';
import type { RunningWork, WorkstreamProgress } from './types.js';
import { sourceHref } from './widget-model.js';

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

/** The dots of the Tasks card while a turn is open, a still one otherwise, in the same room so that titles line up. */
function RunningMark({ live }: { live: boolean }) {
  return (
    <span className="flex h-5 w-[18px] shrink-0 items-center justify-center" title={live ? undefined : t('missions.waiting')}>
      {live ? <RunningDots label={t('state.working')} />
        : <span role="img" aria-label={t('missions.waiting')} className="size-1.5 rounded-full bg-muted-foreground/40" />}
    </span>
  );
}

/** The progress, and the milestones validated under it: a line of their own would cost one per workstream. */
export function ProgressRing({ progress: { percent, validated, total } }: { progress: WorkstreamProgress }) {
  const circle = { cx: 22, cy: 22, r: 20, fill: 'none', strokeWidth: 3, pathLength: 100 };
  const milestones = total ? t('progress.milestones', { validated, total }) : t('progress.none');
  return (
    <span className="relative z-[1] grid size-11 shrink-0 place-items-center" title={milestones}>
      <svg viewBox="0 0 44 44" className="absolute inset-0 size-full -rotate-90" aria-hidden>
        <circle {...circle} className="stroke-foreground/[0.12]" />
        {percent > 0 && <circle {...circle} className="stroke-primary" strokeDasharray={`${percent} 100`} />}
      </svg>
      {total ? (
        <span className="relative flex flex-col items-center tabular-nums">
          <span className="text-[11px] font-semibold leading-[13px] tracking-[-0.03em]">{formatPercent(percent / 100)}</span>
          <span className="text-[10px] leading-[11px] text-muted-foreground" aria-hidden>{formatNumber(validated)}/{formatNumber(total)}</span>
        </span>
      ) : <span className="relative text-[11px] text-muted-foreground" aria-hidden>–</span>}
      <span className="sr-only"> {milestones} </span>
    </span>
  );
}

/**
 * The missions at work, one block: folded, how many; unfolded, their titles in
 * its place. The button stays the same element, so it keeps the focus.
 */
function RunningMissions({ work, workstream, open, onToggle }: {
  work: readonly RunningWork[]; workstream: string; open: boolean; onToggle: () => void;
}) {
  const list = useId();
  const label = t('missions.active', { count: work.length });
  return (
    <div className={cn('relative z-[1] min-w-0 rounded-md bg-foreground/[0.05]', open ? 'w-full' : '[@container_(min-width:500px)]:!ml-auto')}>
      <button type="button" aria-expanded={open} aria-controls={open ? list : undefined} aria-label={`${label} · ${workstream}`} onClick={onToggle}
        className={cn(FOCUS, 'flex h-7 items-center rounded-md transition-colors hover:bg-foreground/[0.06] [@media_(pointer:coarse)]:h-11',
          open ? 'absolute right-0 top-0 z-[1] w-8 justify-center [@media_(pointer:coarse)]:w-11' : 'w-full gap-2 px-2')}>
        {!open && <>
          <RunningMark live={work.some(item => item.live)} />
          <span className="min-w-0 flex-1 truncate text-left text-xs tabular-nums">{label}</span>
        </>}
        <ChevronDown className={cn('size-4 shrink-0 text-muted-foreground motion-safe:transition-transform', open && 'rotate-180')} aria-hidden />
      </button>
      {open && (
        <ul id={list} className="pr-8 [@media_(pointer:coarse)]:pr-11">
          {work.map(item => (
            <li key={item.source}>
              <ChatLink href={sourceHref(item.source)} title={item.agent} className={cn(LINE, 'min-h-7 items-start text-xs')}>
                <RunningMark live={item.live} />
                <span className="line-clamp-2 min-w-0 flex-1 [overflow-wrap:anywhere]">{item.title}</span>
              </ChatLink>
            </li>
          ))}
        </ul>
      )}
    </div>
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
    <li ref={useShownOnceOpen(open)} className={cn('rounded-lg', open && 'bg-foreground/[0.04]')}>
      <button type="button" aria-expanded={open} onClick={onToggle} className={LINE}>{children}</button>
      {open && detail}
    </li>
  );
}

/**
 * An active workstream: the ring beside its title only, what comes next and the
 * missions at work across the whole card under it. In a wide card the missions,
 * while folded, share the row of what comes next, or the title's when nothing
 * does. The button covers the whole head: a click
 * anywhere on it unfolds the detail, but on the missions.
 */
export function ActiveItem({ open, onToggle, detail, title, project, progress, work, next }: Unfolding & {
  title: string;
  project: string | null;
  progress: WorkstreamProgress;
  work: readonly RunningWork[];
  next: ReactNode;
}) {
  const [missionsOpen, setMissionsOpen] = useState(false);
  const besideTitle = !next && work.length > 0 && !missionsOpen;
  return (
    <li ref={useShownOnceOpen(open)} className={cn('rounded-lg', open && 'bg-foreground/[0.04]')}>
      <div className="relative space-y-0.5 rounded-lg px-2 py-1 transition-colors hover:bg-foreground/[0.04]">
        <button type="button" aria-expanded={open} onClick={onToggle}
          className={cn('flex w-full min-w-0 items-center gap-2.5 text-left outline-none after:absolute after:inset-0 after:rounded-lg focus-visible:after:ring-2 focus-visible:after:ring-ring',
            besideTitle && '[@container_(min-width:500px)]:!pr-48')}>
          <ProgressRing progress={progress} />
          <span className={cn('min-w-0 flex-1 text-[13px] font-semibold leading-5 [overflow-wrap:anywhere]', !open && 'line-clamp-2')}>
            {title}
            {project && <span className="ml-2 text-xs font-normal text-muted-foreground">{project}</span>}
          </span>
        </button>
        {(next || work.length > 0) && (
          <div className={cn('flex min-w-0 flex-col gap-1', !missionsOpen && '[@container_(min-width:500px)]:!flex-row [@container_(min-width:500px)]:!items-center [@container_(min-width:500px)]:!gap-3',
            besideTitle && '[@container_(min-width:500px)]:!absolute [@container_(min-width:500px)]:!right-2 [@container_(min-width:500px)]:!top-0.5 [@container_(min-width:500px)]:!h-11 [@container_(min-width:500px)]:!max-w-[11.5rem]')}>
            {next && <div className="min-w-0 flex-1 text-xs leading-[1.125rem]">{next}</div>}
            {work.length > 0 && <RunningMissions work={work} workstream={title} open={missionsOpen} onToggle={() => setMissionsOpen(!missionsOpen)} />}
          </div>
        )}
      </div>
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
