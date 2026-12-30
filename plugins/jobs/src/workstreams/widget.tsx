/**
 * The card, made for the wide part of the cockpit with the conversation beside
 * it, and usable in a narrow column: it stacks on its own width, not the
 * window's.
 *
 * Kept bare on purpose: what waits for the person, each active workstream with
 * its progress and the missions at work, then the rest. Everything else is one
 * click away, in the detail unfolded under the line (`widget-detail.tsx`).
 */
import { createElement, Fragment, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ChevronDown, ChevronRight, CircleAlert, CircleCheck, CircleDashed, CircleDot, CircleMinus, Hourglass } from 'lucide-react';
import { ChatLink, useProjects, type ClientContext, type WidgetProps } from '@timon/system';
import { apiErrorMessage, Button, cn, formatDate, KitSelect, Tile, useTodoOpener, useWidgetAttention } from '@timon/ui';
import { t } from '../strings.js';
import { WORKSTREAM_CHANGED, type UnlinkedWork, type WorkstreamOverview, type WorkstreamSummary } from './types.js';
import { Detail } from './widget-detail.js';
import { finishedShown, projectsOf, sectionsOf, sourceHref, touchesRunning, type Turn } from './widget-model.js';
import { Foldable, LINE, MilestoneCount, ProgressRing, RunningMissions, Section } from './widget-parts.js';

/** A write is announced, the progress of the linked work is not. */
const REFRESH_MS = 60_000;
/** The daemon walks the linked work at each read: a burst of events makes one. */
const BURST_MS = 3_000;
const WORK_EVENTS = ['task_done', 'task_blocked', 'notifications_changed', 'mission_started'] as const;
/** Every mission of the account sends these: only those of a mission on screen count, or its mark would go on moving. */
const END_EVENTS = ['turn_complete', 'mission_complete'] as const;

