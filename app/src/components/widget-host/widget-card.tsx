'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useDraggable, useDroppable } from '@dnd-kit/core';
import { accessOfWidget, computerAccess } from '@/lib/computer-access';
import { revealZone, useIslandReveal, useIslandRevealed } from '@/components/islands/island-reveal';
import { Picto } from '@/components/picto';
import { TileProblemMark } from '@/components/tile-header/tile-about';
import { TILE_HEADER_PX, TileHandle, TileHeader, TileTitle } from '@/components/tile-header/tile-header';
import { TileMenuButton, TilePointerMenu, useTileMenu } from '@/components/tile-header/tile-menu';
import { cn } from '@/lib/utils';
import { useMobile } from '@/hooks/use-mobile';
import { t } from '@/lib/i18n';
import { isAddWidgetPlaceholder } from './add-widget';
import { ColumnAddButton, columnBarClasses, columnFocus, columnHover, useColumnBarHost, useColumnBarShown } from './column-bar';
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
function WidgetTab({ entry, selected, onSelect, panelId, side, count, attention: waiting, about }: { entry: WidgetLayout; selected: boolean; onSelect: () => void; panelId: string; side: 'avant' | 'apres' | null; count: number | null; attention: string | null; about: WidgetAbout | null }) {
  const host = useWidgetHost();
  // What is wrong is said with what waits: a tab has one name and one tooltip.
  const attention = [waiting, ...about?.problems ?? []].filter(Boolean).join(' · ') || null;
  const widget = host.widget(entry.id);
  // A short name on the tab, the full one in the tooltip and for a screen reader.
  const short = widget?.tabTitle && widget.tabTitle !== widget.title ? widget.tabTitle : null;
  const { listeners, setNodeRef, isDragging } = useDraggable({ id: entry.id });
  const { setNodeRef: setDropRef, isOver } = useDroppable({ id: `tab:${entry.id}`, disabled: !host.editing || host.dragging === entry.id });
  const mobile = useMobile();
  const cursor = isOver && side !== null && host.dragging !== entry.id ? side : null;
  // Only the pointer lifts a tab: dnd-kit's attributes and keyboard listener
  // would turn Enter and Space on a tab into a drag. A tab keeps its tab
  // semantics; the stack's grip carries the keyboard drag.
  return <button ref={(node) => { setNodeRef(node); setDropRef(node); }} type="button"
    onPointerDown={(e) => { if (!fingerSlides(e, mobile, host.editing)) (listeners?.onPointerDown as React.PointerEventHandler<HTMLButtonElement> | undefined)?.(e); }}
    role="tab" id={`tab-${entry.id}`} aria-controls={panelId} aria-selected={selected}
    tabIndex={selected ? 0 : -1} onClick={onSelect}
    // The full name and what waits in it, for the tooltip and a screen reader;
    // a plain tab keeps its own text as its name.
    title={short || attention ? [short ? widget?.title : null, attention].filter(Boolean).join(' · ') : undefined}
    aria-label={(short || attention) && widget ? [[widget.title, count || null].filter(Boolean).join(' '), attention].filter(Boolean).join(' · ') : undefined}
    // Five French tabs fit a 300 px rail. Past that (a count of two digits, a
    // wider system font), the strip goes tight (`fitTabs`), then the tabs
    // shrink and truncate their title, keeping the count, before it scrolls.
    className={cn('widget-tab relative flex h-7 min-w-10 shrink items-center justify-center gap-1 rounded-md px-[5px] text-[11.5px] font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring', selected ? 'bg-field-page text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground', isDragging && 'opacity-40')}>
    {/* A line BETWEEN two tabs, not a highlighted tab: highlighting the
        target shows what is hovered, which still leaves you guessing on which
        side the tab will fall. The side is the one `insertionSide` will decide
        on drop; same function, so the line cannot lie. */}
    {cursor && <span aria-hidden data-cursor={cursor} className={cn('pointer-events-none absolute inset-y-0.5 z-10 w-[3px] rounded-full bg-primary shadow-[0_0_8px_hsl(var(--primary)/0.7)]', cursor === 'avant' ? '-left-[2px]' : '-right-[2px]')} />}
    {/* Gone first when the strip runs out of room (`data-tight`). */}
    {widget?.icon && <span data-tab-picto="" className="flex shrink-0"><Picto icon={widget.icon} className="size-3.5" /></span>}
    <span data-tab-title="" className="min-w-0 max-w-40 truncate">{short ?? widget?.title}</span>
    {!!count && <span data-tab-count="" className="shrink-0 tabular-nums text-muted-foreground">{count}</span>}
    <TileProblemMark about={about} />
    {waiting && <span aria-hidden data-tab-attention="" className="size-1.5 shrink-0 rounded-full bg-warning" />}
  </button>;
}

