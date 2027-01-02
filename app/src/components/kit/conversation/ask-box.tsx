'use client';

import { useEffect, useId, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, CircleAlert, FileText, Maximize2, Plus, X } from 'lucide-react';
import { t } from '@/lib/i18n';
import { NativeViewCover } from '@/lib/native-view-cover';
import { Button } from '../actions/button';
import { IconButton } from '../actions/icon-button';
import { fieldClass } from '../actions/input-field';
import { Kbd } from '../display/kbd';
import { cn } from '../cn';
import { KIT_FILL, KIT_FOCUS } from '../states';
import { HeadSlot, RecipientHeads, RecipientPicker, type Recipient } from './ask-box-picker';
import { AskBoxTab } from './ask-box-tab';
import { useKeyboardInset } from './composer';

type Intent = 'ask' | 'inform';

export interface AskBoxProps extends Omit<ComponentProps<'div'>, 'onChange' | 'onSubmit'> {
  variant?: 'desktop' | 'phone';
  open: boolean;
  onOpenChange: (open: boolean) => void;
  shortcut?: (event: KeyboardEvent) => boolean;
  recipient: Recipient;
  recipients: readonly Recipient[];
  onRecipient: (recipient: Recipient) => void;
  /** `heads` puts every TIM on the first line, for five or fewer. */
  picker?: 'list' | 'heads';
  value: string;
  onChange: (text: string) => void;
  /** A safe written reference provided by the caller, never read from the DOM. */
  page?: string;
  /** Whether the page goes along until the person decides otherwise. */
  pageJoined?: boolean;
  onSubmit: (intent: Intent, text: string, page?: string) => void;
  sending?: Intent;
  error?: string;
  sent?: boolean;
  /** The answer is there. Its first words, when given, are shown on the tab. */
  answer?: boolean | string;
  onOpenConversation: () => void;
  /** Draws the box where it is written, in a panel, instead of above the page: no shortcut, no focus taken. */
  inline?: boolean;
  /** Opens with the list of recipients already unfolded. */
  pickerOpen?: boolean;
  /** What the TIM asks, with its own way to answer (a `DecisionCard`): it takes the place of the message. */
  question?: ReactNode;
}

