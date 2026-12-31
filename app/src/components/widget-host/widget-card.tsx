'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useDraggable, useDroppable } from '@dnd-kit/core';
import { Move } from 'lucide-react';
import { accessOfWidget, computerAccess } from '@/lib/computer-access';
import { revealZone, useIslandReveal, useIslandRevealed } from '@/components/islands/island-reveal';
import { Picto } from '@/components/picto';
import { TileProblemMark } from '@/components/tile-header/tile-about';
import { TILE_HEADER_PX, TileHeader, TileTitle } from '@/components/tile-header/tile-header';
import { TileMenuButton, TilePointerMenu, useTileMenu } from '@/components/tile-header/tile-menu';
import { TileTab, TileTabStrip } from '@/components/tile-header/tile-tabs';
import { moveKeyOf, tabForKey } from '@/lib/island-keyboard';
import { cn } from '@/lib/utils';
import { useMobile } from '@/hooks/use-mobile';
import { t } from '@/lib/i18n';
import { isAddWidgetPlaceholder } from './add-widget';
import { ColumnAddButton, columnBarClasses, columnBarHover, columnFocus, useColumnBarHost, useColumnBarShown } from './column-bar';
import { isColumnWidget } from './column-widget';
import { useWidgetHost } from './widget-host';
import { insertionSide, type WidgetLayout } from './widget-layout';
import { WidgetMenuItems, wantsNativeMenu } from './widget-menu';
import { effectiveWidgetStyle, useWidgetStyleDefaults } from './use-widget-style';
import { WidgetPictoContext, WidgetSelfProvider, type WidgetAbout, type WidgetMenuItem, type WidgetSelf } from './widget-self';
import type { WidgetOrientation } from './widget-dnd';

/** Side where the insertion cursor is drawn on `targetId`. A widget coming
 *  from another stack has no rank here: it lands BEFORE the hovered tab,
 *  which the drop applies literally. */
function cursorSide(members: WidgetLayout[], dragging: string | null, targetId: string): 'avant' | 'apres' | null {
  if (!dragging || dragging === targetId) return null;
  if (!members.some((m) => m.id === dragging)) return 'avant';
  return insertionSide(members, dragging, targetId);
}

/**
 * A finger that moves on a title on a phone slides the strip of tabs or turns
 * the page: it lifts the card in Edit Layout only, where nothing else moves.
 */
const fingerSlides = (e: React.PointerEvent, mobile: boolean, editing: boolean): boolean => mobile && !editing && e.pointerType === 'touch';

/** A tab is a drag source AND a drop target, at any time: a stack is reordered
 *  between its tabs, not in the card's body, which belongs to docking. */
