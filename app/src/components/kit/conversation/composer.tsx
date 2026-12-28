'use client';

import { useEffect, useId, useImperativeHandle, useRef, useState, type ComponentProps, type ReactNode, type Ref } from 'react';
import { ArrowUp, ChevronDown, Mic, Paperclip, Square } from 'lucide-react';
import { t } from '@/lib/i18n';
import { Button } from '../actions/button';
import { IconButton } from '../actions/icon-button';
import { cn } from '../cn';
import { KIT_FOCUS } from '../states';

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
  onAttach: () => void;
  onDictate: () => void;
  dictating?: boolean;
  model: string;
  onModel: () => void;
  project?: string;
  branch?: string;
  onContext?: () => void;
  phoneContext?: ReactNode;
  ring?: ReactNode;
  mascot?: ReactNode;
  onRemoveMascot?: () => void;
  queue?: ReactNode;
}

export function Composer({ name, value, onChange, onSend, onStop, onQueue, working, disabledReason, error, onAttach,
  onDictate, dictating, model, onModel, project, branch, onContext, phoneContext, ring, mascot, onRemoveMascot,
  queue, fieldRef, className, style, ...props }: ComposerProps) {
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
  const action = working ? t('kitConversation.stop') : t('kitConversation.send');
  return (
    <div {...props} style={{ bottom, ...style }} className={cn('sticky z-10 min-w-0 space-y-2 bg-kit-surface-0 pb-[env(safe-area-inset-bottom)]', className)}>
      {queue}
      <fieldset disabled={!!disabledReason} className="relative min-h-kit-composer-min-height min-w-0 space-y-2 rounded-kit-card bg-kit-surface-3 p-3 text-kit-foreground shadow-kit-2 disabled:opacity-kit-disabled">
        {mascot && <div className="absolute bottom-full right-4 size-kit-mascot-perch"
          onContextMenu={event => { if (onRemoveMascot) { event.preventDefault(); onRemoveMascot(); } }}>
          {mascot}
          {onRemoveMascot && <Button variant="ghost" size="sm" className="pointer-events-none absolute inset-0 w-full opacity-0 focus-visible:opacity-100"
            aria-label={t('kitConversation.removeMascot')} onClick={onRemoveMascot}>×</Button>}
        </div>}
        {phoneContext && <div className="min-[480px]:hidden">{phoneContext}</div>}
        {(project || branch) && <div className={cn('flex gap-2 kit-coarse:gap-4', !!phoneContext && 'max-[480px]:hidden')}>
          {[project, branch].map((item, i) => item && (onContext
            ? <Button key={i} size="sm" variant="ghost" className="max-w-[48%] rounded-kit-chip text-kit-small [--kit-fill:var(--kit-surface-4)]"
                onClick={onContext} title={item}>{item}</Button>
            : <span key={i} className="truncate rounded-kit-chip bg-kit-surface-4 px-3 py-1 text-kit-small">{item}</span>))}
        </div>}
        <textarea ref={field} rows={2} aria-label={t('kitConversation.message', { name })} placeholder={t('kitConversation.write', { name })}
          aria-describedby={disabledReason || error ? id : undefined} aria-invalid={!!error}
          className={cn(KIT_FOCUS, 'block w-full resize-none rounded-kit-item bg-transparent text-kit-body placeholder:text-kit-faint-foreground kit-coarse:text-base')}
          value={value} onChange={event => onChange(event.target.value)} onKeyDown={event => {
            if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
            event.preventDefault();
            if (!event.repeat) send();
          }} />
        {error && !disabledReason && <div id={id} role="alert" className="text-kit-small text-kit-destructive">
          {error} <Button size="sm" variant="link" onClick={send}>{t('kitConversation.retry')}</Button>
        </div>}
        <div className="flex items-center gap-1">
          <IconButton aria-label={t('kitConversation.attach')} className="size-8" onClick={onAttach} icon={<Paperclip />} />
          <IconButton aria-label={t('kitConversation.dictate')} aria-pressed={!!dictating}
            className="size-8 aria-pressed:text-kit-primary-text" onClick={onDictate} icon={<Mic />} />
          <Button variant="ghost" className="shrink px-2" onClick={onModel} title={model}>
            <span className="flex items-center gap-1"><span className="truncate">{model}</span><ChevronDown aria-hidden="true" className="size-kit-icon-size-sm shrink-0" /></span>
          </Button>
          <div className="ml-auto flex shrink-0 items-center gap-2">
            {ring}
            <IconButton variant="primary" aria-label={action} disabled={!working && !value.trim()} className="size-8 rounded-full"
              onClick={working ? onStop : send} icon={working ? <Square className="fill-current" /> : <ArrowUp />} />
          </div>
        </div>
      </fieldset>
      {disabledReason && <p id={id} className="text-kit-small text-kit-muted-foreground">{disabledReason}</p>}
    </div>
  );
}