function defaultShortcut(event: KeyboardEvent) {
  return (event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === 'j';
}

export function AskBox({ variant = 'desktop', open, onOpenChange, shortcut = defaultShortcut, recipient, recipients, onRecipient,
  picker = 'list', value, onChange, page, pageJoined = true, onSubmit, sending, error, sent, answer, onOpenConversation, inline, pickerOpen = false, question, className, style, onKeyDown, ...props }: AskBoxProps) {
  const id = useId();
  const bottom = useKeyboardInset();
  const [present, setPresent] = useState(open);
  const [joined, setJoined] = useState(pageJoined);
  const [picking, setPicking] = useState(pickerOpen);
  // A list that was already there when an inline box appeared did not ask for the focus.
  const asked = useRef(!inline);
  const box = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const intended = useRef<Intent>('ask');
  const phone = variant === 'phone';
  // Keep the native view covered until the exit fade has actually finished.
  useEffect(() => {
    if (open || sent) {
      setPresent(open && !sent);
      return;
    }
    const fade = box.current?.getAnimations?.()[0];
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
    if (inline) return;
    function keyboard(event: KeyboardEvent) {
      if (event.defaultPrevented || !shortcut(event)) return;
      event.preventDefault();
      if (!open || sent) onOpenChange(true);
      else if (picking) setPicking(false);
      else field.current?.focus();
    }
    document.addEventListener('keydown', keyboard);
    return () => document.removeEventListener('keydown', keyboard);
  }, [shortcut, onOpenChange, open, sent, picking, inline]);
  useEffect(() => {
    const active = document.activeElement;
    if (open) {
      if (active instanceof HTMLElement) opener.current = active;
      return;
    }
    // Closed by its caller, a message having left: the focus must not stay in a box that is gone.
    if (!inline && (!active || active === document.body || box.current?.contains(active))) opener.current?.focus();
    opener.current = null;
  }, [open, inline]);
  const picked = useRef(false);
  useEffect(() => {
    if (sent) setJoined(pageJoined);
    if (!open || sent) setPicking(false);
    // The list takes the focus itself; leaving it gives the focus back to the message.
    else if (!picking && (!inline || picked.current)) field.current?.focus();
    picked.current = picking;
  }, [open, picking, sent, inline, pageJoined]);
  if ((!open && !present) || typeof document === 'undefined') return null;
  const place = (node: ReactNode) => inline ? node : createPortal(node, document.body);
  if (sent) return place(
    <AskBoxTab {...props} recipient={recipient} answer={answer} onOpen={onOpenConversation} onClose={() => onOpenChange(false)}
      onKeyDown={onKeyDown} className={cn(inline && 'static', className)} style={inline ? style : { bottom: bottom + 16, ...style }} />);
  function submit(intent: Intent) {
    if (sending || !value.trim()) return;
    intended.current = intent;
    onSubmit(intent, value, joined ? page : undefined);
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
  // The whole label answers the click: joined it offers to leave the page out, left out it offers to put it back.
  const pageChip = page && (
    <button type="button" aria-pressed={joined} title={page} disabled={!!sending} onClick={() => setJoined(!joined)}
      aria-label={t('kitConversation.page') + ' · ' + page}
      className={cn(KIT_FILL, KIT_FOCUS, "relative flex h-kit-pill-height min-w-0 max-w-full items-center gap-1.5 rounded-kit-chip pl-2.5 pr-2 text-left text-kit-small font-medium kit-coarse:before:absolute kit-coarse:before:-inset-y-2.5 kit-coarse:before:inset-x-0 kit-coarse:before:content-['']",
        phone ? 'flex-1' : 'w-fit', joined ? 'text-kit-foreground-2 [--kit-fill:var(--kit-surface-4)]' : 'text-kit-muted-foreground [--kit-fill:var(--kit-surface-2)]')}>
      <FileText aria-hidden="true" className="size-kit-icon-size-sm shrink-0 text-kit-muted-foreground" />
      <span className="min-w-0 flex-1 truncate">{joined ? page : t('kitConversation.without')}</span>
      {joined ? <X aria-hidden="true" className="size-kit-icon-size-sm shrink-0 text-kit-muted-foreground" />
        : <Plus aria-hidden="true" className="size-kit-icon-size-sm shrink-0 text-kit-muted-foreground" />}
    </button>
  );
  const small = phone ? undefined : 'sm' as const;
  // 36 to the eye, 44 under the finger.
  const target = phone ? "h-kit-phone-action-height kit-coarse:min-h-0 kit-coarse:before:absolute kit-coarse:before:-inset-y-1 kit-coarse:before:inset-x-0 kit-coarse:before:content-['']" : undefined;
  return place(<>
    {phone && !inline && open && <div aria-hidden="true" onClick={dismiss} className="fixed inset-0 z-40 bg-kit-scrim motion-safe:animate-in motion-safe:fade-in" />}
    <div {...props} ref={box} role="dialog" inert={!open} aria-modal={phone && !inline} aria-label={t('kitConversation.askName', { name: recipient.name })}
      className={cn('max-w-full bg-kit-surface-3 text-kit-ui text-kit-foreground shadow-kit-2', inline ? 'relative' : 'fixed z-50',
        phone ? 'rounded-t-kit-sheet' : 'w-kit-askbox-width rounded-kit-card', !inline && (phone ? 'inset-x-0' : 'right-4 max-w-[calc(100%-2rem)]'),
        !inline && (open ? 'animate-in fade-in motion-safe:slide-in-from-bottom-2 duration-kit-base' : 'animate-out fade-out duration-kit-fast fill-mode-forwards'), className)}
      style={inline ? style : { bottom: bottom + (phone ? 0 : 16), ...style }}
      onKeyDown={event => {
        onKeyDown?.(event);
        if (event.defaultPrevented || event.nativeEvent.isComposing || event.key !== 'Escape') return;
        event.stopPropagation();
        if (picking) setPicking(false);
        else dismiss();
      }}>
      <NativeViewCover />
      {picking && !phone && <RecipientPicker id={id} phone={false} takeFocus={asked.current}recipient={recipient} recipients={recipients} onChoose={choose} />}
      <div className={cn('overflow-y-auto', phone ? 'space-y-2 px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))]' : 'space-y-2.5 p-3')}
        style={inline ? undefined : { maxHeight: 'calc(100dvh - ' + (bottom + (phone ? 0 : 32)) + 'px)' }}>
        {phone && <div aria-hidden="true" className="mx-auto mt-2 h-kit-sheet-handle-height w-kit-sheet-handle-width rounded-full bg-kit-foreground/25" />}
        {picking && phone ? <RecipientPicker id={id} phone takeFocus={asked.current} recipient={recipient} recipients={recipients} onChoose={choose} /> : <>
          <div className={cn('flex items-center gap-1', phone && 'h-kit-touch-target')}>
            <span className={cn('text-kit-small text-kit-muted-foreground', !phone && 'ml-1')}>{t('kitConversation.to')}</span>
            {picker === 'heads' ? <RecipientHeads recipient={recipient} recipients={recipients} disabled={!!sending} onChoose={onRecipient} />
              : <button type="button" aria-haspopup="listbox" aria-expanded={picking} disabled={!!sending} onClick={() => { asked.current = true; setPicking(!picking); }}
                className={cn(KIT_FILL, KIT_FOCUS, "relative flex h-kit-button-height-sm min-w-0 items-center gap-1.5 rounded-kit-control pl-1 pr-2 font-semibold [--kit-fill:transparent] kit-coarse:before:absolute kit-coarse:before:-inset-y-2 kit-coarse:before:inset-x-0 kit-coarse:before:content-['']")}>
                {recipient.head && <HeadSlot size={20}>{recipient.head}</HeadSlot>}
                <span className="truncate">{recipient.name}</span>
                {!sending && <ChevronDown aria-hidden="true" className="size-kit-icon-size-sm shrink-0 text-kit-muted-foreground" />}
              </button>}
            <span className="ml-auto flex shrink-0 gap-0.5">
              {!question && !sending && (phone || !error) && <IconButton size={small} aria-label={t('kitConversation.expand')} className={phone ? 'size-kit-touch-target' : undefined} onClick={onOpenConversation} icon={<Maximize2 />} />}
              <IconButton size={small} aria-label={t('kitConversation.close')} className={phone ? '-mr-2 size-kit-touch-target' : undefined} onClick={dismiss} icon={<X />} />
            </span>
          </div>
          {/* What led to a question is in the conversation: said in words there, in place of the arrows above. */}
          {question ? <>
            {question}
            <Button variant="link" className={target} disabled={!!sending} onClick={onOpenConversation}>{t('kitConversation.expand')}</Button>
          </> : <>
          {error && <p id={id + '-error'} role="alert" className="flex items-center gap-2 text-kit-small text-kit-destructive">
            <CircleAlert aria-hidden="true" className="size-kit-icon-size-sm shrink-0" />{error}
          </p>}
          {!phone && !error && pageChip}
          <textarea ref={field} rows={phone ? 2 : 3} value={value} readOnly={!!sending} aria-label={t('kitConversation.message', { name: recipient.name })}
            aria-invalid={!!error} aria-describedby={error ? id + '-error' : undefined}
            placeholder={t('kitConversation.write', { name: recipient.name })} onChange={event => onChange(event.target.value)}
            className={cn(fieldClass(error), 'block h-auto max-h-48 min-h-[72px] kit-coarse:min-h-[72px] resize-none rounded-kit-card py-2.5 text-kit-body [field-sizing:content] kit-coarse:text-base')}
            onKeyDown={event => {
              if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
              event.preventDefault();
              if (!event.repeat) submit(event.ctrlKey ? 'inform' : 'ask');
            }} />
          <div className={cn('flex items-center justify-end gap-2', phone && 'h-kit-touch-target')}>
            {error ? <>
              <Button size={small} variant="ghost" className={target} onClick={dismiss}>{t('kitConversation.cancel')}</Button>
              <Button size={small} variant="primary" className={target} loading={!!sending} disabled={!value.trim()} onClick={() => submit(intended.current)}>{t('kitConversation.retry')}</Button>
            </> : <>
              {phone ? pageChip : !!value.trim() && !sending && <span className="mr-auto flex min-w-0 items-center gap-1 text-kit-micro text-kit-muted-foreground">
                <Kbd className="bg-kit-surface-4">{t('kitConversation.ctrlEnter')}</Kbd><span className="truncate max-sm:hidden">{t('kitConversation.toInform')}</span>
              </span>}
              {(['inform', 'ask'] as const).map(intent => <Button key={intent} size={small} variant={intent === 'ask' ? 'primary' : 'secondary'}
                className={target} loading={sending === intent} disabled={!value.trim() || (!!sending && sending !== intent)} onClick={() => submit(intent)}>
                {intent === 'ask' ? t('kitConversation.ask') : t('kitConversation.inform')}
              </Button>)}
            </>}
          </div>
          </>}
        </>}
      </div>
    </div>
  </>);
}
