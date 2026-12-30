/** One workstream unfolded under its line: the delivery to confirm, its milestones, its linked work. */
import { createElement, Fragment, useCallback, useEffect, useState, type ReactNode } from 'react';
import { Circle, CircleCheck, CircleDot, MessageSquare } from 'lucide-react';
import { chatHref, ChatLink, chatMissionHref, type ClientContext } from '@timon/system';
import { apiErrorMessage, Button, cn } from '@timon/ui';
import { t } from '../strings.js';
import type { LinkedWork, Milestone, Workstream, WorkstreamDetail, WorkState } from './types.js';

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

function MilestoneLine({ milestone, ready }: { milestone: Milestone; ready: boolean }) {
  const validated = milestone.validatedAt !== null;
  const Icon = validated ? CircleCheck : ready ? CircleDot : Circle;
  return (
    <li className="flex min-w-0 gap-2 px-2 py-1 text-xs">
      <Icon className={cn('mt-0.5 size-3.5 shrink-0', validated || ready ? 'text-primary' : 'text-muted-foreground')} aria-hidden />
      <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
        <span className={cn(validated && 'text-muted-foreground')}>{milestone.title}</span>
        {validated && <span className="sr-only"> · {t('milestone.validated')}</span>}
        {ready && !validated && <span className="text-muted-foreground"> · {t('milestone.ready')}</span>}
        {milestone.proof && <span className="line-clamp-2 text-[11px] text-muted-foreground" title={milestone.proof}>{milestone.proof}</span>}
      </span>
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

export function Detail({ ctx, id, revision, onChanged, onOpenTodo }: {
  ctx: ClientContext;
  id: string;
  /** Changes each time the card was read again. */
  revision: number;
  onChanged: () => void;
  onOpenTodo: (id: number) => void;
}) {
  const [detail, setDetail] = useState<WorkstreamDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [deciding, setDeciding] = useState(false);
  const path = `workstreams/${encodeURIComponent(id)}`;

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

  if (!detail) return <p role={error ? 'alert' : 'status'} className="px-3 pb-3 text-xs text-muted-foreground">{error ?? t('loading')}</p>;

  const conversation = conversationHref(detail);
  const proposed = detail.deliveryProposedAt !== null && (detail.state === 'active' || detail.state === 'queued');
  return (
    <div className="space-y-4 px-1 pb-3 pt-1">
      {error && <p role="alert" className="px-2 text-xs text-destructive">{error}</p>}
      {proposed && (
        <div className="mx-2 space-y-2 rounded-md bg-primary/10 p-3 text-xs">
          <p className="font-medium">{t('delivery.question')}</p>
          {detail.deliveryNote && <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{detail.deliveryNote}</p>}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" disabled={deciding} onClick={() => { void decide(true); }}>{t('delivery.confirm')}</Button>
            <Button size="sm" variant="flat" disabled={deciding} onClick={() => { void decide(false); }}>{t('delivery.decline')}</Button>
          </div>
        </div>
      )}
      <Part title={t('detail.doneWhen')}>
        <p className="whitespace-pre-wrap px-2 text-xs [overflow-wrap:anywhere]">{detail.doneWhen}</p>
      </Part>
      <div className="grid gap-x-6 gap-y-4 [grid-template-columns:repeat(auto-fit,minmax(min(100%,16rem),1fr))]">
        {detail.milestones.length > 0 && (
          <Part title={t('detail.milestones')}>
            <ul>{detail.milestones.map(milestone => (
              <MilestoneLine key={milestone.id} milestone={milestone} ready={detail.progress.readyMilestoneIds.includes(milestone.id)} />
            ))}</ul>
          </Part>
        )}
        {detail.work.length > 0 && (
          <Part title={t('detail.work')}>
            <ul>{detail.work.map(work => <li key={work.link.id}><WorkLine work={work} onOpenTodo={onOpenTodo} /></li>)}</ul>
          </Part>
        )}
      </div>
      {conversation && (
        <Button asChild size="sm" variant="flat" className="ml-2">
          <ChatLink href={conversation}><MessageSquare aria-hidden />{t('detail.conversation')}</ChatLink>
        </Button>
      )}
    </div>
  );
}
