'use client';

import type { ComponentProps } from 'react';
import { t } from '@/lib/i18n';
import { cn } from '../cn';
import { KIT_FILL, KIT_FOCUS } from '../states';

export interface ReplyQuoteProps extends ComponentProps<'blockquote'> {
  author: string;
  /** The original article, rendered with tabIndex={-1}. */
  messageId?: string;
}

export function ReplyQuote({ author, messageId, children, className, ...props }: ReplyQuoteProps) {
  const quote = <>
    <span className="block truncate font-semibold text-kit-foreground">{author}</span>
    <span className="line-clamp-2 text-kit-muted-foreground [overflow-wrap:anywhere] sm:line-clamp-1">{children}</span>
  </>;
  return (
    <blockquote {...props} aria-label={t('kitConversation.wrote', { author })}
      className={cn('min-w-0 rounded-kit-item bg-kit-surface-1 text-kit-ui', !messageId && 'px-3 py-2', className)}>
      {messageId ? (
        <a href={'#' + encodeURIComponent(messageId)} onClick={event => {
          const article = event.currentTarget.ownerDocument.getElementById(messageId);
          if (!article || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
          event.preventDefault();
          article.scrollIntoView?.({ block: 'nearest' });
          article.focus({ preventScroll: true });
        }} className={cn(KIT_FOCUS, KIT_FILL, 'block rounded-kit-item px-3 py-2 [--kit-fill:transparent] kit-coarse:min-h-kit-touch-target')}>
          {quote}
        </a>
      ) : quote}
    </blockquote>
  );
}
