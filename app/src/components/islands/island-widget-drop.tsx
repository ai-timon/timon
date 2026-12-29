'use client';

/**
 * A widget in the hand (the widget window, the top bar, a sidebar) dropped on
 * a board. It is dragged by the widget host's own drag (`widget-host.tsx`),
 * not an HTML5 one, so `IslandDropLayer` never hears of it: this layer follows
 * the pointer itself, then uses the same places, preview and plan.
 */

import { useEffect, useRef, useState, type ReactElement, type RefObject } from 'react';
import { useDndMonitor } from '@dnd-kit/core';
import { WIDGET_CARD_TYPE } from '@/components/cockpit/cockpit-bento';
import { useWidgetHost } from '@/components/widget-host/widget-host';
import {
  popupTargetAt,
  sameDropTarget,
  type IslandDropRefusal,
  type IslandDropTarget,
  type ResolvedContent,
} from '@/lib/island-drop';
import { boardDropOf, boardTabTargetAt, boardTargetAt, planBoardDrop } from '@/lib/island-slot';
import type { IslandContent, IslandLayout, IslandTree, Rect } from '@/lib/island-tree';
import { IslandDropPreview, NO_BAR } from './island-drop-layer';
import { tabIndexIn } from './island-tab-handles';

type Hover = { target: IslandDropTarget; refused: IslandDropRefusal | null };

export function IslandWidgetDrop({ tree, layout, soloId, box, frame, headerOf, resolve, leafTitle, onDrop }: {
  tree: IslandTree;
  /** The islands on screen; `null` while there is only one place (an empty board, a phone). */
  layout: IslandLayout | null;
  /** The island that takes the drop while there is only one place. */
  soloId: string;
  box: Rect;
  frame: RefObject<HTMLDivElement | null>;
  headerOf: (leafId: string) => number;
  resolve: (content: IslandContent) => ResolvedContent | null;
  leafTitle: (leafId: string) => string;
  onDrop: (content: IslandContent, target: IslandDropTarget) => void;
}): ReactElement | null {
  const { dragging } = useWidgetHost();
  const [hover, setHover] = useState<Hover | null>(null);
  const hovered = useRef<Hover | null>(null);
  const put = (next: Hover | null) => { hovered.current = next; setHover(next); };
  const contentOf = (widget: string): IslandContent => ({ type: WIDGET_CARD_TYPE, params: { widget } });

  const locate = (e: PointerEvent) => {
    const rect = frame.current?.getBoundingClientRect();
    if (!dragging || !rect) return;
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const inside = x >= 0 && y >= 0 && x <= rect.width && y <= rect.height;
    const popups = new Set((tree.floats ?? []).map((f) => f.leaf.id));
    const target: IslandDropTarget | null = !inside ? null
      : layout ? popupTargetAt(layout, x, y, popups)
        ?? boardTabTargetAt(layout, box, x, y, tree, { headerOf, tabIndexAt: tabIndexIn(frame.current, rect.left) })
        ?? boardTargetAt(layout, box, x, y, tree, popups, headerOf)
        : { kind: 'island', islandId: soloId, region: 'center' };
    if (!target) { if (hovered.current) put(null); return; }
    if (hovered.current && sameDropTarget(hovered.current.target, target)) return;
    put({ target, refused: planBoardDrop(tree, { kind: 'content', content: contentOf(dragging) }, target, resolve).refused });
  };
  const locateRef = useRef(locate);
  locateRef.current = locate;
  useEffect(() => {
    if (!dragging) return undefined;
    const onMove = (e: PointerEvent) => locateRef.current(e);
    window.addEventListener('pointermove', onMove);
    return () => { window.removeEventListener('pointermove', onMove); hovered.current = null; setHover(null); };
  }, [dragging]);

  useDndMonitor({
    onDragEnd: (event) => {
      const at = hovered.current;
      // A zone of the chrome under the pointer has already taken it.
      if (!at || at.refused || event.over || !dragging) return;
      onDrop(contentOf(dragging), at.target);
    },
  });

  if (!dragging || !hover) return null;
  const solo: Rect = { x: 0, y: 0, width: frame.current?.clientWidth ?? 0, height: frame.current?.clientHeight ?? 0 };
  return (
    <div data-island-widget-drop="" className="pointer-events-none absolute inset-0 z-40">
      <IslandDropPreview
        tree={tree}
        target={hover.target}
        refused={hover.refused}
        onto={boardDropOf(tree, { kind: 'content', content: contentOf(dragging) }, hover.target, resolve)}
        layout={layout ?? { islands: { [soloId]: solo }, gutters: [] }}
        box={layout ? box : solo}
        headerOf={layout ? headerOf : NO_BAR}
        leafTitle={leafTitle}
      />
    </div>
  );
}