function WidgetTab({ entry, selected, panelId, side, count, attention: waiting, about }: { entry: WidgetLayout; selected: boolean; panelId: string; side: 'avant' | 'apres' | null; count: number | null; attention: string | null; about: WidgetAbout | null }) {
  const host = useWidgetHost();
  // What is wrong is said with what waits: a tab has one name and one tooltip.
  const attention = [waiting, ...about?.problems ?? []].filter(Boolean).join(' · ') || null;
  const widget = host.widget(entry.id);
  const title = widget?.title ?? '';
  const label = widget?.tabTitle || title;
  const { listeners, setNodeRef, isDragging } = useDraggable({ id: entry.id });
  const { setNodeRef: setDropRef, isOver } = useDroppable({ id: `tab:${entry.id}`, disabled: !host.editing || host.dragging === entry.id });
  const mobile = useMobile();
  const cursor = isOver && side !== null && host.dragging !== entry.id ? side : null;
  return <TileTab
    ref={(node) => { setNodeRef(node); setDropRef(node); }}
    selected={selected}
    label={title}
    close={{ onClick: () => host.onRemove(entry.id) }}
    className={isDragging ? 'opacity-40' : undefined}
    button={{
      className: 'cursor-move',
      id: `tab-${entry.id}`,
      'aria-controls': panelId,
      'aria-keyshortcuts': 'M Shift+M Delete Shift+F10',
      title: [label !== title ? title : null, attention].filter(Boolean).join(' · ') || undefined,
      'aria-label': label !== title || attention ? [[title, count || null].filter(Boolean).join(' '), attention].filter(Boolean).join(' · ') : undefined,
      onClick: () => host.onSelectTab(entry.id),
      onPointerDown: (e) => {
        if (!fingerSlides(e, mobile, host.editing)) listeners?.onPointerDown?.(e);
      },
      onKeyDown: (e) => {
        if (moveKeyOf(e) === 'tab') listeners?.onKeyDown?.(e);
      },
    }}
  >
    {/* A line BETWEEN two tabs, not a highlighted tab: highlighting the
        target shows what is hovered, which still leaves you guessing on which
        side the tab will fall. The side is the one `insertionSide` will decide
        on drop; same function, so the line cannot lie. */}
    {cursor && <span aria-hidden data-cursor={cursor} className={cn('pointer-events-none absolute inset-y-0.5 z-10 w-[3px] rounded-full bg-primary shadow-[0_0_8px_hsl(var(--primary)/0.7)]', cursor === 'avant' ? '-left-[2px]' : '-right-[2px]')} />}
    {widget?.icon && <span data-tab-picto="" className="flex shrink-0"><Picto icon={widget.icon} className="size-3.5" /></span>}
    <span data-tab-title="">{label}</span>
    {!!count && <span data-tab-count="" className="shrink-0 tabular-nums text-muted-foreground">{count}</span>}
    <TileProblemMark about={about} />
    {waiting && <span aria-hidden data-tab-attention="" className="size-1.5 shrink-0 rounded-full bg-warning" />}
  </TileTab>;
}

/** The free space after the tab group: the target that puts a widget at the
 *  END of the stack. A tab only orders around itself, and a widget from
 *  elsewhere lands before it; without this target, the last place was out of
 *  reach. It scrolls with the last tab and fills any remaining space. */
function WidgetTabEnd({ entry, members }: { entry: WidgetLayout; members: WidgetLayout[] }) {
  const host = useWidgetHost();
  const { setNodeRef, isOver } = useDroppable({ id: `tab-end:${entry.id}`, disabled: !host.editing });
  // Already last: the drop changes nothing, the line must promise nothing.
  const cursor = isOver && !!host.dragging && members[members.length - 1]?.id !== host.dragging;
  return <div ref={setNodeRef} aria-hidden className="relative h-full min-w-4 flex-1 self-center">
    {cursor && <span className="pointer-events-none absolute inset-y-0.5 left-0 z-10 w-[3px] rounded-full bg-primary shadow-[0_0_8px_hsl(var(--primary)/0.7)]" />}
  </div>;
}

/** What a press may never lift the card from: the controls inside the title
 *  bar keep their own click, and a tab lifts itself. */
const INTERACTIVE = 'button, a[href], input, textarea, select, label, summary, [role="button"], [role="tab"], [role="menuitem"], [role="slider"], [contenteditable=""], [contenteditable="true"], [data-no-drag]';

/** A bare form has no header: its buttons are often all there is to take it
 *  by, and the pointer's threshold keeps their click. A field keeps its press,
 *  a link the browser's own drag, a menu's button the press that opens it. */
const BARE_INTERACTIVE = 'a[href], input, textarea, select, label, [role="slider"], [contenteditable=""], [contenteditable="true"], [data-no-drag], [aria-haspopup="menu"]';

/** How long the pointer rests on a bare form before its menu shows. */
export const DRAG_HINT_DELAY = 2000;

/** What the card's header is called for its controls: each card has a store of its own (`useIslandReveal`). */
const CARD_REVEAL = 'widget-card';

/** The row a widget keeps for its own buttons, under the card's header. A package paints it in a scope of its own (`scopedToPackage`). */
const OWN_HEADERS = ':scope > .widget-content > section > header, :scope > .widget-content > [data-timon-plugin] > section > header';
const isInOwnHeader = (frame: HTMLElement, target: Element): boolean =>
  Array.from(frame.querySelectorAll(OWN_HEADERS)).some((header) => header.contains(target));

/** A "Column" has cards in it: what happens on one of them is that card's, not the outer one's. */
const isOwn = (frame: HTMLElement | null, target: Element): boolean => frame !== null && target.closest('.widget-frame') === frame;

