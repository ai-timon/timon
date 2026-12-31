import { MAIN_AGENT_WIDGET_ID } from '@/lib/main-agent-card';
import { ADD_WIDGET_IDS } from './add-widget';
import { mergeLayout, moveWidget, inheritedPlacement, inheritedSource, type WidgetConstraints, type WidgetLayout } from './widget-layout';

/**
 * What a view looks like before anyone has touched it.
 *
 * A starter is a full placement and not just a rail: the shipped cockpit and
 * the shipped chat are an arrangement that was built by hand, then captured
 * (frameless cards, stacked tabs, shares of the free height). Reducing it to
 * `[rail, rank, height]` would have lost exactly what makes it look composed.
 *
 * Only VISIBLE cards belong here. Absence IS removal below, so a starter
 * table that listed every widget would put back on screen the ones the
 * arrangement deliberately leaves in the palette.
 *
 * Starters sharing a `group` open as one stack of tabs, the one marked
 * `activeTab` in front. The group also names the stack for the views stored
 * before one of its widgets existed: that widget joins the stack wherever
 * the person moved it (`joinedStarterStack`).
 */
type Starter = Omit<WidgetLayout, 'id' | 'removed'>;

const [ADD_WIDGET, ADD_WIDGET_2] = ADD_WIDGET_IDS as [string, string];

/**
 * The "Git" stack: one card, one tab per widget, Branches in front. A fresh
 * chat no longer opens on it; the views stored while it did still show it, and
 * this table is what they are read with (`storedStacks`). Each widget stays its
 * plugin's own (the packages `git`, `kanban` and `github-issues`): the stack is
 * an arrangement, not a merge, and any of them can be moved out or removed like
 * any widget. A widget added to this list later joins the stack as its last tab
 * on those views (`joinedStarterStack`); one whose plugin is off simply never
 * registers.
 */
const GIT_STACK = [
  'plugin:git:branches',
  'plugin:git:graph',
  'plugin:git:publish',
  'plugin:kanban:pull-requests',
  'plugin:kanban:landings',
  'plugin:github-issues:issues',
] as const;

const STORED_CHAT_STACKS: Readonly<Record<string, Starter>> = Object.fromEntries(GIT_STACK.map((id, i) => [id, {
  rail: 'chat.right.widget', rang: i, hauteur: 320, heightMode: 'fill', fillPercent: 66, group: 'stack:git', ...(i === 0 ? { activeTab: true } : {}),
} satisfies Starter]));

/**
 * A fresh install's arrangements, kept short on purpose: a few cards that say
 * what each view is for (the maintainer's layout of 31/12/2026).
 *
 * A card whose plugin is off on this install never registers, and its column
 * shares its height among the rest: the workstreams come with the `jobs`
 * plugin, which ships switched off, and take their place above the recent
 * missions once it is on, for as long as nobody arranged the cockpit.
 */
