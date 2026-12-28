'use client';

import { useId, useState, type ComponentProps, type ReactNode } from 'react';
import { Check, ChevronDown, CircleAlert, Wrench } from 'lucide-react';
import { t } from '@/lib/i18n';
import { cn } from '../cn';
import { KIT_FILL, KIT_FOCUS } from '../states';
import { Progress } from '../display/progress';
import { CodeBlock } from './code-block';

interface Tool {
  variant: 'running' | 'done' | 'failed';
  name: string;
  argument?: string;
  duration?: string;
  output: string;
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
  if (props.variant === 'stack') {
    const { tools, variant, ...rest } = props;
    container = rest;
    detail = tools.map(({ id: key, ...tool }) => <ToolCard key={key} {...tool} />);
    if (tools.length <= STACK_THRESHOLD) return <div {...rest} className={cn('space-y-1', className)}>{detail}</div>;
    title = t('kitConversation.tools', { count: tools.length });
  } else {
    const { variant, name, argument, duration, output, progress, ...rest } = props;
    container = rest;
    const Icon = variant === 'done' ? Check : variant === 'failed' ? CircleAlert : Wrench;
    title = <>
      <Icon aria-hidden="true" className={cn('size-kit-icon-size shrink-0', variant === 'done' && 'text-kit-success', variant === 'failed' && 'text-kit-destructive')} />
      <span className="sr-only">{variant === 'done' ? t('kitConversation.done') : variant === 'failed' ? t('kitConversation.failed') : t('kitConversation.working')}</span>
      <span className="truncate">{name}</span>
      <span className="flex-1 truncate text-start text-kit-foreground-2">{argument}</span>
      <span className="shrink-0 tabular-nums text-kit-faint-foreground group-hover:text-kit-muted-foreground">{duration}</span>
    </>;
    if (variant === 'running') {
      const state = progress === undefined ? { variant: 'indeterminate' as const } : { variant: 'beam' as const, value: progress };
      beam = <Progress {...state} label={name} className="px-3 [&>div:first-child]:sr-only" />;
    }
    detail = <CodeBlock code={output} />;
  }
  return (
    <div {...container} className={cn('min-w-0', className)}>
      <button type="button" id={id} aria-expanded={expanded} aria-controls={id + '-detail'} onClick={() => setExpanded(!expanded)}
        className={cn(KIT_FILL, KIT_FOCUS, 'group flex h-10 w-full items-center gap-2 rounded-kit-card px-3 text-kit-ui text-kit-foreground [--kit-fill:var(--kit-surface-1)] kit-coarse:min-h-kit-touch-target')}>
        {title}
        <ChevronDown aria-hidden="true" className={cn('ml-auto size-kit-icon-size shrink-0', expanded && 'rotate-180')} />
      </button>
      {beam}
      <div id={id + '-detail'} role="region" aria-labelledby={id} inert={!expanded}
        className={cn('grid motion-safe:transition-[grid-template-rows]', expanded ? 'grid-rows-[1fr] motion-safe:duration-kit-base' : 'grid-rows-[0fr] motion-safe:duration-kit-fast')}>
        <div className="min-h-0 min-w-0 space-y-1 overflow-hidden">{detail}</div>
      </div>
    </div>
  );
}
