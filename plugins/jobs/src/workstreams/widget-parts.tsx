/** The pieces the card is made of: a heading, a progress ring, the missions at work, a line that unfolds. */
import { createElement, Fragment, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { ChevronDown, Flag } from 'lucide-react';
import { ChatLink } from '@timon/system';
import { Button, cn, formatPercent, KitCount } from '@timon/ui';
import { t } from '../strings.js';
import type { RunningWork, WorkstreamProgress } from './types.js';
import { sourceHref } from './widget-model.js';

export const LINE = 'flex w-full min-w-0 items-center gap-2.5 rounded-md px-3 py-1.5 text-left text-[13px] outline-none transition-colors hover:bg-foreground/[0.06] focus-visible:ring-2 focus-visible:ring-ring [@media_(pointer:coarse)]:min-h-11';

/*
 * Inside `[@container …]`, a class that answers a plain one carries `!`: the
 * app's sheet has the plain one too, comes later, and weighs as much.
 */

export function Section({ title, count, aside, children }: { title: string; count?: number; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="min-w-0 space-y-1.5">
      <div className="flex min-h-7 min-w-0 items-center gap-2 px-3">
        <h3 className="min-w-0 text-[15px] font-semibold tracking-[-0.01em]">{title}</h3>
        {!!count && <KitCount value={count} />}
        {aside && <div className="ml-auto min-w-0">{aside}</div>}
      </div>
      {children}
    </section>
  );
}

/**
 * Moves only while something runs. A circle that grows and fades is `transform`
 * and `opacity`: the compositor draws it, and nothing is laid out or rendered again.
 */
function LiveMark({ live }: { live: boolean }) {
  return (
    <span className="relative inline-flex size-2 shrink-0" data-live={live || undefined} aria-hidden>
      {live && <span className="absolute -inset-1 rounded-full bg-success opacity-60 motion-safe:animate-[ping_1.8s_ease-out_infinite] motion-reduce:hidden" />}
      <span className={cn('relative size-2 rounded-full', live ? 'bg-success' : 'bg-muted-foreground/50')} />
    </span>
  );
}

const RADIUS = 34;

export function ProgressRing({ progress, live, className }: { progress: WorkstreamProgress; live: boolean; className?: string }) {
  const { percent, total } = progress;
  const circle = { cx: 38, cy: 38, r: RADIUS, fill: 'none', strokeWidth: 6, pathLength: 100 };
  return (
    <span className={cn('relative grid size-[--ring] shrink-0 place-items-center', className)}>
      {live && <span aria-hidden data-live className="absolute inset-[14%] rounded-full bg-primary/15 motion-safe:animate-pulse" />}
      <svg viewBox="0 0 76 76" className="absolute inset-0 size-full -rotate-90" aria-hidden>
        <circle {...circle} className="stroke-foreground/[0.12]" />
        {percent > 0 && <circle {...circle} className="stroke-primary" strokeDasharray={`${percent} 100`} />}
      </svg>
      <span className="relative text-[13px] font-semibold tabular-nums tracking-[-0.02em] [@container_(min-width:500px)]:!text-[15px]">
        {total ? formatPercent(percent / 100) : <span aria-hidden>–</span>}
      </span>
    </span>
  );
}

export function MilestoneCount({ progress: { validated, total }, className }: { progress: WorkstreamProgress; className?: string }) {
  return (
    <span className={cn('flex shrink-0 items-center gap-1.5 text-xs tabular-nums', total ? 'text-foreground/90' : 'text-muted-foreground', className)}>
      <Flag className={cn('size-3.5 shrink-0', total ? 'text-primary' : 'text-muted-foreground')} aria-hidden />
      {total ? t('progress.milestones', { validated, total }) : t('progress.none')}
    </span>
  );
}

/** How many missions are at work, then each of them with what it does. */
export function RunningMissions({ work, workstream }: { work: readonly RunningWork[]; workstream: string }) {
  const [open, setOpen] = useState(false);
  const list = useId();
  if (work.length === 0) return null;
  const label = t('missions.active', { count: work.length });
  return (
    <div className="space-y-2 px-3 pb-2 [@container_(min-width:420px)]:!pl-[calc(var(--ring)+1.75rem)] [@container_(min-width:640px)]:!pl-[calc(var(--ring)+2rem)]">
      <Button size="sm" variant="flat" className="max-w-full gap-2.5 [@media_(pointer:coarse)]:min-h-11"
        aria-expanded={open} aria-controls={open ? list : undefined} aria-label={`${label} · ${workstream}`} onClick={() => setOpen(!open)}>
        <LiveMark live={work.some(item => item.live)} />
        <span className="min-w-0 truncate tabular-nums">{label}</span>
        <ChevronDown className={cn('text-muted-foreground motion-safe:transition-transform', open && 'rotate-180')} aria-hidden />
      </Button>
      {open && (
        <ul id={list} className="rounded-lg bg-foreground/[0.04] p-1.5">
          {work.map(item => (
            <li key={item.source}>
              <ChatLink href={sourceHref(item.source)} title={item.agent} className={cn(LINE, 'items-start py-2')}>
                <span className="flex h-5 items-center"><LiveMark live={item.live} /></span>
                <span className="min-w-0 flex-1 space-y-0.5">
                  <span className="line-clamp-2 font-medium leading-5 [overflow-wrap:anywhere]">{item.title}</span>
                  <span className="line-clamp-2 text-xs leading-[1.125rem] text-muted-foreground [overflow-wrap:anywhere]">{item.detail ?? item.agent}</span>
                </span>
                {!item.live && <span className="shrink-0 text-[11px] leading-5 text-muted-foreground">{t('missions.waiting')}</span>}
              </ChatLink>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** A line that unfolds its detail. Coming from "Your turn", it scrolls into view. `below` stays under the line, open or not. */
export function Foldable({ open, onToggle, detail, below, className, children }: {
  open: boolean;
  onToggle: () => void;
  detail: ReactNode;
  below?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  const line = useRef<HTMLLIElement>(null);
  useEffect(() => { if (open) line.current?.scrollIntoView({ block: 'nearest' }); }, [open]);
  return (
    <li ref={line} className={cn('rounded-lg', open && 'bg-foreground/[0.04]')}>
      <button type="button" aria-expanded={open} onClick={onToggle} className={cn(LINE, className)}>{children}</button>
      {below}
      {open && detail}
    </li>
  );
}
