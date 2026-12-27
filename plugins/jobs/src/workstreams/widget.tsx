/**
 * The card, made for the wide part of the cockpit with the conversation beside
 * it, and usable in a narrow column: its lines wrap on the card's own width,
 * not the window's.
 *
 * Kept bare on purpose: what waits for the person, one line per active
 * workstream, then the rest. Everything else is one click away, in the detail
 * unfolded under the line (`widget-detail.tsx`).
 */
import { createElement, Fragment, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ChevronRight, CircleAlert, Hourglass } from 'lucide-react';
import { ChatLink, useProjects, WIDGET_SELECT, type ClientContext, type WidgetProps } from '@timon/system';
import { apiErrorMessage, Button, cn, formatDate, formatPercent, Tile, useTodoOpener, useWidgetAttention } from '@timon/ui';
import { t } from '../strings.js';
import { WORKSTREAM_CHANGED, type UnlinkedWork, type WorkstreamOverview, type WorkstreamSummary } from './types.js';
import { Detail, STATE_TEXT } from './widget-detail.js';
import { projectsOf, sectionsOf, sourceHref, type Turn } from './widget-model.js';

/** A write is announced, the progress of the linked work is not. */
const REFRESH_MS = 60_000;
/** The daemon walks the linked work at each read: a burst of events makes one. */
const BURST_MS = 3_000;
const WORK_EVENTS = ['task_done', 'task_blocked', 'notifications_changed'] as const;

const LINE = 'flex w-full min-w-0 items-center gap-3 rounded-md px-3 py-2 text-left outline-none transition-colors hover:bg-foreground/[0.06] focus-visible:ring-2 focus-visible:ring-ring [@media_(pointer:coarse)]:min-h-11';

function useOverview(ctx: ClientContext) {
  const [overview, setOverview] = useState<WorkstreamOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const latest = useRef(0);

  const reload = useCallback(async () => {
    const read = ++latest.current;
    let failure: string;
    try {
      const response = await ctx.api('workstreams');
      const body: unknown = await response.json().catch(() => null);
      if (read !== latest.current) return;
      if (response.ok && body) {
        setOverview(body as WorkstreamOverview);
        setError(null);
        setRevision(read);
        return;
      }
      failure = apiErrorMessage(body, { status: response.status });
    } catch {
      failure = t('unreachable');
    }
    if (read === latest.current) setError(failure);
  }, [ctx]);

  useEffect(() => {
    let timer: number | undefined;
    const refresh = () => { if (!document.hidden) void reload(); };
    const soon = () => {
      if (timer !== undefined) return;
      timer = window.setTimeout(() => { timer = undefined; refresh(); }, BURST_MS);
    };
    void reload();
    const stops = [
      ctx.realtime.subscribe(WORKSTREAM_CHANGED, refresh),
      ...WORK_EVENTS.map(kind => ctx.events.subscribe(kind, soon)),
    ];
    const interval = window.setInterval(refresh, REFRESH_MS);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      latest.current++;
      for (const stop of stops) stop();
      window.clearTimeout(timer);
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [ctx, reload]);

  return { overview, error, revision, reload };
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="min-w-0 space-y-1">
      <h3 className="px-3 text-xs font-medium text-muted-foreground">{title}</h3>
      {children}
    </section>
  );
}

function TurnLine({ turn, onOpen }: { turn: Turn; onOpen: (id: string) => void }) {
  const { target } = turn;
  const content = <>
    <span className="min-w-0 flex-1">
      <span className="line-clamp-2 text-[13px] font-medium [overflow-wrap:anywhere]">{turn.title}</span>
      <span className="block truncate text-xs text-muted-foreground">
        {t(`turn.${turn.kind}`)}{turn.workstream && ` · ${turn.workstream}`}
      </span>
    </span>
    <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
  </>;
  const className = cn(LINE, 'bg-primary/10 hover:bg-primary/15');
  if ('source' in target) return <ChatLink href={sourceHref(target.source)} className={className}>{content}</ChatLink>;
  return <button type="button" className={className} onClick={() => onOpen(target.workstreamId)}>{content}</button>;
}

