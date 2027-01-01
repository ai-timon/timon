'use client';

import { useCallback, useEffect, useRef, useState, type ComponentProps, type ReactElement } from 'react';
import { cn } from '../cn';

export interface ScrollFadeProps extends ComponentProps<'div'> {
  /** The edges that fade while content lies beyond them. */
  edges?: 'both' | 'top' | 'bottom';
}

const TOP = 20;
const BOTTOM = 32;

/**
 * A body that scrolls and fades out at its edges. The fade is a mask on the
 * content, so it holds on any background, a picture or glass included.
 */
export function ScrollFade({ edges = 'both', className, style, ref, onScroll, ...props }: ScrollFadeProps): ReactElement {
  const body = useRef<HTMLDivElement | null>(null);
  const [above, setAbove] = useState(false);
  const [below, setBelow] = useState(false);
  const hold = useCallback((node: HTMLDivElement | null) => {
    body.current = node;
    if (typeof ref === 'function') ref(node);
    else if (ref) ref.current = node;
  }, [ref]);
  const read = useCallback(() => {
    const node = body.current;
    if (!node) return;
    setAbove(edges !== 'bottom' && node.scrollTop > 1);
    setBelow(edges !== 'top' && node.scrollTop + node.clientHeight < node.scrollHeight - 1);
  }, [edges]);
  useEffect(() => {
    const node = body.current;
    read();
    if (!node || typeof ResizeObserver === 'undefined') return;
    const sizes = new ResizeObserver(read);
    const watch = () => { sizes.disconnect(); sizes.observe(node); for (const child of Array.from(node.children)) sizes.observe(child); read(); };
    watch();
    // A page swapped inside the same body brings children of its own.
    const swaps = new MutationObserver(watch);
    swaps.observe(node, { childList: true });
    return () => { sizes.disconnect(); swaps.disconnect(); };
  }, [read]);
  const mask = above || below
    ? `linear-gradient(to bottom, ${above ? `transparent, black ${TOP}px` : 'black'}, ${below ? `black calc(100% - ${BOTTOM}px), transparent` : 'black'})`
    : undefined;
  return <div {...props} ref={hold} data-fade={[above && 'top', below && 'bottom'].filter(Boolean).join(' ') || undefined} onScroll={(event) => { read(); onScroll?.(event); }}
    style={mask ? { ...style, maskImage: mask, WebkitMaskImage: mask } : style}
    className={cn('min-h-0 overflow-y-auto overscroll-contain [scrollbar-color:var(--kit-control)_transparent] [scrollbar-width:thin]', above && 'scroll-pt-6', below && 'scroll-pb-8', className)} />;
}
