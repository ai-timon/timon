/**
 * One workstream unfolded under its line, in one column at any width: what comes
 * next, the missions at work, what finished means, the milestones, the linked
 * work, then what a person can do. Spacing alone separates them.
 */
import { createElement, Fragment, useCallback, useEffect, useState, type ReactNode } from 'react';
import { Circle, CircleAlert, CircleCheck, CircleDot, Hourglass, MessageSquare } from 'lucide-react';
import { chatHref, ChatLink, chatMissionHref, RunningDots, type ClientContext } from '@timon/system';
import { apiErrorMessage, Button, cn } from '@timon/ui';
import { t } from '../strings.js';
import type { LinkedWork, Milestone, RunningWork, Workstream, WorkstreamDetail, WorkstreamSummary, WorkState } from './types.js';
import { sourceHref } from './widget-model.js';

export const STATE_TEXT: Record<WorkState, string> = {
  waiting: 'text-primary',
  blocked: 'text-destructive',
  working: 'text-foreground',
  done: 'text-muted-foreground',
  unknown: 'text-muted-foreground',
};

const LINE = 'flex w-full min-w-0 items-baseline gap-3 rounded-md px-2 py-1 text-left text-xs [@media_(pointer:coarse)]:py-2.5';
const LINK = cn(LINE, 'outline-none transition-colors hover:bg-foreground/[0.06] focus-visible:ring-2 focus-visible:ring-ring');

/** The pilot's latest conversation, else the pilot itself. */
function conversationHref({ pilotAgent, lastMissionId }: Workstream): string | null {
  if (pilotAgent) return chatHref(pilotAgent, lastMissionId);
  return lastMissionId ? chatMissionHref(lastMissionId) : null;
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="min-w-0 space-y-1">
      <h4 className="px-2 text-[11px] font-medium text-muted-foreground">{title}</h4>
      {children}
    </div>
  );
}

/** Why it is stuck, else what it waits for outside, else what comes next. */
function NextStep({ item }: { item: WorkstreamSummary }) {
  const blocker = item.activity.blockers[0];
  const [Icon, text] = blocker ? [CircleAlert, t('next.blocked', { reason: blocker.reason || blocker.title })]
    : item.waitingOn ? [Hourglass, t('next.waitingOn', { what: item.waitingOn })] : [null, item.nextAction];
  if (!text) return null;
  return (
    <p className={cn('flex min-w-0 items-start gap-1.5 px-2 text-xs', blocker && 'text-destructive')}>
      {Icon && <Icon className="mt-0.5 size-3.5 shrink-0" aria-hidden />}
      <span className="min-w-0 whitespace-pre-wrap [overflow-wrap:anywhere]">{text}</span>
    </p>
  );
}

/** The dots of the Tasks card while a turn is open, a still one otherwise, in the same room so that titles line up. */
function MissionLine({ work }: { work: RunningWork }) {
  return (
    <li>
      <ChatLink href={sourceHref(work.source)} title={work.agent} className={cn(LINK, '!items-start !gap-2')}>
        <span className="flex h-4 w-[18px] shrink-0 items-center justify-center" title={work.live ? undefined : t('missions.waiting')}>
          {work.live ? <RunningDots label={t('state.working')} />
            : <span role="img" aria-label={t('missions.waiting')} className="size-1.5 rounded-full bg-muted-foreground/40" />}
        </span>
        <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{work.title}</span>
      </ChatLink>
    </li>
  );
}

/** The title only. A proof is written for whoever checks it: it stays on the mark. */
function MilestoneLine({ milestone, ready }: { milestone: Milestone; ready: boolean }) {
  const validated = milestone.validatedAt !== null;
  const Icon = validated ? CircleCheck : ready ? CircleDot : Circle;
  const state = validated ? t('milestone.validated') : ready ? t('milestone.ready') : null;
  const mark = <Icon className="size-3.5" aria-hidden />;
  return (
    <li className="flex min-w-0 gap-2 px-2 py-1 text-xs">
      {state
        ? <span role="img" aria-label={state} title={(validated && milestone.proof) || state} className="mt-px size-3.5 shrink-0 text-primary">{mark}</span>
        : <span className="mt-px size-3.5 shrink-0 text-muted-foreground">{mark}</span>}
      <span className={cn('min-w-0 flex-1 [overflow-wrap:anywhere]', validated && 'text-muted-foreground')}>{milestone.title}</span>
    </li>
  );
}

