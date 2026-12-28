'use client';

import { useId, useState, type ComponentProps, type ReactNode } from 'react';
import { ChevronDown, CircleAlert, CircleCheck, File, X } from 'lucide-react';
import { agentLabel } from '@/lib/agent-display-name-rule';
import { t } from '@/lib/i18n';
import { Button } from '../actions/button';
import { IconButton } from '../actions/icon-button';
import { cn } from '../cn';
import { Progress } from '../display/progress';
import { statusLabel } from '../display/status-dot';
import { StatusPill } from '../display/status-pill';
import { KIT_FILL, KIT_FOCUS_INSET } from '../states';
import { agentName, headOf, type KitAgent } from './agent-head';

type Task = { title: string; agent: KitAgent; duration: string } & (
  | { state: 'running'; progress?: ReactNode; step: number; total: number }
  | { state: 'blocked'; cause: string; resolution: ReactNode }
  | { state: 'done'; completedAt: string }
);

export interface WorkspaceDetailsProps extends ComponentProps<'aside'> {
  /** `drawer` is the panel itself. `sheet` is the content of a phone Sheet, which brings the surface, the title and the close button. */
  variant?: 'drawer' | 'sheet';
  task: Task | null;
  members?: readonly { agent: KitAgent; task: string; duration: string; status?: ReactNode; onOpen: () => void }[];
  files?: readonly { path: string; added: number; removed: number; onPreview: () => void }[];
  /** The number of files behind "See all", when the list is cut short. */
  fileCount?: number;
  onSeeAll?: () => void;
  onClose: () => void;
  returnFocus?: { current: HTMLElement | null };
}

