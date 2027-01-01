'use client';

import { useId, useState, type ComponentProps, type ReactNode } from 'react';
import { ChevronRight, CircleAlert, CircleCheck, Wrench } from 'lucide-react';
import { t } from '@/lib/i18n';
import { cn } from '../cn';
import { KIT_FILL, KIT_FOCUS_INSET } from '../states';
import { Progress } from '../display/progress';

interface Tool {
  variant: 'running' | 'done' | 'failed';
  /** What kind of call it is: a file, a terminal, a search. A wrench by default. */
  icon?: ReactNode;
  name: string;
  argument?: string;
  duration?: string;
  output: ReactNode;
  /** Omit when the tool reports no percentage. */
  progress?: number;
}

export type ToolCardProps = Omit<ComponentProps<'div'>, 'children'> & (
  Tool | { variant: 'stack'; tools: readonly (Tool & { id: string })[] }
);

const STACK_THRESHOLD = 3;

export function ToolCard({ className, ...props }: ToolCardProps) {
  const id = useId();
  const [expanded, setExpanded] = useState(false);
  let title: ReactNode;
  let detail: ReactNode;
  let beam: ReactNode;
  let container: ComponentProps<'div'>;
  const stack = props.variant === 'stack';
  if (props.variant === 'stack') {
    const { tools, variant, ...rest } = props;
    container = rest;
    detail = tools.map(({ id: key, ...tool }) => <ToolCard key={key} {...tool} />);
    if (tools.length <= STACK_THRESHOLD) return <div {...rest} className={cn('space-y-1.5', className)}>{detail}</div>;
    title = <span className="truncate font-semibold">{t('kitConversation.tools', { count: tools.length })}</span>;
  } else {
    const { variant, name, icon, argument, duration, output, progress, ...rest } = props;
    container = rest;
    title = <>
      <span aria-hidden="true" className="flex shrink-0 text-kit-muted-foreground [&_svg]:size-kit-icon-size-sm">{icon ?? <Wrench />}</span>
      <span className="max-w-[50%] shrink-0 truncate font-semibold">{name}</span>
      <span className="min-w-0 flex-1 truncate text-start font-normal text-kit-foreground-2">{argument}</span>
      {duration && <span className="shrink-0 text-kit-micro tabular-nums text-kit-faint-foreground group-hover:text-kit-muted-foreground">{duration}</span>}
      <span className="sr-only">{variant === 'done' ? t('kitConversation.done') : variant === 'failed' ? t('kitConversation.failed') : t('kitConversation.working')}</span>
      {variant === 'done' && <CircleCheck aria-hidden="true" className="size-kit-icon-size-sm shrink-0 text-kit-success" />}
      {variant === 'failed' && <CircleAlert aria-hidden="true" className="size-kit-icon-size-sm shrink-0 text-kit-destructive" />}
      {variant === 'running' && <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-kit-state-working motion-safe:animate-pulse" />}
    </>;
    if (variant === 'running') {
      const state = progress === undefined ? { variant: 'indeterminate' as const } : { variant: 'beam' as const, value: progress };
      beam = <Progress {...state} label={name} className="px-3 pb-2 [&>div:first-child]:sr-only" />;
    }
    // code-font: raw output of a command, columns included.
    detail = <pre className="overflow-x-auto whitespace-pre-wrap rounded-kit-item bg-kit-surface-sunken px-3 py-2.5 font-mono text-kit-small font-normal leading-[18px] text-kit-muted-foreground [overflow-wrap:anywhere] [&_b]:font-semibold [&_b]:text-kit-foreground-2"><code>{output}</code></pre>;
  }
  return (
    <div {...container} className={cn('min-w-0 rounded-kit-card bg-kit-surface-1', className)}>
      <button type="button" id={id} aria-expanded={expanded} aria-controls={id + '-detail'} onClick={() => setExpanded(!expanded)}
        className={cn(KIT_FILL, KIT_FOCUS_INSET, 'group flex h-10 w-full items-center gap-2.5 rounded-kit-card px-3 text-kit-ui text-kit-foreground [--kit-fill:var(--kit-surface-1)] kit-coarse:min-h-kit-touch-target')}>
        <ChevronRight aria-hidden="true" className={cn('size-kit-icon-size-sm shrink-0 text-kit-muted-foreground motion-safe:transition-transform motion-safe:duration-kit-fast', expanded && 'rotate-90')} />
        {title}
      </button>
      {beam}
      <div id={id + '-detail'} role="region" aria-labelledby={id} inert={!expanded}
        className={cn('grid motion-safe:transition-[grid-template-rows]', expanded ? 'grid-rows-[1fr] motion-safe:duration-kit-base' : 'grid-rows-[0fr] motion-safe:duration-kit-fast')}>
        <div className="min-h-0 min-w-0 overflow-hidden">
          <div className={cn('px-2 pb-2', stack && 'space-y-0.5 [&>div]:bg-transparent')}>{detail}</div>
        </div>
      </div>
    </div>
  );
}
