'use client';

/**
 * A widget in the hand (a column of the page, the widget window, the top bar,
 * a sidebar) dropped among the tiles. It is dragged by the widget host's own
 * drag (`widget-host.tsx`), not an HTML5 one, so `IslandDropLayer` never hears
 * of it: this layer follows the pointer itself, then uses the same places,
 * preview and plan.
 *
 * A zone of widgets under the pointer comes first: over a column the widget
 * goes into the column, as it always has.
 */

import { useEffect, useLayoutEffect, useRef, useState, type ReactElement, type RefObject } from 'react';
import { useDndMonitor } from '@dnd-kit/core';
import { WIDGET_CARD_TYPE } from '@/components/cockpit/cockpit-bento';
import { useOptionalWidgetHost, useWidgetHost } from '@/components/widget-host/widget-host';
import {
  popupTargetAt,
  sameDropTarget,
  type IslandDragSource,
  type IslandDropRefusal,
  type IslandDropTarget,
  type ResolvedContent,
} from '@/lib/island-drop';
import { tileDropOf, tileBarTargetAt, tileTargetAt } from '@/lib/island-slot';
import { collectLeaves, findLeaf, HOST_ROUTE, isSlotLeaf, type IslandContent, type IslandTree, type Rect } from '@/lib/island-tree';
import { IslandDropPreview, NO_BAR, StageLayer } from './island-drop-layer';
import { tabIndexIn } from './island-tab-handles';
import type { IslandAim, IslandStage } from './use-island-window-move';

type Hover = { target: IslandDropTarget; refused: IslandDropRefusal | null };

/** What the widget in the hand leaves behind. */
export type WidgetOrigin = {
  title: string;
  /** The zone it is placed in on this page, `null` when it comes from the widget window. */
  zone: string | null;
  /** Nothing else is left in that zone, nor in its other tabs (`<zone>#…`). */
  last: boolean;
};

export type IslandWidgetDropProps = {
  tree: IslandTree;
  /** The tiles the widget may join; `null` while there is only one place (an empty board, a phone). */
  stageOf: (source: IslandDragSource) => IslandStage | null;
  /** The island of a board that takes the drop while there is only one place; a page is no such place. */
  soloId: string | null;
  frame: RefObject<HTMLDivElement | null>;
  headerOf: (leafId: string) => number;
  aim: IslandAim;
  resolve:(content: IslandContent) => ResolvedContent | null;
  refusalOf: (source: IslandDragSource, target: IslandDropTarget) => IslandDropRefusal | null;
  leafTitle: (leafId: string) => string;
  onDrop: (content: IslandContent, target: IslandDropTarget, origin: WidgetOrigin) => void;
};

/** A page may be painted without a host around it: it then has no widget to drop. */
export function IslandWidgetDrop(props: IslandWidgetDropProps): ReactElement | null {
  return useOptionalWidgetHost() ? <WidgetDrop {...props} /> : null;
}

/** Tells the widget host which widgets a tile shows instead of their zone. */
export function LentWidgets({ ids }: { ids: readonly string[] }): null {
  const lend = useOptionalWidgetHost()?.lend;
  const key = ids.join('\n');
  // Before paint: a card is never seen in both places.
  useLayoutEffect(() => { lend?.(key ? key.split('\n') : []); }, [lend, key]);
  useLayoutEffect(() => () => { lend?.([]); }, [lend]);
  return null;
}

const contentOf = (widget: string): IslandContent => ({ type: WIDGET_CARD_TYPE, params: { widget } });
const baseZone = (zone: string): string => zone.split('#')[0]!;

