'use client';

import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { t } from '@/lib/i18n';
import { Button } from '../actions/button';
import { cn } from '../cn';
import { KIT_FILL, KIT_FOCUS_INSET } from '../states';

const SWIPE_DISTANCE = 24;
const HINT_DURATION = 600;

export interface ComposerContextProps extends Omit<ComponentProps<'div'>, 'onCopy'> {
  project: string;
  branch: string;
  model: string;
  folder: string;
  renderSheet: (content: ReactNode, close: () => void) => ReactNode;
  onCopy: (branch: string) => void;
  onChangeContext: () => void;
  /** The host remembers the first display across conversations. */
  showHint?: boolean;
  onHintShown?: () => void;
}

export function ComposerContext({ project, branch, folder, model, renderSheet, onCopy, onChangeContext,
  showHint, onHintShown, className, ...props }: ComposerContextProps) {
  const [index, setIndex] = useState(0);
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const line = useRef<HTMLSpanElement>(null);
  const start = useRef<number | undefined>(undefined);
  const swiped = useRef(false);
  const items = [[t('kitConversation.project'), project], [t('kitConversation.branch'), branch], [t('kitConversation.model'), model]];
  const move = (delta: number) => setIndex(current => Math.min(items.length - 1, Math.max(0, current + delta)));
  const close = () => { setOpen(false); button.current?.focus(); };
  const hinted = useRef(false);
  useEffect(() => {
    if (!showHint || hinted.current || !line.current?.getClientRects().length) return;
    hinted.current = true;
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      line.current.animate([{ translate: '0' }, { translate: '-33%' }, { translate: '0' }], { duration: HINT_DURATION });
    }
    onHintShown?.();
  }, [showHint, onHintShown]);
  const chars = Array.from(branch);
  return (
    <div {...props} className={cn('flex min-w-0 items-center gap-2 text-kit-small text-kit-muted-foreground', className)}>
      <button ref={button} type="button" aria-label={items[index]!.join(' ')} aria-haspopup="dialog" aria-expanded={open}
        className={cn(KIT_FOCUS_INSET, 'h-kit-touch-target min-w-0 flex-1 touch-pan-y overflow-hidden rounded-kit-chip text-left')}
        onKeyDown={event => {
          if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
            event.preventDefault();
            move(event.key === 'ArrowRight' ? 1 : -1);
          }
        }}
        onPointerDown={event => {
          swiped.current = false;
          start.current = event.clientX;
          event.currentTarget.setPointerCapture?.(event.pointerId);
        }}
        onPointerCancel={() => { start.current = undefined; }}
        onPointerUp={event => {
          if (start.current === undefined) return;
          const dx = event.clientX - start.current;
          start.current = undefined;
          swiped.current = Math.abs(dx) >= SWIPE_DISTANCE;
          if (swiped.current) move(dx < 0 ? 1 : -1);
        }}
        onClick={event => { if (!swiped.current || !event.detail) setOpen(true); }}>
        <span ref={line} aria-hidden="true" style={{ transform: 'translateX(-' + index * 100 + '%)' }}
          className="flex w-[calc(100%-24px)] motion-safe:transition-transform motion-safe:duration-kit-slow motion-safe:ease-kit-out">
          {items.map(([label, value], i) => <span key={label} className={cn('w-full shrink-0 pr-1', i === index && 'motion-reduce:animate-in motion-reduce:fade-in motion-reduce:duration-kit-fast')}>
            <span className={cn(KIT_FILL, 'block h-kit-button-height-sm truncate rounded-kit-chip px-3 [--kit-fill:var(--kit-surface-4)] leading-[var(--kit-button-height-sm)]')}>
              {i === 1 && chars.length > 21 ? chars.slice(0, 10).join('') + '…' + chars.slice(-11).join('') : value}
            </span>
          </span>)}
        </span>
      </button>
      <span aria-hidden="true" className="flex gap-1">
        {items.map(([label], i) => <span key={label} className={cn('size-1.5 rounded-full', i === index ? 'bg-current' : 'bg-kit-control-off')} />)}
      </span>
      {open && renderSheet(<div className="space-y-3">
        <dl className="space-y-2 text-kit-body">
          {[items[0]!, items[1]!, [t('kitConversation.folder'), folder], items[2]!].map(([label, value]) => (
            <div key={label}><dt className="text-kit-muted-foreground">{label}</dt>
              <dd className="text-kit-foreground [overflow-wrap:anywhere]">{value}</dd></div>
          ))}
        </dl>
        <Button className="w-full" onClick={() => onCopy(branch)}>{t('kitConversation.copyBranch')}</Button>
        <Button className="w-full" onClick={() => { close(); onChangeContext(); }}>{t('kitConversation.change')}</Button>
      </div>, close)}
    </div>
  );
}
