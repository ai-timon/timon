'use client';

import { useLayoutEffect, useRef, type ReactElement, type ReactNode, type RefObject } from 'react';
import { cn } from '../cn';

/** The list may be portalled out of a scrolling island. Keep it anchored as the island moves. */
export function SelectList({ anchor, children, phone, inSheet, activeId, onDismiss }: {
  anchor: RefObject<HTMLDivElement | null>;
  children: ReactNode;
  phone: boolean;
  inSheet: boolean;
  activeId?: string;
  onDismiss: () => void;
}): ReactElement {
  const panel = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const node = panel.current;
    const field = anchor.current;
    if (!node || !field || inSheet) return;
    function outside(event: Event) {
      if (event.target instanceof Node && !node?.contains(event.target) && !field?.contains(event.target)) onDismiss();
    }
    function position() {
      if (!field || !node || phone) return;
      const rect = field.getBoundingClientRect();
      const gap = 4;
      const below = window.innerHeight - rect.bottom;
      const listHeight = node.querySelector('[role=listbox]')?.scrollHeight ?? node.scrollHeight;
      const above = below < listHeight + 2 * gap && rect.top > below;
      // As wide as the field, wider when an option needs it: a compact field is only as wide as its value.
      node.style.minWidth = rect.width + 'px';
      node.style.maxWidth = window.innerWidth - 2 * gap + 'px';
      node.style.left = Math.max(gap, Math.min(rect.left, window.innerWidth - Math.max(rect.width, node.offsetWidth) - gap)) + 'px';
      node.style.top = above ? 'auto' : rect.bottom + gap + 'px';
      node.style.bottom = above ? window.innerHeight - rect.top + gap + 'px' : 'auto';
      node.style.maxHeight = Math.max(0, (above ? rect.top : below) - 2 * gap) + 'px';
      node.style.transformOrigin = above ? 'bottom' : 'top';
    }
    position();
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('focusin', outside);
    window.addEventListener('resize', position);
    window.addEventListener('scroll', position, true);
    return () => {
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('focusin', outside);
      window.removeEventListener('resize', position);
      window.removeEventListener('scroll', position, true);
    };
  }, [anchor, inSheet, onDismiss, phone]);

  useLayoutEffect(() => {
    if (activeId) document.getElementById(activeId)?.scrollIntoView?.({ block: 'nearest' });
  }, [activeId]);

  return (
    <div ref={panel} className={cn(
      'flex min-h-0 flex-col text-kit-foreground',
      !inSheet && 'fixed z-50 rounded-kit-menu bg-kit-surface-3 shadow-kit-2 motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-[.97] motion-safe:duration-kit-fast',
      phone && 'max-h-[80dvh] gap-2 p-2', phone && !inSheet && 'inset-x-2 bottom-2',
    )}>
      {children}
    </div>
  );
}