/**
 * Whether a press at `target` lifts the card: its header (between the tabs,
 * for a stack) and the row of its own under it, never a control; the whole of
 * a bare form, its buttons included (`BARE_INTERACTIVE`).
 */
export function isOnTitleHandle(
  frame: HTMLElement, target: Element, shape: { bare: boolean; tabbed: boolean }, includeTabs = false,
): boolean {
  if (!isOwn(frame, target)) return false;
  // A stack's tabs ARE its titles: they take the right click. They are left
  // out of the press only, since each lifts itself.
  const tab = shape.tabbed ? target.closest('.widget-tabbar [data-tile-tab]') : null;
  if (tab && frame.contains(tab)) return includeTabs;
  if (!includeTabs && target.closest('[data-tile-tab-strip]') === target) return false;
  const control = target.closest(shape.bare ? BARE_INTERACTIVE : INTERACTIVE);
  if (control && frame.contains(control)) return false;
  if (shape.bare || target.closest('.widget-header')) return true;
  return !shape.tabbed && isInOwnHeader(frame, target);
}

/** A stack has a tab strip and a single visible body. Tabs themselves remain
 * drag sources so they can be detached, reordered or docked into another stack.
 *
 * A card wears the header every tile has (`tile-header.tsx`): its picto and
 * its title, or its tabs, then the menu and the close button, which show with
 * the pointer on it. The widget says neither its title nor its count again;
 * what is left of its own header, its buttons, is a row under it.
 *
 * There is no layout mode: a card is lifted by its header at any time, and the
 * menu also opens by a right click there. From the keyboard, "Move" in the menu
 * lifts it, as does M on its title or its tab. Heights are the zone's business
 * (`WidgetZone`): a card only receives its share of the column, `part`.
 *
 * A card may hide its header (`headerHidden`): its content then takes the whole
 * card, and the header comes back over it from the card's top edge, from the
 * keyboard, and while something is dragged (a tab strip is a place to drop on).
 * "Your widget here" always does: the dashed card says itself.
 *
 * A "Column" has no header but a command bar (`column-bar.tsx`), and its dashes
 * are above the frame (`column-strip.ts`). A stack that holds one keeps its
 * tabs, and leaves the dashes the same room whatever its tab in front, or the
 * card would jump from one to another.
 *
 * On a horizontal zone (the top bar) a card has no frame of its own: no height,
 * no header, no docking — a stack of tabs has no room on a 36px line. It is
 * lifted by any of it, and the menu comes next to the widget's flat form, once
 * the pointer has rested on it (`DRAG_HINT_DELAY`).
 *
 * A compact column (a sidebar) does the same for a widget that has a compact
 * form (`bar: true`) and stands alone: it takes its natural height, its icons
 * stacked. Any other widget keeps its card there, and a stack keeps its tabs. */
