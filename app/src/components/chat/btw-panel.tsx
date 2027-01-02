'use client';

/**
 * The side questions of a conversation (`/btw`), as one floor of the stack
 * above the composer: each question with its answer, and a field to go on.
 * Nothing of it enters the thread. Closing it hides it, `/btw` brings it back.
 */
// Explicit import: the test compilation turns JSX into `React.createElement` (tsconfig `jsx: preserve`).
import React, { useEffect, useLayoutEffect, useRef, useState, type Ref } from 'react';
import { ArrowUp, Check, Copy, Loader2, RotateCcw, X } from 'lucide-react';
import { toast } from 'sonner';
import {
  askBtw, btwFocused, btwPending, closeBtw, retryBtw, setBtwDraft, useBtwThread,
  BTW_QUESTION_MAX, type BtwExchange,
} from '@/lib/btw';
import { copyToClipboard } from '@/lib/clipboard';
import { t } from '@/lib/i18n';
import { fitTextarea, observeTextareaWidth } from '@/lib/textarea-autosize';
import { cn } from '@/lib/utils';
import { agentTextHtml, useHighlighterVersion } from './bubble-html';
import { composerTrayClass } from './composer-stack';
import { CARD_FIELD } from './docked-card';

/** About four lines of a follow-up before its field scrolls. */
const FIELD_MAX_HEIGHT = 96;

const iconButton =
  'inline-flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-40';

export function BtwPanel({ missionId, answersRef, onContentClick, onDismiss }: {
  missionId: string | null;
  /** The list of answers, for the page's handling of the links in them. */
  answersRef?: Ref<HTMLDivElement>;
  /** A click in an answer: its copy buttons and file links are plain HTML, the page's own handler runs them. */
  onContentClick?: (event: MouseEvent) => void;
  /** Closed from the keyboard: the focus has to go somewhere. */
  onDismiss?: () => void;
}) {
  const thread = useBtwThread(missionId);
  const { open, shown, focus, draft, exchanges } = thread;
  const panel = useRef<HTMLElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const pending = btwPending(thread);
  const last = exchanges.at(-1);

  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => panel.current?.scrollIntoView({ block: 'nearest' }));
    return () => cancelAnimationFrame(frame);
  }, [open, shown]);
  useEffect(() => {
    if (!open || !focus || !missionId) return;
    field.current?.focus({ preventScroll: true });
    btwFocused(missionId);
  }, [open, focus, missionId]);
  // The newest question stays at the top: a long answer is read from its start.
  useLayoutEffect(() => {
    const el = list.current;
    const newest = el?.lastElementChild as HTMLElement | null | undefined;
    if (el && newest) el.scrollTop = newest.offsetTop;
  }, [open, missionId, last?.id, last?.status]);
  useLayoutEffect(() => {
    if (field.current) fitTextarea(field.current, FIELD_MAX_HEIGHT, true);
  }, [open, draft]);
  useEffect(() => (field.current ? observeTextareaWidth(field.current, FIELD_MAX_HEIGHT) : undefined), [open, missionId]);

  if (!open || !missionId) return null;

  const question = draft.trim();
  const canAsk = question !== '' && !pending;
  const ask = () => {
    if (canAsk && askBtw(missionId, question)) setBtwDraft(missionId, '');
  };
  const label = t(exchanges.length > 0 ? 'btw.followUp' : 'btw.first');

  return (
    <section
      ref={panel}
      data-btw-panel=""
      aria-label={t('btw.title')}
      className={cn(composerTrayClass(), 'flex flex-col gap-1.5 px-3.5 pt-1.5')}
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || e.nativeEvent.isComposing) return;
        e.preventDefault();
        e.stopPropagation();
        closeBtw(missionId);
        onDismiss?.();
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="m-0 min-w-0 truncate text-[12.5px] font-medium">{t('btw.title')}</h3>
        <button
          type="button"
          className={cn(iconButton, '-mr-1.5')}
          aria-label={t('btw.close')}
          title={t('btw.close')}
          onClick={(e) => {
            closeBtw(missionId);
            // `detail` is 0 for a button pressed from the keyboard.
            if (e.detail === 0) onDismiss?.();
          }}
        >
          <X className="size-3.5" aria-hidden />
        </button>
      </div>
      {exchanges.length > 0 && (
        <div
          ref={(el) => {
            list.current = el;
            if (typeof answersRef === 'function') answersRef(el);
            else if (answersRef) answersRef.current = el;
          }}
          aria-live="polite"
          onClick={(e) => onContentClick?.(e.nativeEvent)}
          className="relative flex max-h-60 flex-col gap-3 overflow-y-auto overscroll-contain scrollbar-hover"
        >
          {exchanges.map((exchange) => (
            <Exchange
              key={exchange.id}
              exchange={exchange}
              canRetry={!pending}
              onRetry={() => retryBtw(missionId, exchange.id)}
            />
          ))}
        </div>
      )}
      <div className={cn('flex items-end gap-1 rounded-lg py-0.5 pl-2.5 pr-1 focus-within:ring-2 focus-within:ring-ring', CARD_FIELD)}>
        <textarea
          ref={field}
          rows={1}
          value={draft}
          maxLength={BTW_QUESTION_MAX}
          aria-label={label}
          placeholder={label}
          className="min-w-0 flex-1 resize-none bg-transparent py-1 text-[13px] leading-relaxed outline-none placeholder:text-muted-foreground/70 [@media_(pointer:coarse)]:text-[16px]"
          onChange={(e) => setBtwDraft(missionId, e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return;
            e.preventDefault();
            ask();
          }}
        />
        <button type="button" className={cn(iconButton, 'mb-0.5')} disabled={!canAsk} aria-label={t('btw.ask')} title={t('btw.ask')} onClick={ask}>
          <ArrowUp className="size-3.5" aria-hidden />
        </button>
      </div>
    </section>
  );
}