export function WorkspaceDetails({ task, variant = 'drawer', members = [], files = [], fileCount = files.length, onSeeAll, onClose, returnFocus,
  className, onKeyDown, ...props }: WorkspaceDetailsProps) {
  const title = useId();
  const sheet = variant === 'sheet';
  const [collapsed, setCollapsed] = useState<string[]>([]);
  const section = (key: string, label: string, contents: ReactNode, action?: ReactNode) => {
    const expanded = !sheet || !collapsed.includes(key);
    return <section className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="min-w-0 flex-1 text-kit-small font-semibold text-kit-muted-foreground">{sheet
          ? <button type="button" className={cn('flex min-h-kit-touch-target w-full items-center justify-between rounded-kit-item text-start [--kit-fill:transparent]', KIT_FOCUS_INSET, KIT_FILL)}
              aria-expanded={expanded} aria-controls={title + key}
              onClick={() => setCollapsed(expanded ? [...collapsed, key] : collapsed.filter(id => id !== key))}>
              {label}<ChevronDown aria-hidden="true" className={cn('size-3.5 motion-safe:transition-transform motion-safe:duration-kit-fast', !expanded && '-rotate-90')} />
            </button>
          : label}</h3>
        {expanded && action}
      </div>
      <div id={title + key} hidden={!expanded}>{contents}</div>
    </section>;
  };
  const row = cn('flex w-full min-w-0 items-center rounded-kit-item px-2 text-start kit-coarse:min-h-kit-touch-target [--kit-fill:transparent] motion-safe:animate-in motion-safe:fade-in motion-safe:duration-kit-base', KIT_FILL, KIT_FOCUS_INSET);
  const duration = 'shrink-0 text-kit-small tabular-nums text-kit-muted-foreground';
  const line = 'flex min-w-0 items-baseline justify-between gap-3 text-kit-small tabular-nums text-kit-muted-foreground';
  const mark = 'flex items-start gap-1.5 text-kit-small font-semibold [&_svg]:mt-0.5 [&_svg]:size-3.5 [&_svg]:shrink-0';
  return <aside {...props} aria-labelledby={title} role="complementary"
    onKeyDown={event => {
      onKeyDown?.(event);
      if (event.key === 'Escape' && !event.defaultPrevented) {
        event.preventDefault();
        onClose();
        returnFocus?.current?.focus();
      }
    }}
    className={cn('grid max-w-full grid-cols-[minmax(0,1fr)] content-start text-kit-ui text-kit-foreground',
      sheet ? 'w-full gap-4' : 'w-kit-drawer-width gap-5 overflow-y-auto rounded-kit-island bg-kit-surface-3 px-5 pb-5 pt-4 shadow-kit-3 motion-safe:animate-in motion-safe:slide-in-from-right motion-safe:duration-kit-slow', className)}>
    <div className={cn('flex items-center gap-2', sheet && 'sr-only')}>
      <h2 id={title} className="min-w-0 flex-1 text-kit-title">{t('kitProduct.details')}</h2>
      {!sheet && <IconButton size="sm" aria-label={t('kitProduct.close')} icon={<X />} onClick={onClose} />}
    </div>
    {!task ? <p className="text-kit-small text-kit-foreground-2">{t('kitProduct.nothing')}</p> : <>
      <section aria-label={t('kitProduct.task')} className="grid min-w-0 gap-1.5">
        <p className={line}><span className="min-w-0 break-words"><strong className="font-semibold text-kit-foreground">{task.title}</strong> · {agentLabel(task.agent)}</span>
          <span className="shrink-0">{task.duration}</span></p>
        {task.state === 'running' ? <>{task.progress ?? <Progress variant="beam" label={task.title} value={task.step} max={task.total}
          className="[&>div:first-child]:sr-only" />}
          <p className={line}><span>{t('kitProduct.steps', { step: task.step, total: task.total })}</span><span>{statusLabel('working')}</span></p></>
          : task.state === 'blocked' ? <>
            <p className={cn(mark, 'text-kit-destructive')}><CircleAlert aria-hidden="true" /><span className="min-w-0 break-words">{t('kitProduct.blockedBy', { cause: task.cause })}</span></p>
            <div className="mt-1.5 flex">{task.resolution}</div>
          </>
            : <p className={cn(mark, 'tabular-nums text-kit-success')}><CircleCheck aria-hidden="true" />{t('kitProduct.completed', { time: task.completedAt })}</p>}
      </section>
      {!!members.length && section('members', t('kitProduct.members') + ' · ' + members.length, members.map(({ agent, task: work, status, duration: elapsed, onOpen }) =>
        <button type="button" key={agent.name} className={cn(row, 'min-h-10 gap-2.5')} onClick={onOpen} aria-label={[agentName(agent), work, elapsed].join(', ')}>
          {headOf(agent, 24)}
          <span className="min-w-0 flex-1 truncate text-kit-ui">{agentLabel(agent)}{!sheet && ' · ' + work}</span>
          <span aria-hidden="true" className="inline-flex max-w-[45%]">{status ?? <StatusPill state={agent.state} className="gap-1.5 pe-2 ps-1.5 text-kit-micro font-semibold" />}</span>
          <span className="sr-only" aria-live="polite" aria-atomic="true">{agentName(agent)}</span>
          <span className={cn(duration, 'min-w-11 text-end')}>{elapsed}</span>
        </button>))}
      {(files.length > 0 || onSeeAll) && section('files', t('kitProduct.files') + ' · ' + fileCount,
        files.map(file => <button key={file.path} type="button" className={cn(row, 'min-h-8 gap-2 text-kit-small')} title={file.path} onClick={file.onPreview}>
          <File aria-hidden="true" className="size-3.5 shrink-0 text-kit-muted-foreground" />
          <span className="min-w-0 flex-1 truncate text-kit-foreground-2">{file.path}</span>
          <span className={duration}>+{file.added}{file.removed > 0 && ' −' + file.removed}</span>
        </button>),
        onSeeAll && <Button variant="link" className="text-kit-small" onClick={onSeeAll}>{t('kitProduct.seeAll')}</Button>)}
    </>}
  </aside>;
}