/** The free space after the tab group: the target that puts a widget at the
 *  END of the stack. A tab only orders around itself, and a widget from
 *  elsewhere lands before it; without this target, the last place was out of
 *  reach. Outside the tablist, `min-w-6` keeps it visible even when the tabs
 *  overflow. */
function WidgetTabEnd({ entry, members }: { entry: WidgetLayout; members: WidgetLayout[] }) {
  const host = useWidgetHost();
  const { setNodeRef, isOver } = useDroppable({ id: `tab-end:${entry.id}`, disabled: !host.editing });
  // Already last: the drop changes nothing, the line must promise nothing.
  const cursor = isOver && !!host.dragging && members[members.length - 1]?.id !== host.dragging;
  return <div ref={setNodeRef} aria-hidden className="relative h-8 min-w-1 flex-1 self-center">
    {cursor && <span className="pointer-events-none absolute inset-y-0.5 left-0 z-10 w-[3px] rounded-full bg-primary shadow-[0_0_8px_hsl(var(--primary)/0.7)]" />}
  </div>;
}

/**
 * Tightens a stack's tab strip (`data-tight`, smaller padding and type) only
 * when a title would otherwise be cut: measured, since what fits depends on
 * the language, the counts and the system's font. Reset first so a strip that
 * grew wider goes back to its roomy form.
 */
export function fitTabs(list: HTMLElement): void {
  delete list.dataset.tight;
  const cut = Array.from(list.querySelectorAll<HTMLElement>('[data-tab-title]')).some((title) => title.scrollWidth > title.clientWidth);
  if (cut) list.dataset.tight = '';
}

/** What a press may never lift the card from: the controls inside the title
 *  bar keep their own click, and a tab lifts itself. */
const INTERACTIVE = 'button, a[href], input, textarea, select, label, summary, [role="button"], [role="tab"], [role="menuitem"], [role="slider"], [contenteditable=""], [contenteditable="true"], [data-no-drag]';

/** How long the pointer rests on a bare form before its handle and its menu show. */
export const DRAG_HINT_DELAY = 2000;

/** The tab strip is a raised pill: it needs more height than a title. */
const STACK_HEADER_PX = 40;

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
 * for a stack) and the row of its own under it, the whole of a bare form —
 * never a control.
 */
export function isOnTitleHandle(
  frame: HTMLElement, target: Element, shape: { bare: boolean; tabbed: boolean }, includeTabs = false,
): boolean {
  if (!isOwn(frame, target)) return false;
  // A stack's tabs ARE its titles: they take the right click. They are left
  // out of the press only, since each lifts itself.
  const tab = shape.tabbed && includeTabs ? target.closest('.widget-tabbar [role="tab"]') : null;
  if (tab && frame.contains(tab)) return true;
  const control = target.closest(INTERACTIVE);
  if (control && frame.contains(control)) return false;
  if (shape.bare || target.closest('.widget-header')) return true;
  return !shape.tabbed && isInOwnHeader(frame, target);
}

