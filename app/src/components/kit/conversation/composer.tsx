'use client';

import { useEffect, useId, useImperativeHandle, useRef, useState, type ComponentProps, type ReactNode, type Ref } from 'react';
import { ArrowUp, ChevronDown, CircleAlert, File, Mic, MicOff, Paperclip, Square } from 'lucide-react';
import { t } from '@/lib/i18n';
import { Button } from '../actions/button';
import { IconButton } from '../actions/icon-button';
import { cn } from '../cn';
import { KIT_FILL, KIT_FOCUS } from '../states';
import { ComposerAction } from './composer-action';
import { ComposerChip } from './composer-chip';
import { ComposerStack } from './composer-stack';
import { ComposerTab } from './composer-tab';

/** Long enough for the tap that took the focus away to reach its button before the button goes. */
const SETTLE_MS = 180;

/** Layout viewport space covered by the software keyboard. */
export function useKeyboardInset() {
  const [bottom, setBottom] = useState(0);
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const measure = () => setBottom(Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop));
    measure();
    viewport.addEventListener('resize', measure);
    viewport.addEventListener('scroll', measure);
    return () => {
      viewport.removeEventListener('resize', measure);
      viewport.removeEventListener('scroll', measure);
    };
  }, []);
  return bottom;
}

export interface ComposerProps extends Omit<ComponentProps<'div'>, 'onChange'> {
  name: string;
  value: string;
  /** Lets the host return focus when editing a queued turn. */
  fieldRef?: Ref<HTMLTextAreaElement>;
  onChange: (value: string) => void;
  onSend: (text: string) => void;
  onStop: () => void;
  onQueue: (text: string) => void;
  working?: boolean;
  disabledReason?: string;
  error?: string;
  onAttach?: () => void;
  onDictate?: () => void;
  dictating?: boolean;
  model?: string;
  onModel?: () => void;
  /** Named on the tab behind the top of the composer. */
  project?: string;
  branch?: string;
  onContext?: () => void;
  /** Files joined to the message, shown above it. */
  attachments?: readonly { id: string; name: string }[];
  onRemoveAttachment?: (id: string) => void;
  /** `phone`: send and stop stand beside the field, which folds to one line while nothing is written. */
  variant?: 'desktop' | 'phone';
  /** On a phone, the hand that holds it: the side of `corner`. */
  hand?: 'left' | 'right';
  /** On a phone, a button of the host kept under the thumb, in the composer's corner. */
  corner?: ReactNode;
  /** On a phone, in place of the tab: a `ComposerContext`. */
  phoneContext?: ReactNode;
  ring?: ReactNode;
  mascot?: ReactNode;
  onRemoveMascot?: () => void;
  /** Cards waiting for an answer: piled above the composer, stuck with it. One element or an array. */
  waiting?: ReactNode;
  /** The turns leaving after this one, a `QueuedTurnsPanel`. */
  queue?: ReactNode;
}

