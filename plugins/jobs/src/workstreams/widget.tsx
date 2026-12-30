/**
 * The card, made for the wide part of the cockpit with the conversation beside
 * it, and usable in a narrow column: it stacks on its own width, not the
 * window's.
 *
 * Kept low on purpose, for a person with several workstreams on each of several
 * projects: what waits for them, each active workstream in two or three lines,
 * then the rest folded in one row. Everything else is one click away, in the
 * detail unfolded under the line (`widget-detail.tsx`).
 */
import { createElement, Fragment, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ChevronDown, ChevronRight, CircleAlert, CircleCheck, CircleDashed, CircleDot, CircleMinus, Hourglass } from 'lucide-react';
import { ChatLink, useProjects, type ClientContext, type WidgetProps } from '@timon/system';
import { apiErrorMessage, Button, cn, formatDate, KitSelect, Tile, useTodoOpener, useWidgetAttention } from '@timon/ui';
import { t } from '../strings.js';
import { WORKSTREAM_CHANGED, type UnlinkedWork, type WorkstreamOverview, type WorkstreamSummary } from './types.js';
import { Detail } from './widget-detail.js';
import { firstOf, projectsOf, sectionsOf, sourceHref, touchesRunning, type Sections, type Turn } from './widget-model.js';
import { ActiveItem, Foldable, Folds, LINE, Section, type Fold } from './widget-parts.js';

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
    <span className="flex min-w-0 flex-1 flex-col [@container_(min-width:500px)]:!flex-row [@container_(min-width:500px)]:!items-baseline [@container_(min-width:500px)]:!gap-3">
      <span className="min-w-0 flex-1 truncate font-medium" title={turn.title}>{turn.title}</span>
      <span className="min-w-0 truncate text-xs text-muted-foreground [@container_(min-width:500px)]:!max-w-[45%]">
        {t(`turn.${turn.kind}`)}{turn.workstream && ` · ${turn.workstream}`}
      </span>
    </span>
    <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
  </>;
  const className = cn(LINE, 'bg-primary/10 hover:bg-primary/15');
  if ('source' in target) return <ChatLink href={sourceHref(target.source)} className={className}>{content}</ChatLink>;
  return <button type="button" className={className} onClick={() => onOpen(target.workstreamId)}>{content}</button>;
}

