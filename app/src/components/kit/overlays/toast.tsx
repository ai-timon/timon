'use client';

import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { Check, CircleAlert, Info, TriangleAlert, X } from 'lucide-react';
import { t } from '@/lib/i18n';
import { Button } from '../actions/button';
import { cn } from '../cn';
import { Portal, usePresence } from './dialog-layer';
import { CLOSE } from './sheet';

const LIFETIME_MS = 5000;
const SWIPE_DISTANCE = 72;
const MAX_VISIBLE = 3;

const icons = {
  done: [Check, 'bg-[color:color-mix(in_srgb,var(--kit-success)_var(--kit-status-tint),transparent)] text-kit-success'],
  'to-check': [TriangleAlert, 'bg-[color:color-mix(in_srgb,var(--kit-warning)_var(--kit-status-tint),transparent)] text-kit-warning'],
  error: [CircleAlert, 'bg-[color:color-mix(in_srgb,var(--kit-destructive)_var(--kit-status-tint),transparent)] text-kit-destructive'],
  neutral: [Info, 'bg-kit-surface-4 text-kit-muted-foreground'],
} as const;

export interface ToastItem {
  id: string;
  variant: keyof typeof icons;
  title: string;
  detail?: ReactNode;
  action?: { label: string; onClick: () => void };
}

export interface ToastProps extends ComponentProps<'section'> {
  /** Oldest first. Remove a dismissed item from this list. */
  items: ToastItem[];
  onDismiss: (id: string) => void;
}

function Notice({ item, onDismiss }: { item: ToastItem; onDismiss: ToastProps['onDismiss'] }) {
  const [hover, setHover] = useState(false);
  const [focus, setFocus] = useState(false);
  const [open, setOpen] = useState(true);
  const { present, ref } = usePresence(open);
  const remaining = useRef(LIFETIME_MS);
  const start = useRef<number | null>(null);
  const [Icon, tint] = icons[item.variant];
  useEffect(() => {
    if (!open || hover || focus || item.variant === 'error' || item.variant === 'to-check') return;
    const time = Date.now();
    const timer = setTimeout(() => setOpen(false), remaining.current);
    return () => { clearTimeout(timer); remaining.current -= Date.now() - time; };
  }, [open, hover, focus, item.variant]);
  useEffect(() => { if (!present) onDismiss(item.id); }, [present, onDismiss, item.id]);
  if (!present) return null;
  return (
    <div ref={ref} className={cn('pointer-events-auto flex touch-pan-y items-center gap-2 rounded-kit-card bg-kit-surface-3 px-3 py-2 text-kit-foreground shadow-kit-2',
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
      <span aria-hidden="true" className={cn('grid size-8 shrink-0 place-items-center rounded-kit-chip', tint)}><Icon className="size-kit-icon-size" /></span>
      <div role={item.variant === 'error' ? 'alert' : 'status'} className="min-w-0 flex-1 break-words">
        <div className="text-kit-ui font-semibold">{item.title}</div>
        {item.detail && <div className="text-kit-small text-kit-muted-foreground">{item.detail}</div>}
      </div>
      {item.action && <Button variant="link" className="min-h-kit-touch-target" onClick={() => { item.action?.onClick(); setOpen(false); }}>{item.action.label}</Button>}
      <button type="button" className={cn(CLOSE, 'sm:size-8 kit-coarse:size-kit-touch-target')} aria-label={t('kitOverlays.close')} onClick={() => setOpen(false)}><X className="size-kit-icon-size" /></button>
    </div>
  );
}

export function Toast({ items, onDismiss, className, ...props }: ToastProps) {
  const stack = useRef<HTMLDivElement>(null);
  useEffect(() => {
    function focus(event: KeyboardEvent) {
      const first = stack.current?.querySelector('button');
      if (event.key !== 'F6' || !first) return;
      event.preventDefault();
      first.focus();
    }
    document.addEventListener('keydown', focus);
    return () => document.removeEventListener('keydown', focus);
  }, []);
  return (
    <Portal passive>
      <section aria-label={t('kitOverlays.notifications')} {...props} className={cn('pointer-events-none fixed inset-x-4 bottom-[calc(1rem+var(--kit-phone-header-height)+env(safe-area-inset-bottom))] z-[70] sm:bottom-4 sm:left-auto sm:w-kit-toast-width', className)}>
        <div ref={stack} className="flex flex-col gap-2">{items.slice(-MAX_VISIBLE).map(item => <Notice key={item.id} item={item} onDismiss={onDismiss} />)}</div>
      </section>
    </Portal>
  );
}