export function Composer({ name, value, onChange, onSend, onStop, onQueue, working, disabledReason, error, onAttach,
  onDictate, dictating, model, onModel, project, branch, onContext, attachments, onRemoveAttachment, variant = 'desktop', hand = 'right',
  corner, phoneContext, ring, mascot, onRemoveMascot, waiting, queue, fieldRef, className, style, onBlur, ...props }: ComposerProps) {
  const bottom = useKeyboardInset();
  const root = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  useImperativeHandle(fieldRef, () => field.current!, []);
  const id = useId();
  const phone = variant === 'phone';
  const [engaged, setEngaged] = useState(false);
  const leaving = useRef<number>(undefined);
  useEffect(() => () => window.clearTimeout(leaving.current), []);

  const hasDraft = !!value.trim() || !!attachments?.length;
  const failed = !!error && !disabledReason;
  // A phone's composer is one line until the person writes; the elements stay, so the field keeps its focus and keyboard.
  const resting = phone && !engaged && !hasDraft && !dictating && !error && !disabledReason;
  const reserved = phone && !!corner;

  function send() {
    if (disabledReason || !hasDraft) return;
    if (working) onQueue(value);
    else onSend(value);
    field.current?.focus();
  }

  const sendButton = <ComposerAction tone="send" aria-label={t('kitConversation.send')} disabled={!hasDraft} onClick={send}><ArrowUp strokeWidth={2.5} /></ComposerAction>;
  const stopButton = <ComposerAction tone="stop" aria-label={t('kitConversation.stop')} onClick={onStop}><Square className="fill-current" style={{ width: 12, height: 12 }} /></ComposerAction>;
  // One button, one place: stop the dictation, send what is written, stop the turn, or start one. A phone has
  // send and stop beside the field instead.
  const action = dictating
    ? <ComposerAction tone="recording" aria-label={t('kitConversation.stopDictation')} onClick={onDictate}><MicOff /></ComposerAction>
    : !phone && hasDraft ? sendButton
      : !phone && working ? stopButton
        : onDictate ? <ComposerAction tone="idle" aria-label={t('kitConversation.dictate')} onClick={onDictate}><Mic /></ComposerAction>
          : phone ? null : sendButton;

  return (
    <div {...props} ref={root} style={{ bottom, ...style }}
      onBlur={event => {
        onBlur?.(event);
        if (event.relatedTarget instanceof Node && root.current?.contains(event.relatedTarget)) return;
        window.clearTimeout(leaving.current);
        leaving.current = window.setTimeout(() => {
          if (!root.current?.contains(root.current.ownerDocument.activeElement)) setEngaged(false);
        }, SETTLE_MS);
      }}
      className={cn('sticky z-10 flex min-w-0 flex-col', phone ? 'px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]' : 'pb-[env(safe-area-inset-bottom)]', className)}>
      <ComposerStack waiting={waiting} queue={queue} perched={!!mascot} />
      <div className="relative">
        {mascot && <div className="absolute right-[56px] top-[calc(var(--kit-mascot-perch)*-.62)] z-20 flex size-kit-mascot-perch items-end justify-center [&>*]:max-h-full [&>*]:max-w-full"
          onContextMenu={event => { if (onRemoveMascot) { event.preventDefault(); onRemoveMascot(); } }}>
          {mascot}
          {onRemoveMascot && <Button variant="ghost" size="sm" className="pointer-events-none absolute inset-0 w-full opacity-0 focus-visible:opacity-100"
            aria-label={t('kitConversation.removeMascot')} onClick={onRemoveMascot}>×</Button>}
        </div>}
        {(project || branch) && !(phone && phoneContext) && <ComposerTab project={project} branch={branch} onContext={onContext} perched={!!mascot} />}
        <fieldset disabled={!!disabledReason} className={cn(
          'relative flex min-w-0 rounded-kit-card text-kit-foreground disabled:opacity-kit-disabled',
          phone ? 'bg-[color:var(--kit-composer-phone-fill)] p-1.5 pl-2' : 'bg-kit-surface-1 p-1.5 pl-2 sm:p-2 sm:pl-3',
          resting ? 'items-center' : 'flex-col',
          resting && reserved && (hand === 'left' ? 'pl-[calc(var(--kit-touch-target)+0.625rem)]' : 'pr-[calc(var(--kit-touch-target)+0.625rem)]'),
        )}>
          {/* Out of the flow, at the same place at rest and while writing: what is beside it leaves its room. */}
          {reserved && <div data-composer-corner={hand} className={cn('absolute bottom-1.5 z-10 flex size-11 items-center justify-center', hand === 'left' ? 'left-1.5' : 'right-1.5')}>
            {corner}
          </div>}
          {phone && phoneContext && <div>{phoneContext}</div>}
          {!!attachments?.length && <div className="flex flex-wrap gap-1.5 px-1 pb-1 kit-coarse:gap-3">
            {attachments.map(file => <ComposerChip key={file.id} icon={<File />} label={file.name}
              onRemove={onRemoveAttachment && (() => onRemoveAttachment(file.id))} removeLabel={t('kitConversation.removeTurn', { text: file.name })} />)}
          </div>}
          {failed && <p id={id} role="alert" className="flex items-center gap-2 px-1 text-kit-small font-medium text-kit-destructive">
            <CircleAlert aria-hidden="true" className="size-kit-icon-size-sm shrink-0" />{error}
          </p>}
          <div className={cn('flex min-w-0 items-end', phone ? 'gap-1' : 'gap-2', resting && 'flex-1')}>
            {/* No ring while writing: the accent caret is the mark, on the only field of the composer. */}
            <textarea ref={field} rows={1} aria-label={t('kitConversation.message', { name })}
              placeholder={t(working && !resting ? 'kitConversation.queueHint' : 'kitConversation.write', { name })}
              aria-describedby={disabledReason || error ? id : undefined} aria-invalid={!!error}
              className={cn('block max-h-48 min-h-6 w-full flex-1 resize-none bg-transparent px-1 py-2 text-kit-body caret-kit-primary [field-sizing:content] placeholder:text-kit-faint-foreground focus-visible:outline-none kit-coarse:text-base',
                resting && 'overflow-hidden whitespace-nowrap')}
              value={value} onChange={event => onChange(event.target.value)}
              onFocus={() => { window.clearTimeout(leaving.current); setEngaged(true); }}
              onKeyDown={event => {
                if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
                // A touch keyboard has no Shift Enter: Enter starts a line there, the button sends.
                if (window.matchMedia?.('(pointer: coarse)').matches) return;
                event.preventDefault();
                if (!event.repeat) send();
              }} />
            {/* Beside the first line of the field, clear of the corner; there while it is empty too, or the first letter would narrow it. */}
            {phone && !dictating && (hasDraft || working || !resting) && (
              <div data-composer-send="" className={cn('shrink-0', resting ? 'self-center' : 'mr-1.5 mt-1 self-start')}>
                {working && !hasDraft ? stopButton : sendButton}
              </div>
            )}
          </div>
          <div className={cn('flex items-center', resting ? 'shrink-0' : 'justify-between gap-2',
            reserved ? 'min-h-11' : !resting && 'pt-1',
            !resting && reserved && (hand === 'left' ? 'pl-[calc(var(--kit-touch-target)+0.125rem)]' : 'pr-12'))}>
            <span className="flex min-w-0 items-center">
              {model && !resting && <button type="button" onClick={onModel} title={model}
                className={cn(KIT_FILL, KIT_FOCUS, "relative flex h-kit-button-height-sm min-w-0 items-center gap-1.5 rounded-kit-chip px-2.5 text-kit-small text-kit-foreground [--kit-fill:color-mix(in_srgb,var(--kit-foreground)_6%,transparent)] kit-coarse:before:absolute kit-coarse:before:-inset-y-2 kit-coarse:before:inset-x-0 kit-coarse:before:content-['']")}>
                <span className="truncate">{model}</span><ChevronDown aria-hidden="true" className="size-kit-icon-size-sm shrink-0" />
              </button>}
            </span>
            <div className="ml-auto flex shrink-0 items-center gap-1">
              {dictating && <span role="status" className="mr-1 flex h-8 items-center gap-2 rounded-full bg-kit-destructive/10 px-2.5 text-kit-small font-medium text-kit-destructive">
                <span aria-hidden="true" className="size-kit-dot-size rounded-full bg-current motion-safe:animate-pulse" />
                <span className="max-sm:sr-only">{t('kitConversation.listening')}</span>
              </span>}
              {failed && <Button size="sm" variant="ghost" onClick={send}>{t('kitConversation.retry')}</Button>}
              {!resting && ring}
              {/* A separate stop only while the turn runs and a message waits: the round button then queues it. */}
              {working && hasDraft && !dictating && <IconButton size="sm" aria-label={t('kitConversation.stop')} onClick={onStop}
                icon={<Square className="fill-current" />} />}
              {onAttach && !resting && !(phone && dictating) && <IconButton size="sm" aria-label={t('kitConversation.attach')} onClick={onAttach} icon={<Paperclip />} />}
              {action}
            </div>
          </div>
        </fieldset>
      </div>
      {disabledReason && <p id={id} className="mt-2 text-kit-small text-kit-muted-foreground">{disabledReason}</p>}
    </div>
  );
}