/** Why it is stuck, else what it waits for outside, else what comes next. */
function NextStep({ item }: { item: WorkstreamSummary }) {
  const blocker = item.activity.blockers[0];
  if (blocker) {
    return (
      <span className="flex min-w-0 items-start gap-1.5 text-xs text-destructive">
        <CircleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
        <span className="line-clamp-2 min-w-0 [overflow-wrap:anywhere]">{t('next.blocked', { reason: blocker.reason || blocker.title })}</span>
      </span>
    );
  }
  if (item.waitingOn) {
    return (
      <span className="flex min-w-0 items-start gap-1.5 text-xs text-muted-foreground">
        <Hourglass className="mt-0.5 size-3.5 shrink-0" aria-hidden />
        <span className="line-clamp-2 min-w-0 [overflow-wrap:anywhere]">{t('next.waitingOn', { what: item.waitingOn })}</span>
      </span>
    );
  }
  return item.nextAction && <span className="line-clamp-2 text-xs text-muted-foreground [overflow-wrap:anywhere]">{item.nextAction}</span>;
}

function Progress({ item }: { item: WorkstreamSummary }) {
  const { percent, validated, total } = item.progress;
  if (total === 0) return <span className="min-w-0 grow basis-52 text-xs text-muted-foreground">{t('progress.none')}</span>;
  return (
    <span className="min-w-0 grow basis-52 space-y-1.5">
      <span className="flex items-baseline justify-between gap-3 text-xs tabular-nums">
        <span className="font-medium">{formatPercent(percent / 100)}</span>
        <span className="text-muted-foreground">{t('progress.milestones', { validated, total })}</span>
      </span>
      <span className="block h-1.5 overflow-hidden rounded-full bg-foreground/[0.08]" aria-hidden>
        <span className="block h-full rounded-full bg-primary transition-[width]" style={{ width: `${percent}%` }} />
      </span>
    </span>
  );
}

