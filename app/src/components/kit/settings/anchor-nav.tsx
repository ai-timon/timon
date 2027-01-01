'use client';

import { useCallback, useEffect, useRef, useState, type ComponentProps, type ReactElement, type RefObject } from 'react';
import { cn } from '../cn';
import { KIT_FOCUS_INSET } from '../states';

export interface Anchor {
  /** The `id` of a part inside the scrolled body. */
  id: string;
  label: string;
}

export interface AnchorNavProps extends Omit<ComponentProps<'nav'>, 'onChange'> {
  label: string;
  anchors: readonly Anchor[];
  /** The body that scrolls and holds the parts. */
  scroller: RefObject<HTMLElement | null>;
  /** The part to open on, and to go to whenever it changes. A body the host scrolled before opening, to a search result for instance, stays where it is. */
  target?: string;
  /** The part being read changed. */
  onAnchorChange?: (id: string) => void;
}

/** Room left above a part, clear of the fade of a ScrollFade. */
const OFFSET = 20;
/** How far below that a part may start and still be the one read. */
const REACH = 48;
const READER = ['wheel', 'touchmove', 'keydown', 'pointerdown'] as const;

/**
 * Goes to the parts of one long page and follows the one being read. It looks
 * like Tabs; Tabs shows one view at a time, this shows them all.
 */
export function AnchorNav({ label, anchors, scroller, target, onAnchorChange, className, ...props }: AnchorNavProps): ReactElement {
  const [active, setActive] = useState(target ?? anchors[0]?.id);
  const [light, setLight] = useState<{ left: number; width: number }>();
  const list = useRef<HTMLElement>(null);
  // A short last part cannot reach the top: the part asked for stays lit until the reader scrolls.
  const held = useRef<string | undefined>(undefined);
  const latest = useRef({ anchors, onAnchorChange, active, target });
  latest.current = { anchors, onAnchorChange, active, target };
  const opened = useRef<string | undefined>(undefined);
  const follow = useRef<() => void>(() => {});
  const ids = anchors.map((anchor) => anchor.id).join('\n');

  const part = useCallback((id: string) => Array.from(scroller.current?.querySelectorAll<HTMLElement>('[id]') ?? []).find((node) => node.id === id), [scroller]);
  const topOf = useCallback((node: HTMLElement) => {
    const body = scroller.current!;
    return node.getBoundingClientRect().top - body.getBoundingClientRect().top + body.scrollTop - OFFSET;
  }, [scroller]);
  const pick = useCallback((id: string) => {
    if (latest.current.active === id) return;
    latest.current.active = id;
    setActive(id);
    latest.current.onAnchorChange?.(id);
  }, []);
  const go = useCallback((id: string, smooth: boolean) => {
    const body = scroller.current;
    const node = part(id);
    if (!body || !node) return;
    held.current = id;
    pick(id);
    const top = id === latest.current.anchors[0]?.id ? 0 : Math.max(0, topOf(node));
    const calm = !window.matchMedia?.('(prefers-reduced-motion: no-preference)').matches;
    if (body.scrollTo) body.scrollTo({ top, behavior: smooth && !calm ? 'smooth' : 'auto' });
    else body.scrollTop = top;
  }, [part, pick, scroller, topOf]);

  useEffect(() => {
    const body = scroller.current;
    if (!body) return;
    const read = () => {
      const all = latest.current.anchors;
      if (held.current || !all.length) return;
      const end = body.scrollTop > 0 && body.scrollTop + body.clientHeight >= body.scrollHeight - 2;
      let id = all[0]!.id;
      // At the very top the first part is read, however short it is.
      if (body.scrollTop > 0) for (const anchor of all) {
        const node = part(anchor.id);
        if (node && topOf(node) <= body.scrollTop + REACH) id = anchor.id;
      }
      pick(end ? all[all.length - 1]!.id : id);
    };
    const free = () => { held.current = undefined; };
    body.addEventListener('scroll', read, { passive: true });
    for (const name of READER) body.addEventListener(name, free, { passive: true });
    follow.current = read;
    // The part asked for is opened just below: reading first would report another one.
    if (!latest.current.target || opened.current === latest.current.target) read();
    return () => {
      body.removeEventListener('scroll', read);
      for (const name of READER) body.removeEventListener(name, free);
    };
  }, [ids, part, pick, scroller, topOf]);

  useEffect(() => {
    if (!target) return;
    const first = opened.current === undefined;
    opened.current = target;
    // A host that mirrors `onAnchorChange` into `target` must not pull the page back.
    if (first && scroller.current?.scrollTop) follow.current();
    else if (first ? target !== latest.current.anchors[0]?.id : target !== latest.current.active) go(target, false);
  }, [target, go, scroller]);

  useEffect(() => {
    const node = list.current;
    const link = node?.querySelector<HTMLElement>('[aria-current]');
    if (!node || !link) { setLight(undefined); return; }
    const measure = () => setLight({ left: link.offsetLeft + 12, width: Math.max(0, link.offsetWidth - 24) });
    measure();
    if (link.offsetLeft < node.scrollLeft || link.offsetLeft + link.offsetWidth > node.scrollLeft + node.clientWidth) node.scrollLeft = link.offsetLeft - 12;
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(link);
    return () => observer.disconnect();
  }, [active, ids]);

  return (
    <nav {...props} ref={list} aria-label={label} className={cn('relative flex min-w-0 overflow-x-auto [scrollbar-width:none]', className)}>
      {anchors.map((anchor) => {
        const here = anchor.id === active;
        return <a key={anchor.id} href={'#' + anchor.id} aria-current={here ? 'location' : undefined}
          onClick={(event) => { event.preventDefault(); go(anchor.id, true); }}
          className={cn('relative flex h-10 shrink-0 items-center whitespace-nowrap px-3 text-kit-ui kit-coarse:min-h-kit-touch-target', KIT_FOCUS_INSET,
            here ? 'font-semibold text-kit-foreground' : 'text-kit-muted-foreground kit-hover:text-kit-foreground')}>
          {/* The bold copy keeps the width, so that nothing moves when the anchor changes. */}
          <span className="grid">
            <span aria-hidden="true" data-label={anchor.label} className="invisible col-start-1 row-start-1 font-semibold after:content-[attr(data-label)]" />
            <span className="col-start-1 row-start-1 text-center">{anchor.label}</span>
          </span>
        </a>;
      })}
      {light && <span aria-hidden="true" style={light} className="pointer-events-none absolute bottom-2 h-0.5 rounded-kit-chip bg-kit-indicator-fill [filter:var(--kit-indicator-glow)] contrast-more:bg-kit-primary-glow contrast-more:bg-none contrast-more:filter-none motion-safe:transition-[left,width] motion-safe:duration-kit-base motion-safe:ease-kit-out" />}
    </nav>
  );
}
