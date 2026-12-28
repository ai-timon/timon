'use client';

import { useEffect, useState, type ComponentProps, type ReactNode } from 'react';
import { t } from '@/lib/i18n';
import { cn } from '../cn';
import { KIT_FOCUS } from '../states';

export interface MessageBubbleProps extends ComponentProps<'article'> {
  variant: 'person' | 'tim' | 'tim-thinking';
  name: string;
  time?: ReactNode;
  head?: ReactNode;
  streaming?: boolean;
  /** Suppress turn announcements when restoring conversation history. */
  history?: boolean;
}

export function MessageBubble({ variant, name, head, time, streaming, history, className, children, ...props }: MessageBubbleProps) {
  const person = variant === 'person';
  const thinking = variant === 'tim-thinking';
  const [finished, setFinished] = useState(false);
  // Mount the live region empty. Streaming text never goes in it.
  useEffect(() => setFinished(variant === 'tim' && !streaming), [variant, streaming]);
  return (
    <article tabIndex={-1} {...props} aria-label={name} className={cn(KIT_FOCUS,
      'min-w-0 space-y-1 text-kit-body [overflow-wrap:anywhere] motion-safe:animate-in motion-safe:fade-in motion-safe:duration-kit-base',
      person ? 'ml-auto w-fit max-w-[88%] rounded-kit-island rounded-br-kit-inline bg-kit-surface-2 px-4 py-3 text-kit-foreground'
        : 'max-w-kit-message-max-width text-kit-foreground-2', className,
    )}>
      <header className={cn('flex items-center gap-2 text-kit-small', person ? 'text-kit-muted-foreground' : 'text-kit-faint-foreground')}>
        {!person && head && <span aria-hidden="true" className="size-6 shrink-0">{head}</span>}
        <span className={cn('truncate', !person && 'text-kit-ui font-semibold text-kit-foreground')}>{name}</span>
        {time}
      </header>
      {thinking ? (
        <div className="flex items-center gap-1">
          <span className="motion-safe:sr-only">{t('kitConversation.thinking')}</span>
          {[0, 1, 2].map(i => <span key={i} aria-hidden="true" style={{ animationDelay: i * 150 + 'ms' }}
            className="size-1.5 rounded-full bg-current motion-safe:animate-pulse motion-safe:[animation-duration:1.2s] motion-reduce:hidden" />)}
        </div>
      ) : children}
      {!person && !history && <span aria-live="polite" className="sr-only">{finished && t('kitConversation.finished', { name })}</span>}
    </article>
  );
}