/** Why it is stuck, else what it waits for outside, else what comes next: cut short until the workstream is unfolded. */
function nextStep(item: WorkstreamSummary, open: boolean): ReactNode {
  const blocker = item.activity.blockers[0];
  const [Icon, text] = blocker ? [CircleAlert, t('next.blocked', { reason: blocker.reason || blocker.title })]
    : item.waitingOn ? [Hourglass, t('next.waitingOn', { what: item.waitingOn })] : [null, item.nextAction];
  if (!text) return null;
  return (
    <span className={cn('flex min-w-0 items-start gap-1.5', blocker ? 'text-destructive' : 'text-muted-foreground')}>
      {Icon && <Icon className="mt-0.5 size-3.5 shrink-0" aria-hidden />}
      <span className={cn('min-w-0 [overflow-wrap:anywhere]', open ? 'whitespace-pre-wrap' : 'line-clamp-2')}>{text}</span>
    </span>
  );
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

/** The first lines of a long list, and a button for the rest. */
function Shortened<T>({ items, children }: { items: readonly T[]; children: (item: T) => ReactNode }) {
  const [all, setAll] = useState(false);
  const { shown, more } = firstOf(items, all);
  return <>
    <ul className="space-y-0.5">{shown.map(children)}</ul>
    {more > 0 && (
      <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className={cn(LINE, 'w-auto text-xs text-muted-foreground hover:text-foreground')}>
        <ChevronDown className={cn('size-3.5 shrink-0 motion-safe:transition-transform', all && 'rotate-180')} aria-hidden />
        {all ? t('finished.less') : t('finished.more', { count: more })}
      </button>
    )}
  </>;
}

export function workstreamsWidget(ctx: ClientContext) {
  return function WorkstreamsWidget({ handle, className }: WidgetProps) {
    const { overview, error, revision, reload } = useOverview(ctx);
    const [project, setProject] = useState<string | null>(null);
    const [openId, setOpenId] = useState<string | null>(null);
    const [openFold, setOpenFold] = useState<string | null>(null);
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
    // One proposed for delivery before it started is in a fold.
    const openTurn = (id: string) => {
      setOpenId(id);
      if (sections?.queued.some(item => item.id === id)) setOpenFold('queued');
    };
    const foldsOf = ({ queued, blocked, working, finished }: Sections): Fold[] => [
      {
        key: 'queued', title: t('section.queued'), count: queued.length,
        content: <ul>{queued.map(item => short(item, <CircleDashed className="size-4 shrink-0 text-muted-foreground" aria-hidden />, projectOf(item)))}</ul>,
      },
      { key: 'blocked', title: t('section.blocked'), count: blocked.length, alert: true, content: <ul>{blocked.map(work => <UnlinkedLine key={work.id} work={work} />)}</ul> },
      { key: 'working', title: t('section.working'), count: working.length, content: <ul>{working.map(work => <UnlinkedLine key={work.id} work={work} />)}</ul> },
      {
        key: 'finished', title: t('section.finished'), count: finished.length,
        content: <Shortened items={finished}>{item => short(item, DONE, item.closedAt ? formatDate(item.closedAt, { day: 'numeric', month: 'short' }) : null)}</Shortened>,
      },
    ].filter(fold => fold.count > 0);

    const filter = projects.length > 0 && (
      <KitSelect
        size="sm" value={project ?? ''} aria-label={t('filter.label')} title={t('filter.label')} className="max-w-[11rem] [--kit-fill:hsl(var(--foreground)/0.08)]"
        onValueChange={value => setProject(value || null)}
        options={[{ value: '', label: t('filter.all') }, ...projects.map(slug => ({ value: slug, label: projectName(slug) }))]}
      />
    );

    return (
      <Tile title={t('widget.title')} actions={handle} className={cn(className, 'border-0')} bodyClassName="px-2 pb-2 pt-1">
        <div className="flex flex-col gap-2 [container-type:inline-size]">
          {error && (
            <div role="alert" className="flex flex-wrap items-center gap-3 px-2 text-xs text-muted-foreground">
              <span className="min-w-0 flex-1">{error}</span>
              <Button size="sm" variant="flat" onClick={changed}>{t('retry')}</Button>
            </div>
          )}
          {!overview && !error && <p role="status" className="px-3 text-xs text-muted-foreground">{t('loading')}</p>}
          {sections && <>
            {sections.turns.length > 0 ? (
              <Section title={t('section.turn')} count={sections.turns.length} aside={filter}>
                <Shortened items={sections.turns}>{turn => <li key={turn.key}><TurnLine turn={turn} onOpen={openTurn} /></li>}</Shortened>
              </Section>
            ) : (
              <div className="flex min-h-7 flex-wrap items-center justify-between gap-x-2 gap-y-1 px-2">
                <p className="flex items-center gap-2 text-[13px] text-muted-foreground">{DONE}{t('empty.turn')}</p>
                {filter}
              </div>
            )}
            <Section title={t('section.active')} count={sections.active.length}>
              {sections.active.length > 0 ? (
                <ul>
                  {sections.active.map(item => (
                    <ActiveItem key={item.id} {...foldable(item)} title={item.title} project={projectOf(item)} progress={item.progress}
                      work={item.activity.runningWork} next={nextStep(item, openId === item.id)} />
                  ))}
                </ul>
              ) : <p className="px-2 text-[13px] text-muted-foreground">{t('empty.active')}</p>}
            </Section>
            <Folds folds={foldsOf(sections)} open={openFold} onOpen={setOpenFold} />
          </>}
        </div>
        {todoModal}
      </Tile>
    );
  };
}