/** A line that unfolds its detail. Coming from "Your turn", it scrolls into view. */
function Foldable({ open, onToggle, detail, className, children }: {
  open: boolean;
  onToggle: () => void;
  detail: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  const line = useRef<HTMLLIElement>(null);
  useEffect(() => { if (open) line.current?.scrollIntoView({ block: 'nearest' }); }, [open]);
  return (
    <li ref={line} className={cn('rounded-md', open && 'bg-foreground/[0.04]')}>
      <button type="button" aria-expanded={open} onClick={onToggle} className={cn(LINE, className)}>{children}</button>
      {open && detail}
    </li>
  );
}

function UnlinkedLine({ work }: { work: UnlinkedWork }) {
  const state = work.state === 'blocked' ? 'blocked' : 'working';
  return (
    <li>
      <ChatLink href={sourceHref(work.id)} className={LINE}>
        <span className="min-w-0 flex-1 truncate text-xs" title={work.title}>{work.title}</span>
        <span className={cn('shrink-0 text-[11px]', state === 'blocked' ? STATE_TEXT.blocked : 'text-muted-foreground')}>{t(`state.${state}`)}</span>
      </ChatLink>
    </li>
  );
}

export function workstreamsWidget(ctx: ClientContext) {
  return function WorkstreamsWidget({ handle, className }: WidgetProps) {
    const { overview, error, revision, reload } = useOverview(ctx);
    const [project, setProject] = useState<string | null>(null);
    const [openId, setOpenId] = useState<string | null>(null);
    const known = useProjects();
    const { openTodo, todoModal } = useTodoOpener();
    const projectName = (slug: string) => known.find(item => item.slug === slug)?.name || slug;

    const projects = useMemo(() => {
      const slugs = overview ? projectsOf(overview) : [];
      // The one chosen stays in the list once its work is over.
      return project && !slugs.includes(project) ? [...slugs, project] : slugs;
    }, [overview, project]);
    const sections = useMemo(() => overview && sectionsOf(overview, project), [overview, project]);
    useWidgetAttention(sections?.turns.length ? t('section.turn') : null);

    const changed = useCallback(() => { void reload(); }, [reload]);
    const foldable = (item: WorkstreamSummary) => ({
      open: openId === item.id,
      onToggle: () => setOpenId(openId === item.id ? null : item.id),
      detail: <Detail ctx={ctx} id={item.id} revision={revision} onChanged={changed} onOpenTodo={openTodo} />,
    });
    const short = (item: WorkstreamSummary, aside: string | null) => (
      <Foldable key={item.id} {...foldable(item)}>
        <span className="min-w-0 flex-1 truncate text-xs" title={item.title}>{item.title}</span>
        {aside && <span className="max-w-[40%] shrink-0 truncate text-[11px] tabular-nums text-muted-foreground">{aside}</span>}
      </Foldable>
    );

    const filter = projects.length > 1 || project ? (
      <select
        value={project ?? ''} aria-label={t('filter.label')} title={t('filter.label')}
        onChange={event => setProject(event.target.value || null)}
        className={cn(WIDGET_SELECT, 'max-w-[10rem]')}
      >
        <option value="">{t('filter.all')}</option>
        {projects.map(slug => <option key={slug} value={slug}>{projectName(slug)}</option>)}
      </select>
    ) : null;

    return (
      <Tile title={t('widget.title')} actions={<>{filter}{handle}</>} className={cn(className, 'border-0')} bodyClassName="gap-6 px-2 pb-4 pt-2">
        {error && (
          <div role="alert" className="flex flex-wrap items-center gap-3 px-3 text-xs text-muted-foreground">
            <span className="min-w-0 flex-1">{error}</span>
            <Button size="sm" variant="flat" onClick={changed}>{t('retry')}</Button>
          </div>
        )}
        {!overview && !error && <p role="status" className="px-3 text-xs text-muted-foreground">{t('loading')}</p>}
        {sections && <>
          <Section title={t('section.turn')}>
            {sections.turns.length > 0
              ? <ul className="space-y-1">{sections.turns.map(turn => <li key={turn.key}><TurnLine turn={turn} onOpen={setOpenId} /></li>)}</ul>
              : <p className="px-3 text-xs text-muted-foreground">{t('empty.turn')}</p>}
          </Section>
          <Section title={t('section.active')}>
            {sections.active.length > 0 ? (
              <ul className="space-y-1">
                {sections.active.map(item => (
                  <Foldable key={item.id} {...foldable(item)} className="flex-wrap gap-x-6 gap-y-2 py-2.5">
                    <span className="min-w-0 grow-[3] basis-60 space-y-0.5">
                      <span className="flex min-w-0 items-baseline gap-2">
                        <span className="line-clamp-2 min-w-0 text-[13px] font-medium [overflow-wrap:anywhere]" title={item.title}>{item.title}</span>
                        {item.project && !project && <span className="max-w-[40%] shrink-0 truncate text-[11px] text-muted-foreground">{projectName(item.project)}</span>}
                      </span>
                      <NextStep item={item} />
                    </span>
                    <Progress item={item} />
                  </Foldable>
                ))}
              </ul>
            ) : <p className="px-3 text-xs text-muted-foreground">{t('empty.active')}</p>}
          </Section>
          <div className="grid items-start gap-6 empty:hidden [grid-template-columns:repeat(auto-fit,minmax(min(100%,17rem),1fr))]">
            {sections.queued.length > 0 && (
              <Section title={t('section.queued')}>
                <ul>{sections.queued.map(item => short(item, item.project && !project ? projectName(item.project) : null))}</ul>
              </Section>
            )}
            {sections.unlinked.length > 0 && (
              <Section title={t('section.unlinked')}>
                <ul>{sections.unlinked.map(work => <UnlinkedLine key={work.id} work={work} />)}</ul>
              </Section>
            )}
            {sections.finished.length > 0 && (
              <Section title={t('section.finished')}>
                <ul>{sections.finished.map(item => short(item, item.closedAt ? formatDate(item.closedAt, { day: 'numeric', month: 'short' }) : null))}</ul>
              </Section>
            )}
          </div>
        </>}
        {todoModal}
      </Tile>
    );
  };
}