export function WidgetCard({ entry, members = [entry], part, orientation = 'vertical', compact = false }: {
  entry: WidgetLayout;
  members?: WidgetLayout[];
  /** Share of the column's height (a flex weight); absent = natural height. */
  part?: number;
  orientation?: WidgetOrientation;
  /** The zone is a narrow column: a widget with a compact form paints it. */
  compact?: boolean;
}) {
  const host = useWidgetHost();
  const siteStyle = useWidgetStyleDefaults();
  const style = effectiveWidgetStyle(entry, siteStyle);
  const widget = host.widget(entry.id);
  const horizontal = orientation === 'horizontal';
  const grouped = members.length > 1 && !horizontal;
  // The frame-less form: always on a line, and in a compact column for a lone
  // widget that knows how to paint it.
  const bare = horizontal || (compact && !grouped && widget?.bar === true);
  // Only a stack has tabs: a lone widget shows its title in its own header,
  // and an untitled one drops even that — a stack ignores the flag, it needs
  // its tabs.
  const untitled = !grouped && !!entry.untitled;
  const tabbed = grouped;
  const { listeners, setNodeRef, setActivatorNodeRef, isDragging } = useDraggable({ id: tabbed ? `frame:${entry.id}` : entry.id });
  const [menuTabId, setMenuTabId] = useState<string | null>(null);
  const menu = useTileMenu(() => setMenuTabId(null));
  const { setNodeRef: setDockRef, isOver } = useDroppable({ id: `dock:${entry.id}`, disabled: bare || !host.editing || host.dragging === entry.id });
  const mobile = useMobile();
  const frame = useRef<HTMLDivElement | null>(null);
  const memberKey = members.map((m) => m.id).join('|');
  // Counts published by the stack's widgets (`useWidgetCount`), shown on their tabs.
  const [counts, setCounts] = useState<Record<string, number | null>>({});
  const publishCount = useCallback((id: string, count: number | null) => {
    setCounts((current) => (current[id] ?? null) === count ? current : { ...current, [id]: count });
  }, []);
  // What waits for the person in a stacked widget (`useWidgetAttention`): a dot on its tab.
  const [attentions, setAttentions] = useState<Record<string, string | null>>({});
  const publishAttention = useCallback((id: string, label: string | null) => {
    setAttentions((current) => (current[id] ?? null) === label ? current : { ...current, [id]: label });
  }, []);
  // Header actions a stacked widget hands to its menu (`useWidgetMenu`).
  const [menus, setMenus] = useState<Record<string, readonly WidgetMenuItem[] | null>>({});
  const publishMenu = useCallback((id: string, items: readonly WidgetMenuItem[] | null) => {
    setMenus((current) => (current[id] ?? null) === items ? current : { ...current, [id]: items });
  }, []);
  // What each widget says of itself (`useWidgetAbout`), for the menu and, when something is wrong, the header.
  const [abouts, setAbouts] = useState<Record<string, WidgetAbout | null>>({});
  const publishAbout = useCallback((id: string, about: WidgetAbout | null) => {
    setAbouts((current) => (current[id] ?? null) === about ? current : { ...current, [id]: about });
  }, []);
  // What each widget reads about its card (`WidgetSelfProvider`), one object as
  // long as it says the same: a new one per render had React search every
  // widget of the page for its readers each time the page rendered.
  const selves = useMemo(() => new Map([entry, ...members].map(({ id }): [string, WidgetSelf] =>
    [id, { id, tabbed, named: !bare, selected: id === entry.id, publishCount, publishMenu, publishAttention, publishAbout }])),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [memberKey, tabbed, bare, entry.id, publishCount, publishMenu, publishAttention, publishAbout]);
  // The controls of the header, shown as an island's are: by the pointer on
  // it, or a finger's long press anywhere on the card.
  const reveal = useIslandReveal(frame, !bare && widget !== undefined, (el) => (isOwn(frame.current, el) ? CARD_REVEAL : null), (el) => (
    isOwn(frame.current, el) && (el.closest('[data-island-reveal]') || isInOwnHeader(frame.current!, el)) ? CARD_REVEAL : null
  ));
  const revealed = useIslandRevealed(reveal, CARD_REVEAL);
  // A bare form has no header: its menu waits for the pointer to rest on it.
  const [hintShown, setHintShown] = useState(false);
  const hintTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const disarm = useCallback(() => {
    if (hintTimer.current !== null) { clearTimeout(hintTimer.current); hintTimer.current = null; }
  }, []);
  useEffect(() => disarm, [disarm]);
  useEffect(() => { if (host.dragging) { disarm(); setHintShown(false); } }, [host.dragging, disarm]);
  // One header for the whole stack: a tab that joined since brings the strip
  // back, or it would land out of sight.
  const column = !bare && members.some((member) => isColumnWidget(member.id));
  const columnAlone = column && !grouped;
  useColumnBarHost(columnAlone ? entry.id : null, menu.open);
  const barShown = useColumnBarShown(columnAlone ? entry.id : null);
  const headerHidden = !bare && !columnAlone && ((!grouped && isAddWidgetPlaceholder(entry.id)) || members.every((member) => member.headerHidden === true));
  if (!widget) return null;
  const minimum = Math.max(...members.map((member) => host.widget(member.id)?.minHeight ?? 0)) + (tabbed ? 46 : 0);
  const shape = { bare, tabbed };
  const onTitle = (e: { target: EventTarget | null }, includeTabs = false) =>
    !!frame.current && e.target instanceof Element && isOnTitleHandle(frame.current, e.target, shape, includeTabs);
  const headerShown = headerHidden && (revealed || menu.open || host.dragging !== null || host.paletteOpen);
  const menuLabel = t('widgets.settingsFor', { title: widget.title });
  const about = abouts[entry.id] ?? null;
  const menuEntry = tabbed && menu.open ? members.find(({ id }) => id === menuTabId) ?? entry : entry;
  const moveFromMenu = () => {
    // What the keyboard lifts it by: the tab of a stack, the title of a card, a bare form itself.
    const target = tabbed ? document.getElementById(`tab-${menuEntry.id}`)
      : bare ? frame.current : frame.current?.querySelector<HTMLElement>('[data-card-title]');
    // Let the menu release focus before handing control to dnd-kit's keyboard sensor.
    target?.ownerDocument.defaultView?.requestAnimationFrame(() => {
      target.focus({ preventScroll: true });
      target.dispatchEvent(new KeyboardEvent('keydown', { key: 'm', code: 'KeyM', bubbles: true, cancelable: true }));
    });
  };
  /** The keys of what a lone widget is lifted by; a key from a control inside stays the control's. */
  const liftByKey = (e: React.KeyboardEvent<HTMLElement>) => {
    if (e.target !== e.currentTarget || e.altKey || e.ctrlKey || e.metaKey) return;
    (listeners?.onKeyDown as React.KeyboardEventHandler<HTMLElement> | undefined)?.(e);
  };
  const menuItems = <WidgetMenuItems entry={menuEntry} grouped={grouped} bare={bare} headerHidden={headerHidden} about={abouts[menuEntry.id] ?? null} extra={[
    ...menus[menuEntry.id] ?? [],
    {
      key: tabbed ? 'move-tab' : 'move', label: t('cockpit.board.move', { title: host.widget(menuEntry.id)?.title ?? widget.title }),
      icon: <Move className="size-4" aria-hidden />, onSelect: moveFromMenu,
    },
  ]} />;
  const showTools = bare ? hintShown || menu.open || host.paletteOpen : columnAlone ? barShown : revealed || host.paletteOpen;
  // On a bare form the menu follows the widget, in a box as tall as the line.
  const inline = bare && showTools ? <span className="flex shrink-0 items-center self-center"><TileMenuButton menu={menu} label={menuLabel}>{menuItems}</TileMenuButton></span> : null;
  const count = counts[entry.id] ?? null;
  return <div ref={(node) => { setNodeRef(node); frame.current = node; if (bare) setActivatorNodeRef(node); }}
    tabIndex={bare ? -1 : undefined}
    onKeyDown={bare ? liftByKey : undefined}
    onPointerDown={(e) => {
      if (e.button !== 0 || fingerSlides(e, mobile, host.editing) || !onTitle(e)) return;
      (listeners?.onPointerDown as React.PointerEventHandler<HTMLDivElement> | undefined)?.(e);
    }}
    onPointerMove={(e) => {
      if (!bare || e.pointerType !== 'mouse' || host.dragging || hintShown) return;
      if (!onTitle(e)) { disarm(); return; }
      if (hintTimer.current === null) hintTimer.current = setTimeout(() => { hintTimer.current = null; setHintShown(true); }, DRAG_HINT_DELAY);
    }}
    onPointerLeave={() => { disarm(); setHintShown(false); }}
    // A right click on the header opens the menu under the pointer; a stack's
    // strip brings the tab there forward first, the menu is about it.
    onContextMenu={(e) => {
      if (wantsNativeMenu(e.target) || !onTitle(e, true)) return;
      if (tabbed) {
        const tab = (e.target as Element).closest('[data-tile-tab]')?.querySelector<HTMLElement>('[role="tab"]');
        const id = tab?.id.startsWith('tab-') ? tab.id.slice(4) : null;
        setMenuTabId(id);
        if (id && id !== entry.id) host.onSelectTab(id);
      }
      e.preventDefault();
      menu.openAt({ x: e.clientX, y: e.clientY });
    }}
    data-widget-id={entry.id} data-borderless={style.borderless || undefined} data-transparent={style.transparent || undefined} data-tabbed={tabbed || undefined} data-untitled={untitled || undefined}
    data-column-card={column || undefined}
    data-header-hidden={headerHidden || undefined} data-header-shown={headerShown || undefined}
    // A phone stacks cards at their natural height; only the cockpit's centre
    // still stretches its `fill` cards there (cockpit-board.tsx).
    data-height-mode={(mobile ? entry.heightMode === 'fill' : part !== undefined) ? 'fill' : 'fixed'}
    data-drag-ready={(bare && hintShown) || undefined}
    // Flex basis at ZERO, and the share as the grow factor: the distributed space
    // is then the whole free height, so three cards at 33 % are equal. In percent,
    // not as a fraction: factors that make less than 1 leave room unfilled, and a
    // card with nothing to show gives its share up in a "Column" (globals.css).
    // `minHeight` stays the floor: a share too small cannot crush a widget below
    // its useful size.
    // `0px` is the same basis as `0`; jsdom drops the whole shorthand without the unit.
    data-orientation={orientation}
    data-compact={bare || undefined}
    style={mobile || bare || part === undefined ? undefined : { flex: `${part} 0 0px`, minHeight: minimum }}
    className={cn('widget-frame group/widget relative flex shrink-0', horizontal ? 'h-full items-center' : 'min-w-0 flex-col', bare && 'outline-none focus-visible:ring-2 focus-visible:ring-ring', bare && host.editing && 'touch-none', !bare && 'widget-framed rounded-xl border border-border bg-card', !bare && !isColumnWidget(entry.id) && 'overflow-hidden', tabbed && 'widget-stack', isDragging && 'opacity-40')}>
    {/* The whole card carries the frame, and the header lives INSIDE it, at
        the top, with no line separating it from the content. */}
    {!bare && <TileHeader
      zone={CARD_REVEAL}
      revealed={showTools}
      hides
      menu={menu}
      menuLabel={menuLabel}
      menuItems={menuItems}
      menuButton={!tabbed}
      onClose={tabbed ? undefined : () => host.onRemove(entry.id)}
      closeLabel={t('widgets.remove', { title: widget.title })}
      listens={columnAlone ? { 'data-column-bar': entry.id, ...columnBarHover(entry.id), ...columnFocus(entry.id) } : undefined}
      // A finger on a header lifts the card rather than scrolling, except where it slides a phone's page.
      className={cn('widget-header z-[1] cursor-move', (!mobile || host.editing) && 'touch-none', columnAlone ? cn('absolute inset-x-0 top-0', columnBarClasses(barShown)) : 'relative', tabbed && 'widget-tabbar')}
      style={{ height: TILE_HEADER_PX }}
    >
      {!tabbed && <div ref={setActivatorNodeRef} data-card-title="" tabIndex={-1} aria-keyshortcuts="M" onKeyDown={liftByKey}
        className="flex min-w-0 flex-1 items-center gap-1.5 rounded outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
        {columnAlone ? <ColumnAddButton actions={about?.actions} />
          : widget.icon && <span data-tile-picto="" className="flex shrink-0 text-muted-foreground"><Picto icon={widget.icon} className="size-4" /></span>}
        <TileTitle hidden={untitled || columnAlone}>{widget.title}</TileTitle>
        {!!count && <span data-tile-count="" className="shrink-0 text-xs tabular-nums text-muted-foreground">{count}</span>}
        <TileProblemMark about={about} onOpen={menu.openFromButton} />
      </div>}
      {tabbed && <TileTabStrip active={entry.id} aria-label={t('widgets.tabs')}
      onKeyDown={(e) => {
        if (host.dragging || e.defaultPrevented || !(e.target instanceof HTMLElement) || e.target.getAttribute('role') !== 'tab') return;
        const id = e.target.id.slice(4);
        if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) {
          e.preventDefault();
          setMenuTabId(id);
          menu.openFromAnchor(e.target);
          return;
        }
        if (moveKeyOf(e) === 'island') {
          listeners?.onKeyDown?.(e);
          return;
        }
        if (e.key === 'Delete') {
          e.preventDefault();
          const next = entry.id === id ? members.find((member) => member.id !== id)?.id : entry.id;
          const owner = e.target.ownerDocument;
          host.onRemove(id);
          owner.defaultView?.requestAnimationFrame(() => {
            const control = owner.getElementById(`tab-${next}`)
              ?? Array.from(owner.querySelectorAll<HTMLElement>('[data-widget-id]')).find((card) => card.dataset.widgetId === next)?.querySelector<HTMLElement>('[data-card-title]');
            control?.focus({ preventScroll: true });
          });
          return;
        }
        const next = tabForKey(members.map((member) => member.id), id, e.key);
        if (!next) return;
        e.preventDefault();
        host.onSelectTab(next);
        document.getElementById(`tab-${next}`)?.focus({ preventScroll: true });
      }}>
      {members.map((member) => <WidgetTab key={member.id} entry={member} selected={member.id === entry.id} panelId={`panel-${member.id}`} side={cursorSide(members, host.dragging, member.id)} count={counts[member.id] ?? null} attention={attentions[member.id] ?? null} about={abouts[member.id] ?? null} />)}
      <WidgetTabEnd entry={entry} members={members} />
      </TileTabStrip>}
    </TileHeader>}
    {/* Over the content, so a frame or a canvas inside it does not swallow the pointer. */}
    {headerHidden && !headerShown && <div data-widget-header-edge="" aria-hidden {...revealZone(CARD_REVEAL)} className="absolute inset-x-0 top-0 z-[24] h-3" />}
    {/* The header is away, what is wrong is not: pointed at, it brings the header back. */}
    {headerHidden && !headerShown && about && about.problems.length > 0 && <div {...revealZone(CARD_REVEAL)} className="absolute right-2 top-2 z-[25] rounded bg-card p-0.5">
      <TileProblemMark about={about} />
    </div>}
    {bare &&<TilePointerMenu menu={menu}>{menuItems}</TilePointerMenu>}
    {/* One panel per member, keyed, so a widget that publishes a count
        (`liveCount`) stays mounted behind the front tab and keeps it true;
        any other member is painted only in front. */}
    {(grouped ? members : [entry]).map((member) => {
      const front = member.id === entry.id;
      const painted = front ? widget : member.id !== entry.id && host.widget(member.id)?.liveCount ? host.widget(member.id) : undefined;
      return <div key={member.id} id={`panel-${member.id}`} role={tabbed ? 'tabpanel' : undefined} aria-labelledby={tabbed ? `tab-${member.id}` : undefined}
        // What an agent driving the screen may do here is said per card, whatever the page around it allows.
        {...computerAccess(accessOfWidget(member.id))}
        // `hidden` the class, not only the attribute: the attribute loses to `flex`.
        hidden={!front || undefined}
        className={front ? cn('widget-content flex', horizontal ? 'h-full items-center gap-0.5' : bare ? 'min-w-0 flex-col items-start' : 'min-h-0 min-w-0 flex-1 flex-col', tabbed && !isColumnWidget(member.id) && 'overflow-hidden', host.dragging && !bare && '[&_*]:!pointer-events-none pointer-events-none') : 'hidden'}>
        {painted && <WidgetSelfProvider value={selves.get(member.id) ?? null}><WidgetPictoContext.Provider value={bare ? painted.icon ?? null : null}>
          {painted.render({ editing: front && (host.editing || hintShown), className: mobile || bare ? undefined : 'h-full', handle: front ? inline ?? undefined : undefined, onReplace: (id) => host.onReplace(member.id, id), orientation, compact: bare })}
        </WidgetPictoContext.Provider></WidgetSelfProvider>}
      </div>;
    })}
    {/* The docking target covers the whole card (the surface the hand
        aims at), but the veil is drawn on the TAB BAR, at the top: that is
        where the dropped widget will appear. */}
    {!bare && <div ref={setDockRef} className="pointer-events-none absolute inset-0 z-20">
      {isOver && host.dragging && (
        <div className="absolute inset-x-0 top-0 flex h-9 items-center justify-center gap-2 rounded-t-xl border-2 border-primary bg-primary/25 px-3">
          <span className="truncate text-xs font-medium text-foreground">{t('widgets.dockHint')}</span>
        </div>
      )}
    </div>}
  </div>;
}
