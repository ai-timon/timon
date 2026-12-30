'use client';

import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { Copy, Folder, GitBranch, Sparkles } from 'lucide-react';
import { t } from '@/lib/i18n';
import { Button } from '../actions/button';
import { cn } from '../cn';
import { KIT_FILL, KIT_FOCUS } from '../states';

const SWIPE_DISTANCE = 24;
const HINT_DURATION = 600;
const ICONS = [Folder, GitBranch, Sparkles];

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
    <div {...props} className={cn('min-w-0 space-y-1.5 text-kit-small text-kit-foreground-2', className)}>
      <button ref={button} type="button" aria-label={items[index]!.join(' ')} aria-haspopup="dialog" aria-expanded={open}
        className={cn(KIT_FOCUS, "relative block h-kit-button-height-sm w-full touch-pan-y rounded-kit-chip text-left before:absolute before:-inset-y-2 before:inset-x-0 before:content-['']")}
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
        <span aria-hidden="true" className="block overflow-hidden rounded-kit-chip">
          {/* One chip at a time; 6 apart, the next one shows 24 of itself: that is what says there is more. */}
          <span ref={line} style={{ transform: 'translateX(calc(' + index * -100 + '% - ' + index * 6 + 'px))' }}
            className="flex w-[calc(100%-30px)] gap-1.5 motion-safe:transition-transform motion-safe:duration-kit-slow motion-safe:ease-kit-out">
            {items.map(([label, value], i) => {
              const Icon = ICONS[i]!;
              return (
                <span key={label} className={cn(KIT_FILL, 'flex h-kit-button-height-sm w-full shrink-0 items-center gap-1.5 rounded-kit-chip px-2.5 font-medium [--kit-fill:var(--kit-surface-4)]',
                  i === index && 'motion-reduce:animate-in motion-reduce:fade-in motion-reduce:duration-kit-fast')}>
                  <Icon className="size-kit-icon-size-sm shrink-0 text-kit-muted-foreground" />
                  <span className="truncate">{i === 1 && chars.length > 21 ? chars.slice(0, 10).join('') + '…' + chars.slice(-11).join('') : value}</span>
                </span>
              );
            })}
          </span>
        </span>
      </button>
      <span aria-hidden="true" className="flex justify-center gap-1">
        {items.map(([label], i) => <span key={label} className={cn('size-1.5 rounded-full', i === index ? 'bg-kit-foreground-2' : 'bg-kit-foreground/25')} />)}
      </span>
      {open && renderSheet(<div className="space-y-4">
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-2.5 text-kit-ui text-kit-foreground">
          {[items[0]!, items[1]!, [t('kitConversation.folder'), folder], items[2]!].map(([label, value]) => (
            <div key={label} className="contents"><dt className="text-kit-small text-kit-muted-foreground">{label}</dt>
              <dd className="[overflow-wrap:anywhere]">{value}</dd></div>
          ))}
        </dl>
        <div className="space-y-2">
          <Button size="lg" className="w-full" icon={<Copy />} onClick={() => onCopy(branch)}>{t('kitConversation.copyBranch')}</Button>
          <Button size="lg" variant="ghost" className="w-full" onClick={() => { close(); onChangeContext(); }}>{t('kitConversation.change')}</Button>
        </div>
      </div>, close)}
    </div>
  );
}
