'use client';

import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { CircleCheck, Info, TriangleAlert } from 'lucide-react';
import { t } from '@/lib/i18n';
import { Button } from '../actions/button';
import { cn } from '../cn';
import { CloseButton } from './dialog-close';
import { Portal, usePresence } from './dialog-layer';

const LIFETIME_MS = 5000;
const SWIPE_DISTANCE = 72;
const MAX_VISIBLE = 3;

const icons = {
  done: [CircleCheck, 'bg-[color:color-mix(in_srgb,var(--kit-success)_var(--kit-status-tint),transparent)] text-kit-success'],
  'to-check': [Info, 'bg-[color:color-mix(in_srgb,var(--kit-warning)_var(--kit-status-tint),transparent)] text-kit-warning'],
  error: [TriangleAlert, 'bg-[color:color-mix(in_srgb,var(--kit-destructive)_var(--kit-status-tint),transparent)] text-kit-destructive'],
  neutral: [Info, 'bg-kit-surface-4 text-kit-muted-foreground'],
} as const;

export interface ToastItem {
  id: string;
  variant: keyof typeof icons;
  title: string;
  detail?: ReactNode;
  /** In place of the variant's own picto, when the thing done has one: a link copied. */
  icon?: ReactNode;
  action?: { label: string; onClick: () => void };
}

export interface ToastProps extends ComponentProps<'section'> {
  /** Oldest first. Remove a dismissed item from this list. */
  items: ToastItem[];
  onDismiss: (id: string) => void;
  /** Draws the pile in the page, where nothing leaves by itself. For a preview or a guide. */
  inline?: boolean;
}

function Notice({ item, still, onDismiss }: { item: ToastItem; still?: boolean; onDismiss: ToastProps['onDismiss'] }) {
  const [hover, setHover] = useState(false);
  const [focus, setFocus] = useState(false);
  const [open, setOpen] = useState(true);
  const { present, ref } = usePresence(open);
  const remaining = useRef(LIFETIME_MS);
  const start = useRef<number | null>(null);
  const [Icon, tint] = icons[item.variant];
  const stays = item.variant === 'error' || item.variant === 'to-check';
  const oneLine = !item.detail;
  useEffect(() => {
    if (!open || hover || focus || stays || still) return;
    const time = Date.now();
    const timer = setTimeout(() => setOpen(false), remaining.current);
    return () => { clearTimeout(timer); remaining.current -= Date.now() - time; };
  }, [open, hover, focus, stays, still]);
  useEffect(() => { if (!present) onDismiss(item.id); }, [present, onDismiss, item.id]);
  if (!present) return null;
  const action = item.action && <Button variant="link"
    className={cn("kit-coarse:before:absolute kit-coarse:before:-inset-x-2 kit-coarse:before:-inset-y-3 kit-coarse:before:content-['']", oneLine ? 'mr-2' : 'mt-1.5')}
    onClick={() => { item.action?.onClick(); setOpen(false); }}>{item.action.label}</Button>;
  return (
    <div ref={ref} className={cn('pointer-events-auto flex touch-pan-y gap-3 rounded-kit-card bg-kit-surface-3 py-3 pl-3 pr-2 text-kit-foreground shadow-kit-2', oneLine ? 'items-center' : 'items-start',
      open ? 'animate-in fade-in duration-kit-fast motion-safe:slide-in-from-bottom-2 motion-safe:duration-kit-base' : 'animate-out fade-out duration-kit-fast')}
      onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}
      onFocus={() => setFocus(true)} onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setFocus(false); }}
      onPointerDown={e => { if (e.pointerType === 'touch') start.current = e.clientX; }}
      onPointerCancel={() => { start.current = null; }}
      onPointerUp={e => {
        if (start.current !== null && Math.abs(start.current - e.clientX) > SWIPE_DISTANCE) setOpen(false);
        start.current = null;
      }}
      onKeyDown={e => { if (e.key === 'Escape') { e.preventDefault(); setOpen(false); } }}>
      <span aria-hidden="true" className={cn('grid size-8 shrink-0 place-items-center rounded-kit-chip [&_svg]:size-kit-icon-size', tint)}>{item.icon ?? <Icon />}</span>
      <div className={cn('min-w-0 flex-1', !oneLine && 'pt-1.5')}>
        <div role={item.variant === 'error' ? 'alert' : 'status'} className="break-words">
          <div className="text-kit-ui font-semibold">{item.title}</div>
          {item.detail && <div className="mt-0.5 text-kit-small text-kit-muted-foreground">{item.detail}</div>}
        </div>
        {!oneLine && action}
      </div>
      {oneLine && action}
      {/* A line that leaves by itself and already carries its action needs no cross: Escape and a swipe still close it. */}
      {(stays || !oneLine || !action) && <CloseButton onClick={() => setOpen(false)} />}
    </div>
  );
}

export function Toast({ items, onDismiss, inline, className, ...props }: ToastProps) {
  const stack = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (inline) return;
    function focus(event: KeyboardEvent) {
      const first = stack.current?.querySelector('button');
      if (event.key !== 'F6' || !first) return;
      event.preventDefault();
      first.focus();
    }
    document.addEventListener('keydown', focus);
    return () => document.removeEventListener('keydown', focus);
  }, [inline]);
  const pile = (
    <section aria-label={t('kitOverlays.notifications')} {...props} className={cn(inline ? 'w-kit-toast-width max-w-full'
      : 'pointer-events-none fixed inset-x-4 bottom-[calc(1rem+var(--kit-phone-header-height)+env(safe-area-inset-bottom))] z-[70] sm:bottom-4 sm:left-auto sm:w-kit-toast-width', className)}>
      <div ref={stack} className="flex flex-col gap-2">{items.slice(-MAX_VISIBLE).map(item => <Notice key={item.id} item={item} still={inline} onDismiss={onDismiss} />)}</div>
    </section>
  );
  return inline ? pile : <Portal passive>{pile}</Portal>;
}
