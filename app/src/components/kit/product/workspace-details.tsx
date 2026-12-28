'use client';

import { useId, useState, type ComponentProps, type ReactNode } from 'react';
import { agentLabel } from '@/lib/agent-display-name-rule';
import { t } from '@/lib/i18n';
import { Button } from '../actions/button';
import { cn } from '../cn';
import { Progress } from '../display/progress';
import { StatusPill } from '../display/status-pill';
import { KIT_FILL, KIT_FOCUS_INSET } from '../states';
import { agentName, headOf, type KitAgent } from './agent-head';

type Task = { title: string; agent: KitAgent; duration: string } & (
  | { state: 'running'; progress?: ReactNode; step: number; total: number }
  | { state: 'blocked'; cause: string; resolution: ReactNode }
  | { state: 'done'; completedAt: string }
);

export interface WorkspaceDetailsProps extends ComponentProps<'aside'> {
  /** Mount as the content of a non-modal Drawer or Sheet. */
  variant?: 'drawer' | 'sheet';
  task: Task | null;
  members?: readonly { agent: KitAgent; task: string; duration: string; status?: ReactNode; onOpen: () => void }[];
  files?: readonly { path: string; added: number; removed: number; onPreview: () => void }[];
  onSeeAll?: () => void;
  onClose: () => void;
  returnFocus?: { current: HTMLElement | null };
}

export function WorkspaceDetails({ task, variant = 'drawer', members = [], files = [], onSeeAll, onClose, returnFocus,
  className, onKeyDown, ...props }: WorkspaceDetailsProps) {
  const title = useId();
  const sheet = variant === 'sheet';
  const [collapsed, setCollapsed] = useState<string[]>([]);
  const section = (key: string, label: string, contents: ReactNode) => {
    const expanded = !sheet || !collapsed.includes(key);
    return <section className="grid min-w-0 gap-2">
      <h3 className="text-kit-ui font-semibold">{sheet
        ? <button type="button" className={cn('flex min-h-kit-touch-target w-full items-center justify-between rounded-kit-item [--kit-fill:transparent]', KIT_FOCUS_INSET, KIT_FILL)}
            aria-expanded={expanded} aria-controls={title + key}
            onClick={() => setCollapsed(expanded ? [...collapsed, key] : collapsed.filter(id => id !== key))}>
            {label}<span aria-hidden="true">{expanded ? '−' : '+'}</span>
          </button>
        : label}</h3>
      <div id={title + key} hidden={!expanded}>{contents}</div>
    </section>;
  };
  const row = cn('flex w-full min-w-0 items-center gap-2 rounded-kit-item p-2 text-start text-kit-ui kit-coarse:min-h-kit-touch-target [--kit-fill:transparent] motion-safe:animate-in motion-safe:fade-in motion-safe:duration-kit-base', KIT_FILL, KIT_FOCUS_INSET);
  const duration = 'shrink-0 text-kit-small tabular-nums text-kit-muted-foreground';
  return <aside {...props} aria-labelledby={title} role="complementary"
    onKeyDown={event => {
      onKeyDown?.(event);
      if (event.key === 'Escape' && !event.defaultPrevented) {
        event.preventDefault();
        onClose();
        returnFocus?.current?.focus();
      }
    }}
    className={cn('grid max-w-full content-start gap-5 overflow-y-auto bg-kit-surface-3 p-kit-island-padding text-kit-ui text-kit-foreground shadow-kit-3 motion-safe:animate-in motion-safe:duration-kit-slow',
      sheet ? 'max-h-[90dvh] w-full rounded-t-kit-sheet motion-safe:slide-in-from-bottom' : 'h-full w-kit-drawer-width motion-safe:slide-in-from-right', className)}>
    <h2 id={title} className="text-kit-h2">{t('kitProduct.details')}</h2>
    {!task ? <p>{t('kitProduct.nothing')}</p> : <>
      {section('task', t('kitProduct.task'), <div className="grid gap-2">
        <strong className="break-words font-semibold">{task.title}</strong>
        <div className="flex items-center gap-2">{headOf(task.agent, 24)}<span className="min-w-0 flex-1 truncate">{agentLabel(task.agent)}</span><span className={duration}>{task.duration}</span></div>
        {task.state === 'running' ? <>{task.progress ?? <Progress variant="beam" label={task.title} value={task.step} max={task.total}
          className="[&>div:first-child]:sr-only" />}<span className={duration}>{t('kitProduct.steps', { step: task.step, total: task.total })}</span></>
          : task.state === 'blocked' ? <><p className="text-kit-destructive">{task.cause}</p>{task.resolution}</>
          : <p className="tabular-nums">{t('kitProduct.completed', { time: task.completedAt })}</p>}
      </div>)}
      {!!members.length && section('members', t('kitProduct.members'), members.map(({ agent, task: work, status, duration: elapsed, onOpen }) =>
        <button type="button" key={agent.name} className={row} onClick={onOpen} aria-label={[agentName(agent), work, elapsed].join(', ')}>
          {headOf(agent, 24)}
          <span className="min-w-0 flex-1"><span className="block truncate">{agentLabel(agent)}</span><span className="block truncate">{work}</span></span>
          <span aria-hidden="true" className="max-w-[40%] truncate">{status ?? <StatusPill state={agent.state} />}</span>
          <span className="sr-only" aria-live="polite" aria-atomic="true">{agentName(agent)}</span>
          <span className={duration}>{elapsed}</span>
        </button>))}
      {(files.length > 0 || onSeeAll) && section('files', t('kitProduct.files'), <>
        {files.map(file => <button key={file.path} type="button" className={row} title={file.path} onClick={file.onPreview}>
          <span className="min-w-0 flex-1 truncate text-kit-foreground-2">{file.path}</span>
          <span className={duration}>+{file.added} −{file.removed}</span>
        </button>)}
        {onSeeAll && <Button variant="ghost" onClick={onSeeAll}>{t('kitProduct.seeAll')}</Button>}
      </>)}
    </>}
  </aside>;
}