function WidgetDrop({ tree, stageOf, soloId, frame, headerOf, aim, resolve, refusalOf, leafTitle, onDrop }: IslandWidgetDropProps): ReactElement | null {
  const { dragging, zones, widgetsOf, widget } = useWidgetHost();
  const [hover, setHover] = useState<Hover | null>(null);
  const hovered = useRef<Hover | null>(null);
  const overZone = useRef(false);
  const put = (next: Hover | null) => { hovered.current = next; setHover(next); };

  const originOf = (id: string): WidgetOrigin => {
    const zone = zones.find((z) => widgetsOf(z.id).some((w) => w.id === id))?.id ?? null;
    const around = zone === null ? [] : zones.filter((z) => baseZone(z.id) === baseZone(zone)).flatMap((z) => widgetsOf(z.id));
    return { title: widget(id)?.title ?? '', zone, last: zone !== null && around.every((w) => w.id === id) };
  };

  const targetAt = (stage: IslandStage, clientX: number, clientY: number): IslandDropTarget | null => {
    const x = clientX - stage.origin.left;
    const y = clientY - stage.origin.top;
    const popups = new Set((stage.tree.floats ?? []).map((f) => f.leaf.id));
    // The page paints its own columns without a title bar, and itself while it is alone.
    const bare = new Set(collectLeaves(stage.tree.root).filter((leaf) => leaf.home).map((leaf) => leaf.id));
    const bar = (id: string) => (stage.alone || bare.has(id) ? 0 : headerOf(id));
    const target = popupTargetAt(stage.layout, x, y, popups)
      ?? tileBarTargetAt(stage.layout, stage.box, x, y, stage.tree, { headerOf: bar, tabIndexAt: tabIndexIn(frame.current, stage.origin.left) })
      ?? tileTargetAt(stage.layout, stage.box, x, y, stage.tree, popups, bar);
    if (target?.kind !== 'island' || target.region !== 'center' || target.index !== undefined) return target;
    // In the middle of the page nothing is aimed at: let go there, the widget stays where it was.
    const onto = findLeaf(stage.tree, target.islandId);
    const page = onto && !isSlotLeaf(onto) && (onto.home || onto.tabs.some((tab) => tab.content.type === HOST_ROUTE));
    return page ? null : target;
  };

  const locate = (e: PointerEvent) => {
    const rect = frame.current?.getBoundingClientRect();
    if (!dragging || !rect) return;
    if (overZone.current) { if (hovered.current) put(null); return; }
    const source: IslandDragSource = { kind: 'content', content: contentOf(dragging) };
    const stage = stageOf(source);
    const area = stage?.alone
      ? { left: stage.origin.left, top: stage.origin.top, width: stage.box.width, height: stage.box.height }
      : rect;
    const inside = e.clientX >= area.left && e.clientY >= area.top && e.clientX <= area.left + area.width && e.clientY <= area.top + area.height;
    const target: IslandDropTarget | null = !inside ? null
      : stage ? aim(source, stage, e.clientX, e.clientY, () => targetAt(stage, e.clientX, e.clientY))
        : soloId ? { kind: 'island', islandId: soloId, region: 'center' } : null;
    if (!target) { if (hovered.current) put(null); return; }
    if (hovered.current && sameDropTarget(hovered.current.target, target)) return;
    put({ target, refused: refusalOf(source, target) });
  };
  const locateRef = useRef(locate);
  locateRef.current = locate;
  useEffect(() => {
    if (!dragging) return undefined;
    overZone.current = false;
    const onMove = (e: PointerEvent) => locateRef.current(e);
    window.addEventListener('pointermove', onMove);
    return () => { window.removeEventListener('pointermove', onMove); hovered.current = null; setHover(null); };
  }, [dragging]);

  useDndMonitor({
    onDragOver: (event) => {
      overZone.current = event.over !== null;
      if (event.over && hovered.current) put(null);
    },
    onDragEnd: (event) => {
      const at = hovered.current;
      // The zone of widgets under the pointer has already taken it.
      if (!at || at.refused || event.over || !dragging) return;
      onDrop(contentOf(dragging), at.target, originOf(dragging));
    },
  });

  if (!dragging || !hover) return null;
  const source: IslandDragSource = { kind: 'content', content: contentOf(dragging) };
  const stage = stageOf(source);
  const solo: Rect = { x: 0, y: 0, width: frame.current?.clientWidth ?? 0, height: frame.current?.clientHeight ?? 0 };
  const seen = stage?.tree ?? tree;
  const preview = (
    <IslandDropPreview
      tree={seen}
      target={hover.target}
      refused={hover.refused}
      onto={tileDropOf(seen, source, hover.target, resolve)}
      layout={stage?.layout ?? { islands: soloId ? { [soloId]: solo } : {}, gutters: [] }}
      box={stage?.box ?? solo}
      headerOf={stage && !stage.alone ? headerOf : NO_BAR}
      leafTitle={leafTitle}
    />
  );
  return stage
    ? <StageLayer stage={stage} name="island-widget-drop" zIndex={40}>{preview}</StageLayer>
    : <div data-island-widget-drop="" className="pointer-events-none absolute inset-0 z-40">{preview}</div>;
}
