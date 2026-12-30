'use client';

import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ComponentProps, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { NativeViewCover } from '@/lib/native-view-cover';
import { PHONE_MAX_WIDTH } from '@/lib/popover-placement';
import { trackViewportHeight } from '@/lib/viewport-height';
import { cn } from '../cn';
import { KIT_FOCUS_INSET } from '../states';

export const FORM_FIELD = 'input:not(:disabled):not([type=hidden]), textarea:not(:disabled), select:not(:disabled)';
export const CONTROLS = FORM_FIELD + ', button:not(:disabled), a[href], [tabindex="0"]';

function subscribe(resize: () => void) {
  window.addEventListener('resize', resize);
  return () => window.removeEventListener('resize', resize);
}

export function useNarrowerThan(width: number) {
  return useSyncExternalStore(subscribe, () => window.innerWidth < width, () => false);
}

export function usePhone() {
  return useNarrowerThan(PHONE_MAX_WIDTH);
}

export function Portal({ children, anchor, passive }: { children: ReactNode; anchor?: HTMLElement | null; passive?: boolean }) {
  const [ready, setReady] = useState(false);
  useLayoutEffect(() => setReady(true), []);
  // A popup belonging to a native dialog must live in its top layer.
  return ready ? createPortal(<>{!passive && <NativeViewCover />}{children}</>, anchor?.closest('dialog') ?? document.body) : null;
}

export function usePresence(open: boolean) {
  const [present, setPresent] = useState(open);
  if (open && !present) setPresent(true);
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (open || !present) return;
    const animations = ref.current?.getAnimations?.() ?? [];
    if (!animations.length) return setPresent(false);
    let cancelled = false;
    void Promise.allSettled(animations.map(a => a.finished)).then(() => { if (!cancelled) setPresent(false); });
    return () => { cancelled = true; };
  }, [open, present]);
  return { present, ref };
}

export interface LayerProps extends Omit<ComponentProps<'div'>, 'title'> {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  busy?: boolean;
  dismissOnScrim?: boolean;
  initialFocus?: string | ((content: HTMLElement) => HTMLElement | null);
  /** Draws the panel in the page: no scrim, no portal, the focus stays where it is. For a preview or a guide. */
  inline?: boolean;
}

type FrameProps = LayerProps & {
  modal?: boolean;
  placement: string;
  size: string;
  animation: string;
};

const SURFACE = 'flex min-h-0 flex-1 flex-col bg-kit-surface-3 text-kit-ui text-kit-foreground shadow-kit-3';

function Frame({ open, onOpenChange, modal = true, busy, dismissOnScrim = true, initialFocus, placement, size, animation,
  children, className, role = 'dialog', ref, animationRef, present, ...props }: FrameProps & {
    animationRef: React.RefObject<HTMLDivElement | null>; present: boolean;
  }) {
  const frame = useRef<HTMLDialogElement>(null);
  const focusOnOpen = useRef(initialFocus);
  focusOnOpen.current = initialFocus;
  const close = () => { if (!busy && open) onOpenChange(false); };
  const dismiss = useRef(close);
  dismiss.current = close;

  useLayoutEffect(() => {
    if (!present) return;
    const node = frame.current!;
    const content = animationRef.current!;
    const opener = document.activeElement;
    const stop = trackViewportHeight(node, window.visualViewport, window);
    // showModal supplies inertness, focus containment and the system Back gesture.
    if (modal && node.showModal) node.showModal();
    else node.open = true;
    const target = focusOnOpen.current;
    const first = typeof target === 'function' ? target(content) : target && content.querySelector<HTMLElement>(target);
    (first || content.querySelector<HTMLElement>(CONTROLS) || node).focus();
    return () => {
      stop();
      if (node.close) node.close();
      else node.open = false;
      // React restores the previous selection after layout cleanups. A retained
      // sheet still contains that field, so restore the opener after the commit.
      if (opener instanceof HTMLElement) queueMicrotask(() => {
        if (document.activeElement === document.body || node.contains(document.activeElement)
          || (!modal && !document.querySelector('dialog[open][aria-modal="true"]'))) opener.focus();
      });
    };
  }, [modal, animationRef, present]);

  useEffect(() => {
    if (!present) return;
    function escape(event: KeyboardEvent) {
      if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing) return;
      const owner = event.target instanceof Element && event.target.closest('dialog');
      if (modal && owner && owner !== frame.current) return;
      if (!modal && document.querySelector('dialog[open][aria-modal="true"]')) return;
      event.preventDefault();
      dismiss.current();
    }
    document.addEventListener('keydown', escape);
    return () => document.removeEventListener('keydown', escape);
  }, [modal, present]);

  return (
    <dialog ref={frame} role={modal ? role : 'presentation'} aria-modal={modal || undefined}
      aria-labelledby={modal ? props['aria-labelledby'] : undefined} aria-describedby={modal ? props['aria-describedby'] : undefined}
      onCancel={event => { event.preventDefault(); close(); }}
      onClick={event => { if (dismissOnScrim && event.target === event.currentTarget) close(); }}
      className={cn('fixed inset-x-0 top-[var(--timon-vvt,0px)] z-50 m-0 h-[var(--timon-vvh,100dvh)] max-h-none w-full max-w-none overflow-visible bg-transparent p-0 text-kit-foreground backdrop:bg-transparent open:flex',
        modal ? ['bg-kit-scrim duration-kit-fast', open ? 'animate-in fade-in' : 'animate-out fade-out fill-mode-forwards'] : 'pointer-events-none', placement)}>
      <div ref={animationRef} data-state={open ? 'open' : 'closed'} className={cn('relative flex min-h-0 max-w-full flex-col', size, animation)}>
        <div {...props} ref={ref} role={modal ? undefined : role} aria-busy={busy || undefined}
          className={cn('pointer-events-auto', SURFACE, KIT_FOCUS_INSET, className)}>
          {children}
        </div>
      </div>
    </dialog>
  );
}

export const SLIDE = 'data-[state=open]:animate-in data-[state=closed]:animate-out motion-safe:duration-kit-slow motion-safe:data-[state=closed]:duration-kit-base ease-kit-out motion-reduce:fade-in motion-reduce:fade-out motion-reduce:duration-kit-fast';

function Still({ open, onOpenChange: _close, modal: _modal, busy, dismissOnScrim: _scrim, initialFocus: _focus, placement: _placement,
  animation: _animation, size, className, role = 'dialog', ...props }: FrameProps) {
  return open && <div className={cn('relative flex max-w-full flex-col', size, 'h-auto max-h-none sm:max-h-none')}>
    <div {...props} role={role} aria-busy={busy || undefined} className={cn(SURFACE, className)} />
  </div>;
}

export function Layer({ keepMounted, inline, ...props }: FrameProps & { keepMounted?: boolean }) {
  const { present, ref } = usePresence(props.open);
  const [visited, setVisited] = useState(props.open);
  if (props.open && !visited) setVisited(true);
  if (inline) return <Still {...props} />;
  if (!present && !(keepMounted && visited)) return null;
  return (
    <Portal passive={!present}>
      <Frame {...props} present={present} animationRef={ref} />
    </Portal>
  );
}
