'use client';

import type { ComponentProps, ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import { t } from '@/lib/i18n';
import { cn } from '../cn';
import { KIT_FILL, KIT_FOCUS } from '../states';

export interface ReplyQuoteProps extends ComponentProps<'blockquote'> {
  author: string;
  time?: ReactNode;
  /** The original article, rendered with tabIndex={-1}. */
  messageId?: string;
}

export function ReplyQuote({ author, time, messageId, children, className, ...props }: ReplyQuoteProps) {
  const quote = <>
    <span className="flex min-w-0 items-center gap-1.5 text-kit-micro font-semibold text-kit-foreground-2">
      <ChevronRight aria-hidden="true" className="size-kit-icon-size-sm shrink-0" />
      <span className="truncate tabular-nums">{author}{time && <> · {time}</>}</span>
    </span>
    <span className="line-clamp-2 text-kit-small text-kit-muted-foreground [overflow-wrap:anywhere] sm:line-clamp-1">{children}</span>
  </>;
  return (
    <blockquote {...props} aria-label={t('kitConversation.wrote', { author })}
      className={cn('min-w-0 rounded-kit-item bg-kit-surface-1', !messageId && 'space-y-0.5 px-3 py-2', className)}>
      {messageId ? (
        <a href={'#' + encodeURIComponent(messageId)} onClick={event => {
          const article = event.currentTarget.ownerDocument.getElementById(messageId);
          if (!article || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
          event.preventDefault();
          article.scrollIntoView?.({ block: 'nearest' });
          article.focus({ preventScroll: true });
        }} className={cn(KIT_FOCUS, KIT_FILL, 'block space-y-0.5 rounded-kit-item px-3 py-2 [--kit-fill:transparent] kit-coarse:min-h-kit-touch-target')}>
          {quote}
        </a>
      ) : quote}
    </blockquote>
  );
}