const STARTERS: Record<string, Record<string, Starter>> = {
  '/': {
    [MAIN_AGENT_WIDGET_ID]: { rail: 'gauche', rang: 0, hauteur: 520, heightMode: 'fill', borderless: true, transparent: true },
    'plugin:jobs:workstreams': { rail: 'centre', rang: 0, hauteur: 420, heightMode: 'fill', fillPercent: 60, borderless: true, transparent: true },
    'plugin:@timon/missions:recent': { rail: 'centre', rang: 1, hauteur: 300, heightMode: 'fill', fillPercent: 40, borderless: true, transparent: true },
    // The clock keeps its own height; the two others weigh what makes it that
    // height in the grid too (`heightOf`, `cockpit-bento.ts`).
    'plugin:@timon/ui-layout:clock': { rail: 'droite', rang: 0, hauteur: 140, borderless: true, transparent: true },
    'plugin:@timon/agents:notifications': { rail: 'droite', rang: 1, hauteur: 520, heightMode: 'fill', fillPercent: 42, borderless: true, transparent: true },
    'plugin:kanban:tasks': { rail: 'droite', rang: 2, hauteur: 400, heightMode: 'fill', fillPercent: 42, borderless: true, transparent: true },
  },
  // The agents canvas starts bare: one "Your widget here" at the foot of
  // each column, at its own height (`widget-zone.tsx`, `docked`).
  '/agents': {
    [ADD_WIDGET]: { rail: 'agents.left.widget', rang: 0, hauteur: 160 },
    [ADD_WIDGET_2]: { rail: 'agents.right.widget', rang: 0, hauteur: 160 },
  },
  // A project's chat: its missions on the left; on the right one card, its
  // files and its TO DO as two tabs. With one of the two plugins off, the
  // other shows as a lone card. Git, Docker and MCP wait in the widget window.
  '/chat': {
    'plugin:@timon/missions:Missions': { rail: 'chat.left.widget', rang: 0, hauteur: 300, heightMode: 'fill' },
    'plugin:files-widget:Files': { rail: 'chat.right.widget', rang: 0, hauteur: 300, heightMode: 'fill', group: 'stack:project', activeTab: true },
    'plugin:kanban:project-todo': { rail: 'chat.right.widget', rang: 1, hauteur: 300, heightMode: 'fill', group: 'stack:project' },
  },
};

/**
 * What a view shows, given what is known of its stored placement.
 *
 * `known` is the whole point: `raw === null` says "nothing stored" AND "not
 * read yet", and the two call for opposite paintings. Serving the STARTERS
 * before the scope has answered shows an arrangement that belongs to nobody
 * — factory cards, at factory heights — and replaces it a second later with
 * the user's own. An empty board for the length of one read is the honest
 * state: nothing is known, so nothing is claimed.
 */
export function workspaceWidgets(
  raw: unknown,
  known: boolean,
  constraints: readonly WidgetConstraints[],
  view: string,
  chatZonesMounted = false,
): WidgetLayout[] {
  return known ? mergeWorkspaceWidgets(raw, constraints, view, chatZonesMounted) : [];
}

const CHAT_VIEW = '/chat';
const CHAT_ZONES = ['chat.left.widget', 'chat.right.widget'];

/** A chat column, or one of its tabs (`<column>#<suffix>`, `chat-columns.ts`). */
export function isChatZone(zone: unknown): boolean {
  return typeof zone === 'string' && CHAT_ZONES.some((z) => zone === z || zone.startsWith(`${z}#`));
}

/**
 * Where the chat's cards start on a view that is not `/chat`, once a chat is
 * open there (ISLAND-WORKSPACE.md §7, Q14): the places of `/chat`, then the
 * view's own. Nothing is borrowed from `/chat`'s row — the host keeps one
 * source of layout — and only while a chat zone is mounted, or the first
 * gesture on a view without a chat would write chat places into its row.
 */
function chatStartersFor(view: string, chatZonesMounted: boolean): Record<string, Starter> {
  return chatZonesMounted && view !== CHAT_VIEW ? STARTERS[CHAT_VIEW] ?? {} : {};
}

/**
 * The stacks a stored row may hold without its view starting on them any more.
 * Only these take newcomers in: a stack the starters make today is no reason to
 * add a tab to one the person built around the same widget.
 */
function storedStacks(view: string, chatZonesMounted: boolean): Readonly<Record<string, Starter>> {
  return chatZonesMounted || view === CHAT_VIEW ? STORED_CHAT_STACKS : {};
}

/**
 * The row already laid a chat out: it shows a card in one of its columns, or
 * holds one taken out of there. A removed card in the column it registers for
 * says nothing: that is where every card the view never placed is stored. Such
 * a row is the person's, and takes no card the starters gained since.
 */
function hasLaidOutChat(raw: readonly unknown[], byId: ReadonlyMap<string, WidgetConstraints>): boolean {
  return raw.some((item) => {
    const { id, rail, removed } = (item ?? {}) as Partial<WidgetLayout>;
    return isChatZone(rail) && (removed !== true || (id !== undefined && byId.has(id) && byId.get(id)!.defaultZone !== rail));
  });
}