function useOverview(ctx: ClientContext) {
  const [overview, setOverview] = useState<WorkstreamOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const latest = useRef(0);
  const shown = useRef<WorkstreamOverview | null>(null);

  const reload = useCallback(async () => {
    const read = ++latest.current;
    let failure: string;
    try {
      const response = await ctx.api('workstreams');
      const body: unknown = await response.json().catch(() => null);
      if (read !== latest.current) return;
      if (response.ok && body) {
        shown.current = body as WorkstreamOverview;
        setOverview(shown.current);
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
      ...END_EVENTS.map(kind => ctx.events.subscribe(kind, event => { if (touchesRunning(shown.current, event)) soon(); })),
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

function TurnLine({ turn, onOpen }: { turn: Turn; onOpen: (id: string) => void }) {
  const { target } = turn;
  const content = <>
    <span className="min-w-0 flex-1">
      <span className="line-clamp-2 font-medium [overflow-wrap:anywhere]">{turn.title}</span>
      <span className="block truncate text-xs text-muted-foreground">
        {t(`turn.${turn.kind}`)}{turn.workstream && ` · ${turn.workstream}`}
      </span>
    </span>
    <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
  </>;
  const className = cn(LINE, 'bg-primary/10 py-2 hover:bg-primary/15');
  if ('source' in target) return <ChatLink href={sourceHref(target.source)} className={className}>{content}</ChatLink>;
  return <button type="button" className={className} onClick={() => onOpen(target.workstreamId)}>{content}</button>;
}

/** Why it is stuck, else what it waits for outside, else what comes next. */
function NextStep({ item }: { item: WorkstreamSummary }) {
  const blocker = item.activity.blockers[0];
  if (blocker) {
    return (
      <span className="flex min-w-0 items-start gap-1.5 text-destructive">
        <CircleAlert className="mt-[0.1875rem] size-3.5 shrink-0" aria-hidden />
        <span className="line-clamp-2 min-w-0 [overflow-wrap:anywhere]">{t('next.blocked', { reason: blocker.reason || blocker.title })}</span>
      </span>
    );
  }
  if (item.waitingOn) {
    return (
      <span className="flex min-w-0 items-start gap-1.5 text-muted-foreground">
        <Hourglass className="mt-[0.1875rem] size-3.5 shrink-0" aria-hidden />
        <span className="line-clamp-2 min-w-0 [overflow-wrap:anywhere]">{t('next.waitingOn', { what: item.waitingOn })}</span>
      </span>
    );
  }
  return item.nextAction && <span className="line-clamp-3 text-muted-foreground [overflow-wrap:anywhere]">{item.nextAction}</span>;
}

/** Ring, text, milestones: side by side in a wide card, the milestones under the text in a narrow one. */
const ACTIVE_GRID = 'grid grid-cols-[var(--ring)_minmax(0,1fr)] gap-x-4 gap-y-1.5 py-2.5 [@container_(min-width:640px)]:!grid-cols-[var(--ring)_minmax(0,1fr)_auto] [@container_(min-width:640px)]:!gap-x-5';

function ActiveLine({ item, project }: { item: WorkstreamSummary; project: string | null }) {
  return <>
    <ProgressRing progress={item.progress} live={item.activity.runningWork.some(work => work.live)}
      className="row-span-2 self-start [@container_(min-width:640px)]:!row-span-1 [@container_(min-width:640px)]:!self-center" />
    <span className="min-w-0 space-y-1 leading-5">
      <span className="line-clamp-3 text-sm font-semibold tracking-[-0.01em] [overflow-wrap:anywhere]" title={item.title}>
        {item.title}
        {project && <span className="ml-2 text-xs font-normal tracking-normal text-muted-foreground">{project}</span>}
      </span>
      <NextStep item={item} />
    </span>
    <MilestoneCount progress={item.progress} className="col-start-2 [@container_(min-width:640px)]:!col-start-3" />
  </>;
}

function UnlinkedLine({ work }: { work: UnlinkedWork }) {
  const blocked = work.state === 'blocked';
  const Icon = blocked ? CircleMinus : CircleDot;
  return (
    <li>
      <ChatLink href={sourceHref(work.id)} className={LINE}>
        <Icon className={cn('size-4 shrink-0', blocked ? 'text-destructive' : 'text-muted-foreground')} aria-hidden />
        <span className="line-clamp-2 min-w-0 flex-1 [overflow-wrap:anywhere]" title={work.title}>{work.title}</span>
      </ChatLink>
    </li>
  );
}

/** A filled disc: the tick takes the colour of the card behind it. */
const DONE = <CircleCheck className="size-4 shrink-0 fill-success text-card" aria-hidden />;

export function workstreamsWidget(ctx: ClientContext) {
  return function WorkstreamsWidget({ handle, className }: WidgetProps) {
    const { overview, error, revision, reload } = useOverview(ctx);
    const [project, setProject] = useState<string | null>(null);
    const [openId, setOpenId] = useState<string | null>(null);
    const [allFinished, setAllFinished] = useState(false);
    const known = useProjects();
    const { openTodo, todoModal } = useTodoOpener();
    const projectName = (slug: string) => known.find(item => item.slug === slug)?.name || slug;
    // Once the card shows one project, repeating its name says nothing.
    const projectOf = (item: WorkstreamSummary) => item.project && !project ? projectName(item.project) : null;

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
    const short = (item: WorkstreamSummary, icon: ReactNode, aside: string | null) => (
      <Foldable key={item.id} {...foldable(item)}>
        {icon}
        <span className="line-clamp-2 min-w-0 flex-1 [overflow-wrap:anywhere]" title={item.title}>{item.title}</span>
        {aside && <span className="max-w-[40%] shrink-0 truncate text-xs tabular-nums text-muted-foreground">{aside}</span>}
      </Foldable>
    );

    const filter = projects.length > 0 && (
      <KitSelect
        size="sm" value={project ?? ''} aria-label={t('filter.label')} title={t('filter.label')} className="max-w-[11rem] [--kit-fill:hsl(var(--foreground)/0.08)]"
        onValueChange={value => setProject(value || null)}
        options={[{ value: '', label: t('filter.all') }, ...projects.map(slug => ({ value: slug, label: projectName(slug) }))]}
      />
    );
    const finished = sections && finishedShown(sections.finished, allFinished);

    return (
      <Tile title={t('widget.title')} actions={handle} className={cn(className, 'border-0')} bodyClassName="px-2 pb-4 pt-2">
        <div className="flex flex-col gap-6 [container-type:inline-size]">
          {error && (
            <div role="alert" className="flex flex-wrap items-center gap-3 px-3 text-xs text-muted-foreground">
              <span className="min-w-0 flex-1">{error}</span>
              <Button size="sm" variant="flat" onClick={changed}>{t('retry')}</Button>
            </div>
          )}
          {!overview && !error && <p role="status" className="px-3 text-xs text-muted-foreground">{t('loading')}</p>}
          {sections && finished && <>
            {sections.turns.length > 0 ? (
              <Section title={t('section.turn')} count={sections.turns.length} aside={filter}>
                <ul className="space-y-1">{sections.turns.map(turn => <li key={turn.key}><TurnLine turn={turn} onOpen={setOpenId} /></li>)}</ul>
              </Section>
            ) : (
              <div className="flex min-h-7 flex-wrap items-center justify-between gap-x-2 gap-y-2 px-3">
                <p className="flex items-center gap-2.5 text-[13px] text-muted-foreground">{DONE}{t('empty.turn')}</p>
                {filter}
              </div>
            )}
            <Section title={t('section.active')} count={sections.active.length}>
              {sections.active.length > 0 ? (
                <ul className="space-y-2 [--ring:3.25rem] [@container_(min-width:500px)]:[--ring:4.5rem]">
                  {sections.active.map(item => (
                    <Foldable key={item.id} {...foldable(item)} className={ACTIVE_GRID}
                      below={<RunningMissions work={item.activity.runningWork} workstream={item.title} />}>
                      <ActiveLine item={item} project={projectOf(item)} />
                    </Foldable>
                  ))}
                </ul>
              ) : <p className="px-3 text-[13px] text-muted-foreground">{t('empty.active')}</p>}
            </Section>
            {/* Two columns, and the whole width for one left alone on its row. */}
            <div className="grid items-start gap-6 empty:hidden [@container_(min-width:640px)]:grid-cols-2 [@container_(min-width:640px)]:[&>:last-child:nth-child(odd)]:col-span-2">
              {sections.queued.length > 0 && (
                <Section title={t('section.queued')} count={sections.queued.length}>
                  <ul>{sections.queued.map(item => short(item, <CircleDashed className="size-4 shrink-0 text-muted-foreground" aria-hidden />, projectOf(item)))}</ul>
                </Section>
              )}
              {sections.blocked.length > 0 && (
                <Section title={t('section.blocked')} count={sections.blocked.length}>
                  <ul>{sections.blocked.map(work => <UnlinkedLine key={work.id} work={work} />)}</ul>
                </Section>
              )}
              {sections.working.length > 0 && (
                <Section title={t('section.working')} count={sections.working.length}>
                  <ul>{sections.working.map(work => <UnlinkedLine key={work.id} work={work} />)}</ul>
                </Section>
              )}
            </div>
            {sections.finished.length > 0 && (
              <Section title={t('section.finished')} count={sections.finished.length}>
                <ul>{finished.shown.map(item => short(item, DONE, item.closedAt ? formatDate(item.closedAt, { day: 'numeric', month: 'short' }) : null))}</ul>
                {finished.more > 0 && (
                  <button type="button" aria-expanded={allFinished} onClick={() => setAllFinished(!allFinished)} className={cn(LINE, 'w-auto text-muted-foreground hover:text-foreground')}>
                    <ChevronDown className={cn('size-4 shrink-0 motion-safe:transition-transform', allFinished && 'rotate-180')} aria-hidden />
                    {allFinished ? t('finished.less') : t('finished.more', { count: finished.more })}
                  </button>
                )}
              </Section>
            )}
          </>}
        </div>
        {todoModal}
      </Tile>
    );
  };
}