/** A stack has a tab strip and a single visible body. Tabs themselves remain
 * drag sources so they can be detached, reordered or docked into another stack.
 *
 * A card wears the header every tile has (`tile-header.tsx`): its picto and
 * its title, or its tabs, then the handle, the menu and the close button,
 * which show with the pointer on it. The widget says neither its title nor its
 * count again; what is left of its own header, its buttons, is a row under it.
 *
 * There is no layout mode: a card is lifted by its header at any time, and the
 * menu also opens by a right click there. Heights are the zone's business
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
 * no header, no docking — a stack of tabs has no room on a 36px line. The
 * handle and the menu come next to the widget's flat form, once the pointer
 * has rested on it (`DRAG_HINT_DELAY`).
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
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, isDragging } = useDraggable({ id: tabbed ? `frame:${entry.id}` : entry.id });
  const menu = useTileMenu();
  const { setNodeRef: setDockRef, isOver } = useDroppable({ id: `dock:${entry.id}`, disabled: bare || !host.editing || host.dragging === entry.id });
  const mobile = useMobile();
  const tablist = useRef<HTMLDivElement>(null);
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
  // A bare form has no header: its handle and its menu wait for the pointer to rest on it.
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
  // The scrollbar is hidden, so a mouse without a horizontal wheel needs its
  // vertical wheel translated. Non-passive listener (React's onWheel is passive,
  // it cannot preventDefault), and only while the strip can still move that
  // way: at either end the page keeps its scroll.
  useEffect(() => {
    const el = tablist.current;
    if (!tabbed || !el) return;
    const onWheel = (e: WheelEvent) => {
      if (el.scrollWidth <= el.clientWidth + 1 || Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return;
      const delta = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? el.clientWidth : 1);
      const max = el.scrollWidth - el.clientWidth;
      if ((delta < 0 && el.scrollLeft <= 0) || (delta > 0 && el.scrollLeft >= max - 1)) return;
      e.preventDefault();
      el.scrollLeft = Math.min(max, Math.max(0, el.scrollLeft + delta));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => { el.removeEventListener('wheel', onWheel); };
  }, [tabbed, memberKey]);
  // The strip's width follows the card's, not its own content: observing the
  // tab bar cannot loop on the change `fitTabs` makes.
  const badgesKey = members.map(({ id }) => `${counts[id] ?? ''}:${attentions[id] ? 'dot' : ''}:${abouts[id]?.problems.length ? 'mark' : ''}`).join('|');
  useLayoutEffect(() => {
    const el = tablist.current;
    const bar = el?.parentElement;
    if (!tabbed || !el || !bar) return;
    fitTabs(el);
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => fitTabs(el));
    observer.observe(bar);
    return () => observer.disconnect();
  }, [tabbed, memberKey, badgesKey]);
  // Brings the selected tab back into view, keyboard included. Done by hand on
  // the strip: `scrollIntoView` would also scroll the page to a card below the
  // fold when it mounts.
  useEffect(() => {
    const el = tablist.current;
    const tab = el?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]');
    if (!el || !tab) return;
    const box = el.getBoundingClientRect();
    const rect = tab.getBoundingClientRect();
    const left = rect.left - box.left + el.scrollLeft;
    const right = left + rect.width;
    if (left < el.scrollLeft) el.scrollLeft = left;
    else if (right > el.scrollLeft + el.clientWidth) el.scrollLeft = right - el.clientWidth;
  }, [entry.id, memberKey]);
  if (!widget) return null;
  const minimum = Math.max(...members.map((member) => host.widget(member.id)?.minHeight ?? 0)) + (tabbed ? 46 : 0);
  const shape = { bare, tabbed };
  const onTitle = (e: { target: EventTarget | null }, includeTabs = false) =>
    !!frame.current && e.target instanceof Element && isOnTitleHandle(frame.current, e.target, shape, includeTabs);
  const headerShown = headerHidden && (revealed || menu.open || host.dragging !== null || host.paletteOpen);
  const menuLabel = t('widgets.settingsFor', { title: widget.title });
  const about = abouts[entry.id] ?? null;
  const menuItems = <WidgetMenuItems entry={entry} grouped={grouped} bare={bare} headerHidden={headerHidden} about={about} extra={menus[entry.id] ?? undefined} />;
  const showTools = bare ? hintShown || menu.open || host.paletteOpen : columnAlone ? barShown : revealed || host.paletteOpen;
  // The keyboard lifts the card by its handle, a real button.
  const handle = <TileHandle revealed={showTools} title={t('cockpit.board.move', { title: widget.title })} keyboard={{ ref: setActivatorNodeRef, props: { ...attributes, ...listeners } }} />;
  // On a bare form the handle leads and the menu follows, in a box as tall as the line.
  const inline = bare && showTools ? <span className="flex shrink-0 items-center self-center"><TileMenuButton menu={menu} label={menuLabel}>{menuItems}</TileMenuButton></span> : null;
  const leadingGrip = bare && showTools ? <span className="flex shrink-0 items-center self-center">{handle}</span> : null;
  const count = counts[entry.id] ?? null;
  return <div ref={(node) => { setNodeRef(node); frame.current = node; }}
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
        const tab = (e.target as Element).closest<HTMLElement>('[role="tab"]');
        const id = tab?.id.startsWith('tab-') ? tab.id.slice(4) : null;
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
    className={cn('widget-frame group/widget relative flex shrink-0', horizontal ? 'h-full items-center' : 'min-w-0 flex-col', !bare && 'widget-framed rounded-xl border border-border bg-card', !bare && !isColumnWidget(entry.id) && 'overflow-hidden', tabbed && 'widget-stack', isDragging && 'opacity-40')}>
    {/* The whole card carries the frame, and the header lives INSIDE it, at
        the top, with no line separating it from the content. */}
    {!bare && <TileHeader
      zone={CARD_REVEAL}
      revealed={showTools}
      hides
      menu={menu}
      menuLabel={menuLabel}
      menuItems={menuItems}
      handle={handle}
      onClose={() => host.onRemove(entry.id)}
      closeLabel={t('widgets.remove', { title: widget.title })}
      // A stack has no room to spare: at 300 px, five tabs keep their whole title only with the controls close together.
      listens={columnAlone ? { 'data-column-bar': entry.id, ...columnHover(entry.id), ...columnFocus(entry.id) } : undefined}
      className={cn('widget-header z-[1] cursor-grab active:cursor-grabbing', columnAlone ? cn('absolute inset-x-0 top-0', columnBarClasses(barShown)) : 'relative', tabbed &&'widget-tabbar mb-1.5 gap-0 px-1 pt-1.5 [&>[data-tile-controls]]:gap-0')}
      style={{ height: tabbed ? STACK_HEADER_PX : TILE_HEADER_PX }}
    >
      {!tabbed && <div className="flex min-w-0 flex-1 items-center gap-1.5">
        {columnAlone ? <ColumnAddButton actions={about?.actions} />
          : widget.icon && <span data-tile-picto="" className="flex shrink-0 text-muted-foreground"><Picto icon={widget.icon} className="size-4" /></span>}
        <TileTitle hidden={untitled || columnAlone}>{widget.title}</TileTitle>
        {!!count && <span data-tile-count="" className="shrink-0 text-xs tabular-nums text-muted-foreground">{count}</span>}
        <TileProblemMark about={about} onOpen={menu.openFromButton} />
      </div>}
      {tabbed && <><div ref={tablist} role="tablist" aria-label={t('widgets.tabs')} className="widget-tablist flex min-w-0 items-center overflow-x-auto rounded-lg bg-muted p-[3px]"
      onKeyDown={(e) => {
        if (host.dragging) return;
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
        e.preventDefault();
        const index = members.findIndex((w) => w.id === entry.id);
        const next = e.key === 'Home' ? 0 : e.key === 'End' ? members.length - 1 : (index + (e.key === 'ArrowRight' ? 1 : -1) + members.length) % members.length;
        host.onSelectTab(members[next]!.id);
        document.getElementById(`tab-${members[next]!.id}`)?.focus();
      }}>
      {members.map((member) => <WidgetTab key={member.id} entry={member} selected={member.id === entry.id} onSelect={() => host.onSelectTab(member.id)} panelId={`panel-${member.id}`} side={cursorSide(members, host.dragging, member.id)} count={counts[member.id] ?? null} attention={attentions[member.id] ?? null} about={abouts[member.id] ?? null} />)}
    </div><WidgetTabEnd entry={entry} members={members} /></>}
    </TileHeader>}
    {/* Over the content, so a frame or a canvas inside it does not swallow the pointer. */}
    {headerHidden && !headerShown && <div data-widget-header-edge="" aria-hidden {...revealZone(CARD_REVEAL)} className="absolute inset-x-0 top-0 z-[24] h-3" />}
    {/* The header is away, what is wrong is not: pointed at, it brings the header back. */}
    {headerHidden && !headerShown && about && about.problems.length > 0 && <div {...revealZone(CARD_REVEAL)} className="absolute right-2 top-2 z-[25] rounded bg-card p-0.5">
      <TileProblemMark about={about} />
    </div>}
    {leadingGrip}
    {bare && <TilePointerMenu menu={menu}>{menuItems}</TilePointerMenu>}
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