/**
 * Brings back a side column that was emptied: the widgets it starts with that
 * are nowhere on the view, as they were laid out there. One the person moved
 * elsewhere stays where they put it. With none left to bring back, "Your widget
 * here" holds the column, ready to be filled.
 */
export function rebuildColumn(
  layout: WidgetLayout[],
  view: string,
  zone: string,
  chatZonesMounted: boolean,
  shown: (id: string) => boolean = () => true,
): WidgetLayout[] {
  const starters: Record<string, Starter> = { ...chatStartersFor(view, chatZonesMounted), ...STARTERS[view] };
  const missing = layout
    .filter((w) => w.removed && starters[w.id]?.rail === zone && shown(w.id))
    .sort((a, b) => starters[a.id]!.rang - starters[b.id]!.rang);
  if (missing.length > 0) {
    const placed = missing.reduce((l, w) => moveWidget(l, w.id, zone, null), layout);
    const back = new Set(missing.map((w) => w.id));
    return placed.map((w) => (back.has(w.id) ? { ...w, ...starters[w.id], rang: w.rang, hauteur: Math.max(w.hauteur, starters[w.id]!.hauteur) } : w));
  }
  const holders = layout.filter((w) => ADD_WIDGET_IDS.includes(w.id));
  const holder = holders.find((w) => w.removed) ?? holders[0];
  return holder ? moveWidget(layout, holder.id, zone, null) : layout;
}

/**
 * A stored card the chat's places apply to: taken out without ever having
 * been in a chat column of this view — the default of a card the view did not
 * place. One the user removed FROM a chat column keeps that column as its
 * rail, and stays out.
 */
function reseedFromChat(item: unknown, chatStarters: Record<string, Starter>): unknown {
  if (typeof item !== 'object' || item === null) return item;
  const entry = item as Partial<WidgetLayout>;
  const starter = typeof entry.id === 'string' ? chatStarters[entry.id] : undefined;
  if (!starter || entry.removed !== true || isChatZone(entry.rail)) return item;
  const { removed: _removed, ...rest } = entry;
  return { ...rest, ...starter };
}

/**
 * The places handed down by former ids (`formerIds`), one per heir.
 *
 * A card split into several widgets hands its place to each of them: they
 * open as ONE stack where the card stood, at its height, rather than as cards
 * piled on the same rank. The stack is the card's own when it was a tab of
 * one (its siblings keep it), else the group the starters give the heirs,
 * else a group named after the card. Only one heir is in front: the first,
 * or none when the card was a background tab of its stack.
 */
function inheritedPlaces(
  raw: unknown,
  fresh: readonly WidgetLayout[],
  byId: ReadonlyMap<string, WidgetConstraints>,
  templates: Readonly<Record<string, Starter>>,
): Map<string, WidgetLayout> {
  const bySource = new Map<string, WidgetLayout[]>();
  for (const widget of fresh) {
    const hit = inheritedSource(raw, byId.get(widget.id)?.formerIds ?? [], widget.id);
    if (!hit) continue;
    const heirs = bySource.get(hit.from) ?? [];
    heirs.push(hit.entry);
    bySource.set(hit.from, heirs);
  }
  const places = new Map<string, WidgetLayout>();
  for (const [from, heirs] of bySource) {
    if (heirs.length === 1) { places.set(heirs[0]!.id, heirs[0]!); continue; }
    const order = (w: WidgetLayout) => templates[w.id]?.rang ?? Number.MAX_SAFE_INTEGER;
    heirs.sort((a, b) => order(a) - order(b));
    const source = heirs[0]!;
    const group = source.group ?? templates[source.id]?.group ?? `stack:${encodeURIComponent(from)}:1`;
    const front = source.group ? source.activeTab === true : true;
    heirs.forEach((heir, i) => {
      const { activeTab: _activeTab, ...rest } = heir;
      places.set(heir.id, { ...rest, group, ...(i === 0 && front ? { activeTab: true } : {}) });
    });
  }
  return places;
}

