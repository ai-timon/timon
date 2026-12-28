'use client';

import { useEffect, useId, useImperativeHandle, useRef, useState, type ComponentProps, type ReactNode, type Ref } from 'react';
import { ArrowUp, ChevronDown, CircleAlert, File, Folder, GitBranch, Mic, Paperclip, Square } from 'lucide-react';
import { t } from '@/lib/i18n';
import { Button } from '../actions/button';
import { IconButton } from '../actions/icon-button';
import { cn } from '../cn';
import { ComposerChip } from './composer-chip';
import { ThinkingLine } from './message-bubble-thinking';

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
  /** How long the TIM has been at it, already formatted ("2 min"). */
  workingFor?: ReactNode;
  disabledReason?: string;
  error?: string;
  onAttach?: () => void;
  onDictate?: () => void;
  dictating?: boolean;
  model?: string;
  onModel?: () => void;
  project?: string;
  branch?: string;
  onContext?: () => void;
  /** Files joined to the message, shown next to the project and the branch. */
  attachments?: readonly { id: string; name: string }[];
  onRemoveAttachment?: (id: string) => void;
  phoneContext?: ReactNode;
  ring?: ReactNode;
  mascot?: ReactNode;
  onRemoveMascot?: () => void;
  queue?: ReactNode;
}

export function Composer({ name, value, onChange, onSend, onStop, onQueue, working, workingFor, disabledReason, error, onAttach,
  onDictate, dictating, model, onModel, project, branch, onContext, attachments, onRemoveAttachment, phoneContext, ring, mascot,
  onRemoveMascot, queue, fieldRef, className, style, ...props }: ComposerProps) {
  const bottom = useKeyboardInset();
  const field = useRef<HTMLTextAreaElement>(null);
  useImperativeHandle(fieldRef, () => field.current!, []);
  const id = useId();
  function send() {
    if (disabledReason || !value.trim()) return;
    if (working) onQueue(value);
    else onSend(value);
    field.current?.focus();
  }
  const failed = !!error && !disabledReason;
  // While the TIM works on an empty field, what it is doing takes the place of the tools.
  const busyLine = working && !value && !dictating;
  return (
    <div {...props} style={{ bottom, ...style }} className={cn('sticky z-10 flex min-w-0 flex-col gap-2 pb-[env(safe-area-inset-bottom)]', className)}>
      {queue}
      <fieldset disabled={!!disabledReason} className={cn(
        'relative flex min-h-kit-composer-min-height min-w-0 flex-col gap-2 rounded-kit-card bg-kit-surface-3 p-3 text-kit-foreground shadow-kit-2 disabled:opacity-kit-disabled',
        !!phoneContext && 'max-[480px]:min-h-0 max-[480px]:gap-1.5 max-[480px]:p-2 max-[480px]:pl-3',
        !!queue && !!mascot && 'mt-6')}>
        {mascot && <div className="absolute right-[56px] top-[calc(var(--kit-mascot-perch)*-.62)] flex size-kit-mascot-perch items-end justify-center [&>*]:max-h-full [&>*]:max-w-full"
          onContextMenu={event => { if (onRemoveMascot) { event.preventDefault(); onRemoveMascot(); } }}>
          {mascot}
          {onRemoveMascot && <Button variant="ghost" size="sm" className="pointer-events-none absolute inset-0 w-full opacity-0 focus-visible:opacity-100"
            aria-label={t('kitConversation.removeMascot')} onClick={onRemoveMascot}>×</Button>}
        </div>}
        {phoneContext && <div className="min-[480px]:hidden">{phoneContext}</div>}
        {(project || branch || !!attachments?.length) && <div className={cn('flex flex-wrap gap-1.5 kit-coarse:gap-3', !!phoneContext && !attachments?.length && 'max-[480px]:hidden')}>
          {project && <span className={cn('contents', !!phoneContext && 'max-[480px]:hidden')}><ComposerChip icon={<Folder />} label={project} onClick={onContext} /></span>}
          {branch && <span className={cn('contents', !!phoneContext && 'max-[480px]:hidden')}><ComposerChip icon={<GitBranch />} label={branch} onClick={onContext} /></span>}
          {attachments?.map(file => <ComposerChip key={file.id} icon={<File />} label={file.name}
            onRemove={onRemoveAttachment && (() => onRemoveAttachment(file.id))} removeLabel={t('kitConversation.removeTurn', { text: file.name })} />)}
        </div>}
        {failed && <p id={id} role="alert" className="flex items-center gap-2 text-kit-small font-medium text-kit-destructive">
          <CircleAlert aria-hidden="true" className="size-kit-icon-size-sm shrink-0" />{error}
        </p>}
        {/* No ring while writing: the accent caret is the mark, on the only field of the composer. */}
        <textarea ref={field} rows={2} aria-label={t('kitConversation.message', { name })}
          placeholder={t(working ? 'kitConversation.queueHint' : 'kitConversation.write', { name })}
          aria-describedby={disabledReason || error ? id : undefined} aria-invalid={!!error}
          className="block max-h-48 min-h-[46px] w-full flex-1 resize-none bg-transparent px-1 pt-1 text-kit-body caret-kit-primary [field-sizing:content] placeholder:text-kit-faint-foreground focus-visible:outline-none kit-coarse:text-base"
          value={value} onChange={event => onChange(event.target.value)} onKeyDown={event => {
            if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
            event.preventDefault();
            if (!event.repeat) send();
          }} />
        <div className="flex min-h-8 items-center gap-1">
          {busyLine ? <ThinkingLine className="pl-1" elapsed={workingFor}>{t('kitConversation.workingAs', { name })}</ThinkingLine> : <>
            {onAttach && <IconButton size="sm" aria-label={t('kitConversation.attach')} onClick={onAttach} icon={<Paperclip />} />}
            {onDictate && <IconButton size="sm" aria-label={t('kitConversation.dictate')} aria-pressed={!!dictating}
              className="aria-pressed:text-kit-primary-text" onClick={onDictate} icon={<Mic />} />}
            {model && <Button size="sm" variant="ghost" className="shrink px-2" onClick={onModel} title={model}>
              <span className="flex items-center gap-1.5"><span className="truncate">{model}</span><ChevronDown aria-hidden="true" className="size-kit-icon-size-sm shrink-0" /></span>
            </Button>}
          </>}
          <div className="ml-auto flex shrink-0 items-center gap-1">
            {failed && <Button size="sm" variant="ghost" onClick={send}>{t('kitConversation.retry')}</Button>}
            {ring}
            <IconButton variant={working ? 'secondary' : 'primary'} aria-label={working ? t('kitConversation.stop') : t('kitConversation.send')}
              disabled={!working && !value.trim()} className="size-8 rounded-full" onClick={working ? onStop : send} icon={working ? <Square strokeWidth={4} style={{ width: 10, height: 10 }} /> : <ArrowUp />} />
          </div>
        </div>
      </fieldset>
      {disabledReason && <p id={id} className="text-kit-small text-kit-muted-foreground">{disabledReason}</p>}
    </div>
  );
}
