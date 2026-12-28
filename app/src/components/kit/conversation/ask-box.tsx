'use client';

import { useEffect, useId, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, X } from 'lucide-react';
import { t } from '@/lib/i18n';
import { NativeViewCover } from '@/lib/native-view-cover';
import { Button } from '../actions/button';
import { cn } from '../cn';
import { KIT_FILL, KIT_FOCUS } from '../states';
import { useKeyboardInset } from './composer';

type Recipient = { id: string; name: string; head?: ReactNode; shortcut?: ReactNode };
type Intent = 'ask' | 'inform';

export interface AskBoxProps extends Omit<ComponentProps<'div'>, 'onChange' | 'onSubmit'> {
  variant?: 'desktop' | 'phone';
  open: boolean;
  onOpenChange: (open: boolean) => void;
  shortcut?: (event: KeyboardEvent) => boolean;
  recipient: Recipient;
  recipients: readonly Recipient[];
  onRecipient: (recipient: Recipient) => void;
  value: string;
  onChange: (text: string) => void;
  /** A safe written reference provided by the caller, never read from the DOM. */
  page?: string;
  onSubmit: (intent: Intent, text: string, page?: string) => void;
  sending?: Intent;
  error?: string;
  sent?: boolean;
  answer?: boolean;
  onOpenConversation: () => void;
}