/**
 * A widget the stored row never named, whose starter puts it in a stack that
 * the row already shows (a sibling placed in a stack): it joins that stack as
 * a background tab, at its end, wherever the person moved it. A sibling taken
 * out of every stack is the person's choice of a lone card, and makes no new
 * stack around it.
 */
function joinedStarterStack(
  widget: WidgetLayout,
  templates: Readonly<Record<string, Starter>>,
  placed: readonly WidgetLayout[],
): WidgetLayout | null {
  const group = templates[widget.id]?.group;
  if (!group) return null;
  const siblings = new Set(Object.entries(templates).filter(([id, s]) => id !== widget.id && s.group === group).map(([id]) => id));
  const anchor = placed.find((w) => siblings.has(w.id) && !w.removed && w.group);
  if (!anchor) return null;
  const members = placed.filter((w) => !w.removed && w.rail === anchor.rail && w.group === anchor.group);
  const last = Math.max(...members.map((w) => w.rang));
  return {
    ...widget,
    rail: anchor.rail,
    group: anchor.group,
    rang: last + 0.5,
    hauteur: anchor.hauteur,
    ...(anchor.heightMode ? { heightMode: anchor.heightMode } : {}),
    ...(anchor.fillPercent !== undefined ? { fillPercent: anchor.fillPercent } : {}),
  };
}

/**
 * Existing placements win. New registrations remain available in the palette,
 * except a widget `placedByDefault`: it was on screen before it was a widget
 * (the top bar's bell), so it lands in its zone on every view that has not
 * placed or removed it yet — stored layout or not, starter or not. A widget
 * renamed since takes over the place its former id had; several widgets split
 * out of one card take it over together, as a stack. A widget its starter
 * stacks with others joins that stack when the stored row already shows it.
 */
export function mergeWorkspaceWidgets(
  raw: unknown,
  constraints: readonly WidgetConstraints[],
  view: string,
  chatZonesMounted = false,
): WidgetLayout[] {
  const byId = new Map(constraints.map(c => [c.id, c]));
  const chatStarters = Array.isArray(raw) && hasLaidOutChat(raw, byId) ? {} : chatStartersFor(view, chatZonesMounted);
  if (Array.isArray(raw) && Object.keys(chatStarters).length > 0) raw = raw.map((item) => reseedFromChat(item, chatStarters));
  const existing = Array.isArray(raw);
  const known = new Set(existing ? (raw as unknown[]).map(item => (item as { id?: unknown } | null)?.id) : []);
  const starters = STARTERS[view] ?? {};
  const templates = storedStacks(view, chatZonesMounted);
  const fresh = mergeLayout(null, constraints).filter(widget => !known.has(widget.id));
  const heirs = inheritedPlaces(raw, fresh, byId, templates);
  // What the row shows, before the newcomers: its own places, read back
  // through the registry, then the places just handed down.
  const shown = existing
    ? [...[...known].flatMap((id) => (typeof id === 'string' ? [inheritedPlacement(raw, [id], id)] : [])).filter((w): w is WidgetLayout => w !== null), ...heirs.values()]
    : [];
  const additions = fresh.map(widget => {
    const inherited = heirs.get(widget.id);
    if (inherited) return inherited;
    const joined = existing ? joinedStarterStack(widget, templates, shown) : null;
    if (joined) return joined;
    const initial = (!existing ? starters[widget.id] : undefined) ?? chatStarters[widget.id];
    const constraint = byId.get(widget.id);
    if (!initial) return constraint?.placedByDefault ? widget : { ...widget, removed: true };
    return { ...widget, ...initial, hauteur: Math.max(initial.hauteur, constraint?.minHeight ?? 0) };
  });
  return mergeLayout(existing ? [...(raw as unknown[]), ...additions] : additions, constraints);
}
