'use client';

import { useEffect, useState, type ComponentProps, type ReactNode } from 'react';
import { t } from '@/lib/i18n';
import { cn } from '../cn';
import { KIT_FOCUS } from '../states';
import { ThinkingLine } from './message-bubble-thinking';

export interface MessageBubbleProps extends ComponentProps<'article'> {
  variant: 'person' | 'tim' | 'tim-thinking';
  name: string;
  time?: ReactNode;
  /** The TIM's mini head, drawn at 32 px. */
  head?: ReactNode;
  /** How long the TIM has been thinking, already formatted ("12 s"). */
  elapsed?: ReactNode;
  streaming?: boolean;
  /** Suppress turn announcements when restoring conversation history. */
  history?: boolean;
}

const enter = 'min-w-0 text-kit-body [overflow-wrap:anywhere] motion-safe:animate-in motion-safe:fade-in motion-safe:duration-kit-base';

export function MessageBubble({ variant, name, head, time, elapsed, streaming, history, className, children, ...props }: MessageBubbleProps) {
  const person = variant === 'person';
  const thinking = variant === 'tim-thinking';
  const [finished, setFinished] = useState(false);
  // Mount the live region empty. Streaming text never goes in it.
  useEffect(() => setFinished(variant === 'tim' && !streaming), [variant, streaming]);
  if (person) return (
    <article tabIndex={-1} {...props} aria-label={name} className={cn(KIT_FOCUS, enter,
      'ml-auto flex w-fit max-w-[min(440px,88%)] flex-col gap-2 rounded-kit-card rounded-br-kit-inline bg-kit-surface-2 px-4 py-3 text-kit-foreground', className)}>
      <div className="min-w-0 space-y-2">{children}</div>
      <footer className="self-end text-kit-micro tabular-nums text-kit-muted-foreground">{name}{time && <> · {time}</>}</footer>
    </article>
  );
  return (
    <article tabIndex={-1} {...props} aria-label={name} className={cn(KIT_FOCUS, enter,
      'grid max-w-kit-message-max-width gap-x-3 gap-y-1 text-kit-foreground-2 [&_em]:font-bold [&_em]:text-kit-primary-text',
      head ? 'grid-cols-[32px_minmax(0,1fr)]' : 'grid-cols-[minmax(0,1fr)]', className)}>
      {head && <span aria-hidden="true" className="flex size-8 items-center justify-center self-center [&>*]:max-h-full [&>*]:max-w-full">{head}</span>}
      <header className="flex min-w-0 items-baseline gap-2 self-center">
        <span className="truncate text-kit-title text-kit-foreground">{name}</span>
        {time && <span className="shrink-0 text-kit-micro tabular-nums text-kit-faint-foreground">{time}</span>}
      </header>
      <div className={cn('min-w-0 space-y-3', !!head && 'col-start-2')}>
        {children}
        {thinking && <ThinkingLine elapsed={elapsed}>{t('kitConversation.thinkingAs', { name })}</ThinkingLine>}
      </div>
      {!history && <span aria-live="polite" className="sr-only">{finished && t('kitConversation.finished', { name })}</span>}
    </article>
  );
}