function defaultShortcut(event: KeyboardEvent) {
  return (event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === 'j';
}

export function AskBox({ variant = 'desktop', open, onOpenChange, shortcut = defaultShortcut, recipient, recipients,
  onRecipient, value, onChange, page, onSubmit, sending, error, sent, answer, onOpenConversation, className, style, onKeyDown, ...props }: AskBoxProps) {
  const id = useId();
  const bottom = useKeyboardInset();
  const [present, setPresent] = useState(open);
  const [joined, setJoined] = useState(true);
  const [picking, setPicking] = useState(false);
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);
  const field = useRef<HTMLTextAreaElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const phone = variant === 'phone';
  const matches = recipients.filter(r => r.name.toLowerCase().includes(query.trim().toLowerCase()));
  // Keep the native view covered until the exit fade has actually finished.
  useEffect(() => {
    if (open || sent) {
      setPresent(open && !sent);
      return;
    }
    const fade = (field.current ?? search.current)?.closest('[role=dialog]')?.getAnimations?.()[0];
    if (!fade || fade.playState === 'finished') {
      setPresent(false);
      return;
    }
    const finish = () => setPresent(false);
    fade.addEventListener('finish', finish);
    fade.addEventListener('cancel', finish);
    return () => {
      fade.removeEventListener('finish', finish);
      fade.removeEventListener('cancel', finish);
    };
  }, [open, sent]);
  useEffect(() => {
    function keyboard(event: KeyboardEvent) {
      if (event.defaultPrevented || !shortcut(event)) return;
      event.preventDefault();
      if (!open || sent) onOpenChange(true);
      else if (picking) setPicking(false);
      else field.current?.focus();
    }
    document.addEventListener('keydown', keyboard);
    return () => document.removeEventListener('keydown', keyboard);
  }, [shortcut, onOpenChange, open, sent, picking]);
  useEffect(() => {
    if (open && document.activeElement instanceof HTMLElement) opener.current = document.activeElement;
  }, [open]);
  useEffect(() => {
    if (sent) setJoined(true);
    if (!open || sent) setPicking(false);
    else if (picking) search.current?.focus();
    else field.current?.focus();
  }, [open, picking, sent]);
  useEffect(() => {
    if (picking) document.getElementById(id + index)?.scrollIntoView?.({ block: 'nearest' });
  }, [id, index, picking]);
  if ((!open && !present) || typeof document === 'undefined') return null;
  const position = cn('fixed z-50 max-w-full text-kit-ui text-kit-foreground shadow-kit-2',
    phone ? 'inset-x-0 rounded-t-kit-sheet' : 'right-4 w-kit-askbox-width max-w-[calc(100%-2rem)] rounded-kit-card');
  const placement = { bottom: bottom + (phone ? 0 : 16), ...style };
  if (sent) return createPortal(
    <div {...props} onKeyDown={onKeyDown} className={cn('fixed right-4 z-50 max-w-[calc(100%-2rem)] rounded-kit-chip bg-kit-surface-3 shadow-kit-2 animate-in fade-in duration-kit-slow motion-safe:zoom-in-95', className)}
      style={{ bottom: bottom + 16, ...style }}>
      <NativeViewCover />
      <Button variant="ghost" className="w-full text-kit-foreground" onClick={onOpenConversation}>
        {t('kitConversation.sent', { name: recipient.name })}
        {answer && <span className="ml-2 inline-block size-kit-dot-size rounded-full bg-kit-primary" role="status" aria-label={t('kitConversation.arrived')} />}
      </Button>
    </div>, document.body);
  function submit(intent: Intent) {
    if (!sending && value.trim()) onSubmit(intent, value, joined ? page : undefined);
  }
  function choose(item: Recipient) {
    if (sending) return;
    onRecipient(item);
    setPicking(false);
  }
  function dismiss() {
    onOpenChange(false);
    opener.current?.focus();
  }
  const pageButton = page && <Button variant="secondary" aria-pressed={joined} title={page} className="shrink rounded-kit-chip px-2 text-kit-small [--kit-fill:var(--kit-surface-4)]"
    onClick={() => setJoined(!joined)} disabled={!!sending}>{joined ? t('kitConversation.page') : t('kitConversation.without')}</Button>;
  return createPortal(
    <div {...props} role="dialog" inert={!open} aria-modal="false" aria-label={t('kitConversation.askName', { name: recipient.name })}
      className={cn(position, 'space-y-3 overflow-y-auto bg-kit-surface-3 p-4',
        open ? 'animate-in fade-in motion-safe:slide-in-from-bottom-2 duration-kit-base' : 'animate-out fade-out duration-kit-fast fill-mode-forwards',
        phone && 'pb-[calc(1rem+env(safe-area-inset-bottom))]', className)}
      style={{ maxHeight: 'calc(100dvh - ' + bottom + 'px)', ...placement }}
      onKeyDown={event => {
        onKeyDown?.(event);
        if (event.defaultPrevented || event.nativeEvent.isComposing || event.key !== 'Escape') return;
        event.stopPropagation();
        if (picking) setPicking(false);
        else dismiss();
      }}>
      <NativeViewCover />
      {phone && <div aria-hidden="true" className="mx-auto h-kit-sheet-handle-height w-kit-sheet-handle-width rounded-full bg-kit-control-off" />}
      <div className="flex items-center justify-between gap-2">
        <Button variant="ghost" icon={recipient.head} aria-haspopup="listbox" aria-expanded={picking} disabled={!!sending}
          className="shrink px-2" onClick={() => { setPicking(!picking); setIndex(Math.max(0, recipients.findIndex(r => r.id === recipient.id))); setQuery(''); }}>
          {recipient.name} <ChevronDown aria-hidden="true" className="inline size-kit-icon-size-sm" />
        </Button>
        {!phone && pageButton}
        <Button variant="ghost" aria-label={t('kitConversation.close')} className="size-8 p-0 kit-coarse:size-kit-touch-target" onClick={dismiss}>
          <X className="size-kit-icon-size" aria-hidden="true" />
        </Button>
      </div>
      {picking && <div className={cn('flex gap-2', phone ? 'flex-col-reverse' : 'flex-col')}>
        <input ref={search} role="combobox" aria-expanded="true" aria-controls={id} aria-activedescendant={matches[index] && id + index}
          aria-label={t('kitConversation.search')} placeholder={t('kitConversation.search')} value={query}
          className={cn(KIT_FOCUS, KIT_FILL, 'rounded-kit-item p-2 [--kit-fill:var(--kit-surface-sunken)] kit-coarse:text-base')}
          onChange={event => { setQuery(event.target.value); setIndex(0); }}
          onKeyDown={event => {
            if (event.nativeEvent.isComposing) return;
            if (event.key === 'Enter' && matches[index]) {
              event.preventDefault();
              choose(matches[index]);
            }
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
              event.preventDefault();
              setIndex(Math.max(0, Math.min(matches.length - 1, index + (event.key === 'ArrowDown' ? 1 : -1))));
            }
          }} />
        <span role="status" className="text-kit-small text-kit-muted-foreground">{t('kitConversation.matches', { count: matches.length, total: recipients.length })}</span>
        <ul role="listbox" aria-label={t('kitConversation.search')} id={id} className="max-h-48 overflow-auto">
          {matches.map((item, i) => <li role="option" key={item.id} id={id + i} aria-selected={item.id === recipient.id}
            onClick={() => choose(item)} className={cn(KIT_FILL, 'flex min-h-kit-touch-target cursor-pointer items-center gap-2 rounded-kit-item px-3',
              i === index ? '[--kit-fill:var(--kit-surface-4)]' : '[--kit-fill:transparent]')}>
            {item.head}<span className="flex-1 truncate">{item.name}</span>{item.shortcut}
          </li>)}
        </ul>
      </div>}
      {!(phone && picking) && <>
        <textarea ref={field} rows={3} value={value} readOnly={!!sending} aria-label={t('kitConversation.message', { name: recipient.name })}
          aria-invalid={!!error} aria-describedby={error ? id + '-error' : undefined}
          placeholder={t('kitConversation.write', { name: recipient.name })} onChange={event => onChange(event.target.value)}
          className={cn(KIT_FOCUS, KIT_FILL, 'block w-full resize-none rounded-kit-item p-3 text-kit-body [--kit-fill:var(--kit-surface-sunken)] kit-coarse:text-base')}
          onKeyDown={event => {
            if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
            event.preventDefault();
            if (!event.repeat) submit(event.ctrlKey ? 'inform' : 'ask');
          }} />
        {error && <p id={id + '-error'} role="alert" className="text-kit-small text-kit-destructive">{error}</p>}
        <div className="flex items-center justify-end gap-2">
          {phone ? pageButton : <span className="mr-auto text-kit-small text-kit-muted-foreground">{t('kitConversation.help')}</span>}
          {(['inform', 'ask'] as const).map(intent => <Button key={intent} variant={intent === 'ask' ? 'primary' : 'secondary'}
            className={phone ? 'h-kit-phone-action-height min-h-kit-touch-target px-3' : undefined}
            loading={sending === intent} disabled={!value.trim() || (!!sending && sending !== intent)} onClick={() => submit(intent)}>
            {intent === 'ask' ? t('kitConversation.ask') : t('kitConversation.inform')}
          </Button>)}
        </div>
      </>}
    </div>, document.body);
}