function WorkLine({ work, onOpenTodo }: { work: LinkedWork; onOpenTodo: (id: number) => void }) {
  const { kind, ref } = work.link;
  const content = <>
    <span className="min-w-0 flex-1 truncate" title={work.title}>{work.title}</span>
    <span className={cn('shrink-0 text-[11px]', STATE_TEXT[work.state])}>
      {work.state === 'unknown' ? t(`link.${kind}`) : t(`state.${work.state}`)}
    </span>
  </>;
  if (kind === 'todo') return <button type="button" className={LINK} onClick={() => onOpenTodo(Number(ref))}>{content}</button>;
  if (kind === 'pull_request') return <a href={ref} target="_blank" rel="noopener noreferrer" className={LINK}>{content}</a>;
  // The id of a series is that of its first pilot mission.
  return <ChatLink href={kind === 'task' ? `/chat?task=${encodeURIComponent(ref)}` : chatMissionHref(ref)} className={LINK}>{content}</ChatLink>;
}

export function Detail({ ctx, item, revision, onChanged, onOpenTodo }: {
  ctx: ClientContext;
  /** As the card read it: it shows at once, the milestones and the linked work are read here. */
  item: WorkstreamSummary;
  /** Changes each time the card was read again. */
  revision: number;
  onChanged: () => void;
  onOpenTodo: (id: number) => void;
}) {
  const [detail, setDetail] = useState<WorkstreamDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [deciding, setDeciding] = useState(false);
  const path = `workstreams/${encodeURIComponent(item.id)}`;

  useEffect(() => {
    let current = true;
    void (async () => {
      try {
        const response = await ctx.api(path);
        const body: unknown = await response.json().catch(() => null);
        if (!current) return;
        if (response.ok) { setDetail(body as WorkstreamDetail); setError(null); } else setError(apiErrorMessage(body, { status: response.status }));
      } catch {
        if (current) setError(t('unreachable'));
      }
    })();
    return () => { current = false; };
  }, [ctx, path, revision]);

  const decide = useCallback(async (confirm: boolean) => {
    setDeciding(true);
    try {
      const response = await ctx.api(`${path}/delivery`, { // portability: a URL
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ confirm }),
      });
      const body: unknown = await response.json().catch(() => null);
      if (response.ok) { setDetail(body as WorkstreamDetail); setError(null); onChanged(); } else setError(apiErrorMessage(body, { status: response.status }));
    } catch {
      setError(t('unreachable'));
    } finally {
      setDeciding(false);
    }
  }, [ctx, path, onChanged]);

  const { runningWork } = item.activity;
  const conversation = conversationHref(item);
  const undelivered = item.state === 'active' || item.state === 'queued';
  const proposed = detail && detail.deliveryProposedAt !== null && (detail.state === 'active' || detail.state === 'queued');
  return (
    <div className="space-y-4 pb-4 pt-1">
      {undelivered && <NextStep item={item} />}
      {runningWork.length > 0 && <ul>{runningWork.map(work => <MissionLine key={work.source} work={work} />)}</ul>}
      <Part title={t('detail.doneWhen')}>
        <p className="whitespace-pre-wrap px-2 text-xs [overflow-wrap:anywhere]">{item.doneWhen}</p>
      </Part>
      {!detail && !error && <p role="status" className="px-2 text-xs text-muted-foreground">{t('loading')}</p>}
      {!!detail?.milestones.length && (
        <Part title={t('detail.milestones')}>
          <ul>{detail.milestones.map(milestone => (
            <MilestoneLine key={milestone.id} milestone={milestone} ready={detail.progress.readyMilestoneIds.includes(milestone.id)} />
          ))}</ul>
        </Part>
      )}
      {!!detail?.work.length && (
        <Part title={t('detail.work')}>
          <ul>{detail.work.map(work => <li key={work.link.id}><WorkLine work={work} onOpenTodo={onOpenTodo} /></li>)}</ul>
        </Part>
      )}
      {error && <p role="alert" className="px-2 text-xs text-destructive">{error}</p>}
      {proposed && (
        <div className="space-y-2 px-2 text-xs">
          <p className="font-medium">{t('delivery.question')}</p>
          {detail.deliveryNote && <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{detail.deliveryNote}</p>}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" disabled={deciding} onClick={() => { void decide(true); }}>{t('delivery.confirm')}</Button>
            <Button size="sm" variant="flat" disabled={deciding} onClick={() => { void decide(false); }}>{t('delivery.decline')}</Button>
          </div>
        </div>
      )}
      {conversation && (
        <Button asChild size="sm" variant="flat" className="ml-2">
          <ChatLink href={conversation}><MessageSquare aria-hidden />{t('detail.conversation')}</ChatLink>
        </Button>
      )}
    </div>
  );
}