function Exchange({ exchange, canRetry, onRetry }: {
  exchange: BtwExchange;
  canRetry: boolean;
  onRetry: () => void;
}) {
  const { question, status, answer, error } = exchange;
  const highlighter = useHighlighterVersion();
  return (
    <div data-btw-exchange={status} className="flex min-w-0 flex-col gap-1">
      <p className="m-0 line-clamp-3 whitespace-pre-wrap break-words text-[12.5px] text-muted-foreground" title={question}>{question}</p>
      {status === 'pending' && (
        <p className="m-0 flex items-center gap-1.5 text-[13px] text-muted-foreground">
          <Loader2 className="size-3.5 shrink-0 animate-spin motion-reduce:animate-none" aria-hidden />
          {t('btw.pending')}
        </p>
      )}
      {status === 'failed' && (
        <div className="flex items-start gap-1">
          <p className="m-0 min-w-0 flex-1 break-words text-[13px] text-destructive">{error}</p>
          <button type="button" className={iconButton} disabled={!canRetry} aria-label={t('btw.retry')} title={t('btw.retry')} onClick={onRetry}>
            <RotateCcw className="size-3.5" aria-hidden />
          </button>
        </div>
      )}
      {status === 'answered' && (
        <div className="flex items-start gap-1">
          {/* Sanitized by `mdToSafeHtml`, as the agent's own messages. */}
          <div className="chat-bubble min-w-0 flex-1 text-[13px] leading-relaxed" dangerouslySetInnerHTML={{ __html: agentTextHtml([answer], highlighter) }} />
          <CopyAnswer text={answer} />
        </div>
      )}
    </div>
  );
}

function CopyAnswer({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(timer);
  }, [copied]);
  const label = t(copied ? 'chatPage.copied' : 'btw.copy');
  return (
    <button
      type="button"
      className={iconButton}
      aria-label={label}
      title={label}
      onClick={() => void copyToClipboard(text).then((ok) => {
        if (ok) setCopied(true);
        else toast.error(t('chatPage.copyFailed'));
      })}
    >
      {copied ? <Check className="size-3.5" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
    </button>
  );
}
