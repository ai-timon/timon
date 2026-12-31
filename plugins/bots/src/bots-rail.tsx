/**
 * The rail of bots: the main agent on top, then the project-less bots grouped
 * by team, then the agents of each project under its name, and at the foot
 * one bar holding the search, "New bot", "New team" and what plugins add
 * there (`bots.rail.action`, "Import").
 *
 * A click selects the bot whose chat is shown. The "…" of a row, or a right
 * click on it, opens the bot's menu: its team, its place in the list, then
 * what plugins add (`agent.menu.item`, "Export"). Teams are for project-less
 * bots: a project agent is neither moved into one nor out.
 *
 * Bots are put in order inside their section, by dragging or from the menu,
 * and can be taken off the list (`use-tims-list.ts`): a matter of display kept
 * per account, which never touches the agent. The ones taken off wait at the
 * end of the list, where one click puts them back.
 */
import { createElement, Fragment, useEffect, useRef, useState, type DragEvent, type MouseEvent, type ReactElement, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowDown, ArrowUp, Check, ChevronDown, ChevronLeft, ChevronRight, Eye, EyeOff, Folder, MoreHorizontal, Pencil, Plus, Search, Trash2, UserMinus,
  UsersRound, X,
} from 'lucide-react';
import {
  cn, compareText, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger,
  Tooltip, TooltipContent, TooltipProvider, TooltipTrigger,
} from '@timon/ui';
import {
  accentVars, ActiveAgentAvatar, AgentAvatar, agentIdentity, agentLabel, AgentMenuSlot, autoColor, gapAt, isIconUrl, Link, machineLocalStorage,
  MENU_DIMMED, openAgentEditor, placePinned, SlotRegion, toast, useSlotEntries, type ActiveState,
} from '@timon/system';
import { Scope } from './scope.js';
import { t } from './strings.js';
import { addMember, removeMember } from './teams-api.js';
import { TeamDialog, removeTeam, type TeamEditing } from './teams-menu.js';
import { NO_TEAM, mainBotOf, type Bot, type BotProject, type Team } from './types.js';
import { hideTim, reorderTims, showTim, useTimsList } from './use-tims-list.js';

/** Entries plugins add to the menu of an agent. */
const AGENT_MENU_SLOT = 'agent.menu.item';

/** A section of the rail: a team, the team-less bots, or a project. */
export type BotGroup = { key: string; team: Team | null; project: BotProject | null; bots: Bot[] };

/** Key prefix of a project's section, next to the team ids and `NO_TEAM`. */
export const PROJECT_GROUP = 'project:';

/** The name a project's section shows: its name, else its slug. */
export function projectLabel(project: BotProject): string {
  return project.name?.trim() || project.slug;
}

/** Bots nobody put in order are listed by the names people read. */
const byLabel = (a: Bot, b: Bot): number => compareText(agentLabel(a), agentLabel(b)) || compareText(a.name, b.name);

/**
 * The project-less bots first — teams (alphabetical), then the team-less
 * ones — and the projects after them (alphabetical by name): this view is
 * first that of the person who never creates a project, and their bots must
 * not sink under the agents of projects. A project only shows when it has an
 * agent here: unlike a team, it is not a place to move bots into. The main
 * agent is pinned above every group by the rail itself, never inside one.
 *
 * `order` is the account's own (`use-tims-list.ts`): it sorts the bots inside
 * each group, never the groups. A bot it does not name comes after those it
 * does, by label, so a new one shows at the end of its section.
 */
export function groupBots(bots: Bot[], teams: Team[], projects: readonly BotProject[] = [], order: readonly string[] = []): BotGroup[] {
  const ranks = new Map(order.map((name, rank) => [name, rank]));
  const rankOf = (bot: Bot): number => ranks.get(bot.name) ?? ranks.size;
  const byOrder = (a: Bot, b: Bot): number => rankOf(a) - rankOf(b) || byLabel(a, b);
  const byTeam = new Map<string, Bot[]>();
  const byProject = new Map<string, Bot[]>();
  const main = mainBotOf(bots);
  for (const bot of bots) {
    if (bot.name === main) continue;
    if (bot.project) {
      // Slugs are compared without case, as agent names are.
      const slug = bot.project.toLowerCase();
      const list = byProject.get(slug);
      if (list) list.push(bot); else byProject.set(slug, [bot]);
      continue;
    }
    const key = bot.team ?? NO_TEAM;
    const list = byTeam.get(key);
    if (list) list.push(bot); else byTeam.set(key, [bot]);
  }
  const sorted = [...teams].sort((a, b) => compareText(a.name, b.name));
  const groups: BotGroup[] = sorted.map((team) => ({
    key: team.id,
    team,
    project: null,
    bots: (byTeam.get(team.id) ?? []).sort(byOrder),
  }));
  // A team a bot points to but the viewer cannot see (scoped list, or a team
  // deleted between two reads) must not swallow that bot: it falls back into
  // the team-less section rather than disappearing from the rail.
  const known = new Set(sorted.map((team) => team.id));
  const loose = [...byTeam.entries()]
    .filter(([key]) => key === NO_TEAM || !known.has(key))
    .flatMap(([, list]) => list)
    .sort(byOrder);
  if (loose.length > 0) groups.push({ key: NO_TEAM, team: null, project: null, bots: loose });
  // A project the list does not know (deleted, or not readable) still groups
  // its agents, under its slug.
  const knownProjects = new Map(projects.map((project) => [project.slug.toLowerCase(), project]));
  const projectGroups = [...byProject.entries()]
    .map(([slug, list]) => ({ slug, list, project: knownProjects.get(slug) ?? { slug: list[0]?.project ?? slug } }))
    .sort((a, b) => compareText(projectLabel(a.project), projectLabel(b.project)))
    .map(({ slug, list, project }): BotGroup => ({
      key: `${PROJECT_GROUP}${slug}`,
      team: null,
      project,
      bots: list.sort(byOrder),
    }));
  return [...groups, ...projectGroups];
}

const fold = (s: string): string => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Whether a bot answers the search: its name, its identifier or its role, case and accents ignored. */
export function botMatches(bot: Bot, query: string): boolean {
  const q = fold(query.trim());
  if (q.length === 0) return true;
  return fold(agentLabel(bot)).includes(q) || fold(bot.name).includes(q) || fold(bot.role ?? '').includes(q);
}

/**
 * The groups the rail shows for a search: the bots that answer it, under
 * their team or project. A project whose name answers keeps all its agents.
 * While searching, a group with no match is dropped; without a search an
 * empty team stays, as the place to move bots into.
 */
export function visibleGroups(groups: readonly BotGroup[], query: string): BotGroup[] {
  const q = fold(query.trim());
  if (q.length === 0) return [...groups];
  return groups
    .map((group) => {
      const named = group.project
        && (fold(projectLabel(group.project)).includes(q) || fold(group.project.slug).includes(q));
      return named ? group : { ...group, bots: group.bots.filter((bot) => botMatches(bot, query)) };
    })
    .filter((group) => group.bots.length > 0);
}

/** Look of the foot bar's tooltips; a plugin's button in `bots.rail.action` copies it. */
export const RAIL_TIP = 'rounded-md bg-popover px-2 py-1 text-[11.5px] font-medium text-popover-foreground shadow-elev-2';

/** A foot bar control with its name in a tooltip (the icon alone says little). */
function RailTip({ label, children }: { label: string; children: ReactElement }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side="top" sideOffset={6} className={RAIL_TIP}>{label}</TooltipContent>
    </Tooltip>
  );
}

const ICON_BUTTON = 'grid size-8 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-background hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

/** Drag type of a bot row: only the rail's own sections accept it. */
export const BOT_DRAG_TYPE = 'application/x-timon-bot';

/** Where a dragged row would land in a section, and where its line is drawn (null: no other row to draw it against). */
type Gap = { index: number; at: number | null };

/** The gap of a section the pointer means, among the rows other than the dragged one. */
function gapIn(section: HTMLElement, dragged: string, pointer: number): Gap | null {
  const list = section.querySelector<HTMLElement>('[data-bot-list]');
  if (!list) return null;
  const rows = Array.from(list.querySelectorAll<HTMLElement>('[data-bot-row]'))
    .filter((row) => row.dataset.botRow !== dragged)
    .map((row) => row.getBoundingClientRect());
  const index = gapAt(rows.map((row) => row.top + row.height / 2), pointer);
  const before = rows[index - 1];
  const after = rows[index];
  const at = before && after ? (before.bottom + after.top) / 2 : before ? before.bottom + 1 : after ? after.top - 1 : null;
  return { index, at: at === null ? null : at - list.getBoundingClientRect().top };
}

type MenuPlace = { x: number; y: number; align: 'start' | 'end' };

/** What a menu of the rail was opened on, and where. */
type RailMenu =
  | ({ kind: 'bot'; bot: Bot; pinned: boolean } & MenuPlace)
  | ({ kind: 'team'; team: Team } & MenuPlace)
  | ({ kind: 'blank' } & MenuPlace);

/** A right click: the menu opens under the pointer. */
function atPointer(e: MouseEvent): MenuPlace {
  return { x: e.clientX, y: e.clientY, align: 'start' };
}

/** A "…": the menu hangs from the button, right edges aligned. */
function atButton(el: HTMLElement): MenuPlace {
  const r = el.getBoundingClientRect();
  return { x: r.right, y: r.bottom, align: 'end' };
}

/** A right click the rail takes over: not the browser's menu, and not a parent's either. */
function claim(e: MouseEvent): void {
  e.preventDefault();
  e.stopPropagation();
}

function MoreButton({ label, open, onOpen, className }: {
  label: string;
  open: boolean;
  onOpen: (place: MenuPlace) => void;
  className?: string;
}) {
  // A press on the button of an open menu closes it (outside press) before
  // the click lands: that click must not open it again.
  const wasOpen = useRef(false);
  return (
    <button
      type="button"
      aria-label={label}
      aria-haspopup="menu"
      aria-expanded={open}
      data-open={open}
      onPointerDown={() => { wasOpen.current = open; }}
      onClick={(e) => {
        e.stopPropagation();
        if (wasOpen.current) { wasOpen.current = false; return; }
        onOpen(atButton(e.currentTarget));
      }}
      className={cn(
        'grid size-7 shrink-0 place-items-center rounded-md text-muted-foreground opacity-0 transition-opacity hover:bg-background hover:text-foreground focus-visible:opacity-100 group-hover:opacity-100 data-[open=true]:opacity-100 [@media_(pointer:coarse)]:opacity-100',
        className,
      )}
    >
      <MoreHorizontal className="size-4" />
    </button>
  );
}

const ITEM_ICON = `mr-2 size-3.5 ${MENU_DIMMED}`;

/** What the menu of a bot does to its place in the list: the keyboard and touch form of the drag, and taking it off. */
type ListActions = {
  /** One place up or down in its section; null at that end, or where the order cannot be read (a search, a list not loaded). */
  up: (() => void) | null;
  down: (() => void) | null;
  /** Null until the stored list has been read. */
  remove: (() => void) | null;
};

/**
 * The one menu of the rail, wherever it was opened: a bot, a team heading, or
 * the empty space. Anchored on an invisible point carried to <body>, so a
 * right click opens it under the pointer even inside an island, whose
 * `contain` would otherwise place a fixed element against the island.
 * `modal={false}`: a plugin entry may open a dialog, and a modal menu handing
 * the pointer lock over to it left the page unclickable (TIM-0010).
 */
function RailMenuView({ menu, teams, list, onClose, onMove, onEditTeam, onNewBot, onNewTeam, onChanged }: {
  menu: RailMenu;
  teams: Team[];
  /** Null for the main agent, pinned above the list, and for what is not a bot. */
  list: ListActions | null;
  onClose: () => void;
  onMove: (bot: Bot, teamId: string | null) => void;
  onEditTeam: (team: Team | null) => void;
  onNewBot: () => void;
  onNewTeam: () => void;
  onChanged: () => Promise<void>;
}) {
  // The bot menu has two pages: its actions, and the teams to move it to.
  const [page, setPage] = useState<'root' | 'teams'>('root');
  const pluginEntries = useSlotEntries(AGENT_MENU_SLOT).length > 0;
  const anchor = (
    <DropdownMenuTrigger asChild>
      <span aria-hidden className="pointer-events-none fixed size-0" style={{ left: menu.x, top: menu.y }} />
    </DropdownMenuTrigger>
  );
  let body: ReactNode;
  if (menu.kind === 'bot' && page === 'teams') {
    const { bot } = menu;
    body = (
      <>
        <DropdownMenuItem onSelect={(e) => { e.preventDefault(); setPage('root'); }}>
          <ChevronLeft className={ITEM_ICON} />
          {t('bots.back')}
        </DropdownMenuItem>
        <DropdownMenuLabel className="text-[11px] font-normal text-muted-foreground">{t('bots.moveToTeam')}</DropdownMenuLabel>
        {teams.map((team) => (
          <DropdownMenuItem key={team.id} disabled={team.id === bot.team} onSelect={() => onMove(bot, team.id)}>
            <span className="min-w-0 flex-1 truncate">{team.name}</span>
            {team.id === bot.team && <Check className="ml-2 size-3.5" />}
          </DropdownMenuItem>
        ))}
      </>
    );
  } else if (menu.kind === 'bot') {
    const { bot, pinned } = menu;
    // Teams group project-less bots: a project agent is neither moved into one nor out.
    const teamable = !pinned && !bot.project;
    const canMove = teamable && teams.length > 0;
    const canLeave = teamable && !!bot.team;
    body = (
      <>
        {canMove && (
          <DropdownMenuItem onSelect={(e) => { e.preventDefault(); setPage('teams'); }}>
            <UsersRound className={ITEM_ICON} />
            <span className="flex-1">{t('bots.moveToTeam')}</span>
            <ChevronRight className={cn('ml-2 size-3.5', MENU_DIMMED)} />
          </DropdownMenuItem>
        )}
        {canLeave && (
          <DropdownMenuItem onSelect={() => onMove(bot, null)}>
            <UserMinus className={ITEM_ICON} />
            {t('bots.leaveTeam')}
          </DropdownMenuItem>
        )}
        {list && (
          <>
            {(canMove || canLeave) && <div aria-hidden className="h-1.5" />}
            {/* The menu stays open: a bot often moves by more than one place. */}
            <DropdownMenuItem disabled={!list.up} onSelect={(e) => { e.preventDefault(); list.up?.(); }}>
              <ArrowUp className={ITEM_ICON} />
              {t('bots.moveUp')}
            </DropdownMenuItem>
            <DropdownMenuItem disabled={!list.down} onSelect={(e) => { e.preventDefault(); list.down?.(); }}>
              <ArrowDown className={ITEM_ICON} />
              {t('bots.moveDown')}
            </DropdownMenuItem>
            <DropdownMenuItem disabled={!list.remove} onSelect={() => list.remove?.()}>
              <EyeOff className={ITEM_ICON} />
              {t('bots.removeFromList')}
            </DropdownMenuItem>
          </>
        )}
        {list && pluginEntries && <div aria-hidden className="h-1.5" />}
        <AgentMenuSlot agent={{ name: bot.name, role: bot.role ?? null }} />
      </>
    );
  } else {
    body = null;
  }
  return (
    <DropdownMenu modal={false} open onOpenChange={(open) => { if (!open) onClose(); }}>
      {typeof document === 'undefined' ? anchor : createPortal(anchor, document.body)}
      <DropdownMenuContent
        align={menu.align}
        sideOffset={4}
        className="w-56"
        onCloseAutoFocus={(e) => e.preventDefault()}
      >
        <Scope>
        {body}
        {menu.kind === 'team' && <TeamItems team={menu.team} onEditTeam={onEditTeam} onChanged={onChanged} />}
        {menu.kind === 'blank' && <BlankItems onNewBot={onNewBot} onNewTeam={onNewTeam} />}
        </Scope>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** A team's menu: rename (the team dialog), delete. */
function TeamItems({ team, onEditTeam, onChanged }: {
  team: Team;
  onEditTeam: (team: Team | null) => void;
  onChanged: () => Promise<void>;
}) {
  return (
    <>
      <DropdownMenuItem onSelect={() => onEditTeam(team)}>
        <Pencil className={ITEM_ICON} />
        {t('bots.renameTeam')}
      </DropdownMenuItem>
      <DropdownMenuItem variant="destructive" onSelect={() => { void removeTeam(team, onChanged); }}>
        <Trash2 className="mr-2 size-3.5" />
        {t('bots.deleteTeam')}
      </DropdownMenuItem>
    </>
  );
}

/** The menu of the rail's empty space: what its foot bar does. */
function BlankItems({ onNewBot, onNewTeam }: { onNewBot: () => void; onNewTeam: () => void }) {
  return (
    <>
      <DropdownMenuItem onSelect={onNewBot}>
        <Plus className={ITEM_ICON} />
        {t('bots.newBot')}
      </DropdownMenuItem>
      <DropdownMenuItem onSelect={onNewTeam}>
        <UsersRound className={ITEM_ICON} />
        {t('bots.newTeam')}
      </DropdownMenuItem>
    </>
  );
}

function BotFace({ bot, state, size, project }: {
  bot: Bot;
  state: ActiveState | undefined;
  size: 'lg' | 'xl';
  /** A project agent without a picture of its own wears its project's. */
  project?: BotProject | null;
}) {
  const identity = agentIdentity(bot, project ? { color: project.color ?? null, icon: project.icon ?? null } : null);
  return state
    ? <ActiveAgentAvatar identity={identity} state={state} size={size} />
    : <AgentAvatar identity={identity} size={size} roleBadge={false} />;
}

/** The main agent, on top and centred: the one the user talks to first. */
function MainBot({ bot, selected, state, menuOpen, onSelect, onMenu }: {
  bot: Bot;
  selected: boolean;
  state: ActiveState | undefined;
  /** Null when its menu would be empty: no "…", and a right click opens the rail's own. */
  menuOpen: boolean | null;
  onSelect: (name: string) => void;
  onMenu: (place: MenuPlace) => void;
}) {
  return (
    <div
      className={cn(
        'group relative mx-2 rounded-2xl transition-colors hover:bg-muted/40',
        selected && 'bg-muted/70 hover:bg-muted/70',
      )}
      onContextMenu={menuOpen === null ? undefined : (e) => { claim(e); onMenu(atPointer(e)); }}
    >
      <button
        type="button"
        onClick={() => onSelect(bot.name)}
        className="flex w-full flex-col items-center gap-2.5 rounded-2xl px-3 pb-4 pt-5 text-center outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <BotFace bot={bot} state={state} size="xl" />
        <span className="min-w-0 max-w-full">
          <span className="block truncate text-[14px] font-semibold text-foreground">{agentLabel(bot)}</span>
          {bot.role && <span className="block truncate text-[11px] text-muted-foreground">{bot.role}</span>}
        </span>
      </button>
      {menuOpen !== null && (
        <MoreButton label={t('bots.botMenu', { name: agentLabel(bot) })} open={menuOpen} onOpen={onMenu} className="absolute right-2 top-2" />
      )}
    </div>
  );
}

function BotRow({ bot, project, selected, state, menuOpen, draggable, onSelect, onMenu, onDragState }: {
  bot: Bot;
  project: BotProject | null;
  selected: boolean;
  state: ActiveState | undefined;
  menuOpen: boolean;
  /** The row has somewhere to go: another place in its section, or a team. */
  draggable: boolean;
  onSelect: (name: string) => void;
  onMenu: (place: MenuPlace) => void;
  onDragState: (dragging: boolean) => void;
}) {
  return (
    <div
      data-bot-row={bot.name}
      draggable={draggable}
      onDragStart={draggable ? (e) => {
        e.dataTransfer.setData(BOT_DRAG_TYPE, bot.name);
        e.dataTransfer.effectAllowed = 'move';
        onDragState(true);
      } : undefined}
      onDragEnd={draggable ? () => onDragState(false) : undefined}
      className={cn(
        'group mx-2 flex items-center gap-1 rounded-xl pr-1.5 transition-colors hover:bg-muted/40',
        selected && 'bg-muted/70 hover:bg-muted/70',
      )}
      onContextMenu={(e) => { claim(e); onMenu(atPointer(e)); }}
    >
      {/* Not a <button>: Firefox starts no drag from one, and it covers the row. */}
      <span
        role="button"
        tabIndex={0}
        onClick={() => onSelect(bot.name)}
        onKeyDown={(e) => {
          if (e.key !== 'Enter' && e.key !== ' ') return;
          e.preventDefault();
          onSelect(bot.name);
        }}
        className="flex min-w-0 flex-1 cursor-pointer select-none items-center gap-3 rounded-xl py-1.5 pl-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <BotFace bot={bot} state={state} size="lg" project={project} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] font-medium text-foreground">{agentLabel(bot)}</span>
          {bot.role && <span className="block truncate text-[11px] text-muted-foreground">{bot.role}</span>}
        </span>
      </span>
      <MoreButton label={t('bots.botMenu', { name: agentLabel(bot) })} open={menuOpen} onOpen={onMenu} />
    </div>
  );
}

/**
 * The bots taken off the list, folded at its end: the way back, in sight as
 * long as there is one. A search unfolds it on the ones that answer, or a
 * removed bot could not be found any more.
 */
function RemovedBots({ bots, projects, open, onToggle }: {
  bots: readonly Bot[];
  projects: readonly BotProject[];
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <section aria-label={t('bots.removedTims')} className="pb-1">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="flex w-full items-center gap-1.5 rounded-md pb-1 pl-4 pr-4 pt-4 text-left text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
      >
        <EyeOff aria-hidden className="size-3.5 shrink-0" />
        <span className="min-w-0 flex-1 truncate text-[11px] font-medium">{t('bots.removedTims')}</span>
        <span className="shrink-0 text-[10.5px] tabular-nums">{bots.length}</span>
        <ChevronDown aria-hidden className={cn('size-3.5 shrink-0 transition-transform', !open && '-rotate-90')} />
      </button>
      {open && (
        <div className="flex flex-col gap-0.5">
          {bots.map((bot) => {
            const slug = bot.project?.toLowerCase();
            const project = slug ? projects.find((p) => p.slug.toLowerCase() === slug) ?? null : null;
            return (
              <div key={bot.name} data-removed-bot={bot.name} className="mx-2 flex items-center gap-3 rounded-xl py-1.5 pl-2 pr-1.5">
                <span className="opacity-60"><BotFace bot={bot} state={undefined} size="lg" project={project} /></span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-medium text-muted-foreground">{agentLabel(bot)}</span>
                  {bot.role && <span className="block truncate text-[11px] text-muted-foreground">{bot.role}</span>}
                </span>
                <RailTip label={t('bots.addBack')}>
                  <button type="button" aria-label={t('bots.addBackNamed', { name: agentLabel(bot) })} onClick={() => showTim(bot.name)} className={ICON_BUTTON}>
                    <Eye className="size-4" />
                  </button>
                </RailTip>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

/** A project's mark: its logo (image or emoji), else a folder in its colour. */
function ProjectPicto({ project, color }: { project: BotProject; color: string }) {
  const icon = project.icon?.trim() || null;
  if (icon && isIconUrl(icon)) {
    return <img src={icon} alt="" className="size-3.5 shrink-0 rounded-sm object-contain" />;
  }
  if (icon) return <span aria-hidden className="w-3.5 shrink-0 text-center text-[12px] leading-none">{icon}</span>;
  return <Folder aria-hidden className="size-3.5 shrink-0 text-[var(--accent)] dark:text-[var(--accent-dark)]" style={accentVars(color)} />;
}

/**
 * A project's heading: its mark and its name in its colour. A click folds the
 * section; folded, it still shows the selected agent, so the open chat keeps
 * its row.
 */
function ProjectHeading({ project, collapsed, count, onToggle }: {
  project: BotProject;
  collapsed: boolean;
  count: number;
  onToggle: () => void;
}) {
  const label = projectLabel(project);
  const color = project.color || autoColor(label);
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={!collapsed}
      aria-label={t(collapsed ? 'bots.expandProject' : 'bots.collapseProject', { project: label })}
      className="group flex w-full items-center gap-1.5 rounded-md pb-1 pl-4 pr-4 pt-4 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <ProjectPicto project={project} color={color} />
      <span
        className="min-w-0 flex-1 truncate text-[11px] font-medium text-[var(--accent)] dark:text-[var(--accent-dark)]"
        style={accentVars(color)}
      >
        {label}
      </span>
      {collapsed && <span className="shrink-0 text-[10.5px] tabular-nums text-muted-foreground">{count}</span>}
      <ChevronDown
        aria-hidden
        className={cn('size-3.5 shrink-0 text-muted-foreground transition-transform', collapsed && '-rotate-90')}
      />
    </button>
  );
}

/** Where the folded projects of the rail are kept: per browser and per machine,
 *  since the projects are the daemon's. */
const COLLAPSED_KEY = 'timon.bots.collapsedProjects';

/** The project sections the user folded, kept across visits. */
export function useCollapsedProjects(): [Set<string>, (key: string) => void] {
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  useEffect(() => {
    try {
      const raw = machineLocalStorage()?.getItem(COLLAPSED_KEY);
      const parsed: unknown = raw ? JSON.parse(raw) : [];
      if (Array.isArray(parsed)) setCollapsed(new Set(parsed.filter((v): v is string => typeof v === 'string')));
    } catch {
      /* storage refused or corrupt: every project open */
    }
  }, []);
  // The next set is worked out here, not in a `setState` updater: React may
  // call an updater twice (Strict Mode, a replayed render), and the write to
  // storage is a side effect that belongs to the click alone.
  const toggle = (key: string): void => {
    const next = new Set(collapsed);
    if (next.has(key)) next.delete(key); else next.add(key);
    setCollapsed(next);
    try { machineLocalStorage()?.setItem(COLLAPSED_KEY, JSON.stringify([...next])); } catch { /* kept for this visit only */ }
  };
  return [collapsed, toggle];
}

/** A team's heading; its "…" or a right click opens the team's menu. */
function TeamHeading({ team, menuOpen, onMenu }: {
  team: Team;
  menuOpen: boolean;
  onMenu: (place: MenuPlace) => void;
}) {
  return (
    <div
      className="group flex items-center gap-1 pb-1 pl-4 pr-3.5 pt-4"
      onContextMenu={(e) => { claim(e); onMenu(atPointer(e)); }}
    >
      <span className="min-w-0 flex-1 truncate text-[11px] font-medium text-muted-foreground">{team.name}</span>
      <MoreButton label={t('bots.teamMenu', { team: team.name })} open={menuOpen} onOpen={onMenu} className="size-6" />
    </div>
  );
}

export function BotsRail({
  bots, teams, projects = [], selected, states, onSelect, onChanged, headerActions,
}: {
  bots: Bot[];
  teams: Team[];
  /** Names, colours and marks of the projects heading their agents' sections. */
  projects?: readonly BotProject[];
  selected: string | null;
  states: Map<string, ActiveState>;
  onSelect: (name: string) => void;
  /** Re-reads bots and teams after a write: a move changes the bot's own
   *  config, a deletion frees its members. */
  onChanged: () => Promise<void>;
  /** The drag handle of the widget host, when the rail sits in a widget zone. */
  headerActions?: ReactNode;
}): ReactElement {
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<TeamEditing | null>(null);
  const [menu, setMenu] = useState<RailMenu | null>(null);
  // The dragged bot: during `dragover` the browser only shows a drag's types, never its data.
  const [held, setHeld] = useState<string | null>(null);
  const [dropOn, setDropOn] = useState<{ key: string; gap: Gap | null } | null>(null);
  const [collapsed, toggleCollapsed] = useCollapsedProjects();
  const [removedOpen, setRemovedOpen] = useState(false);
  const { order, hidden, ready, settled } = useTimsList();
  const pluginEntries = useSlotEntries(AGENT_MENU_SLOT).length > 0;
  const searching = query.trim().length > 0;
  const mainName = mainBotOf(bots);
  // The main agent stays pinned on top, even one taken off the list before it became it.
  const off = new Set(hidden.filter((name) => name !== mainName));
  const listed = bots.filter((bot) => !off.has(bot.name));
  const removed = bots.filter((bot) => off.has(bot.name) && botMatches(bot, query)).sort(byLabel);
  const groups = settled ? visibleGroups(groupBots(listed, teams, projects, order), query) : [];
  const main = bots.find((bot) => bot.name === mainName && botMatches(bot, query)) ?? null;
  // The team-less heading only means something next to teams.
  const namedTeams = teams.length > 0;
  const nothing = settled && !main && groups.length === 0 && removed.length === 0;
  const homeOfHeld = held === null ? null : groups.find((group) => group.bots.some((bot) => bot.name === held)) ?? null;

  /** Whether the rows on screen are the whole section: a search or a fold hides some, and a place among the rest means nothing. */
  const orderable = (group: BotGroup): boolean =>
    ready && !searching && !(group.project && collapsed.has(group.key));

  /** Puts a bot at `index` among the others of `group`, whose order on screen becomes the stored one. */
  function place(group: BotGroup, name: string, index: number): void {
    const shown = group.bots.map((bot) => bot.name);
    if (shown.indexOf(name) === index) return;
    reorderTims((stored) => placePinned(stored, shown, name, index));
  }

  /** What the menu of a bot can do to its place now: read at each render, the menu stays open while the bot moves. */
  function listActions(bot: Bot): ListActions {
    const group = groups.find((g) => g.bots.some((other) => other.name === bot.name));
    const at = group && orderable(group) ? group.bots.findIndex((other) => other.name === bot.name) : -1;
    return {
      up: group && at > 0 ? () => place(group, bot.name, at - 1) : null,
      down: group && at >= 0 && at < group.bots.length - 1 ? () => place(group, bot.name, at + 1) : null,
      remove: ready ? () => {
        hideTim(bot.name);
        // Same id as a refused save, which takes its place.
        toast(t('bots.removedFromList', { name: agentLabel(bot) }), {
          id: 'tims-list-save',
          action: { label: t('bots.addBack'), onClick: () => showTim(bot.name) },
        });
      } : null,
    };
  }

  const isOpen = (kind: RailMenu['kind'], id: string): boolean =>
    menu !== null && menu.kind === kind && (menu.kind === 'bot' ? menu.bot.name : menu.kind === 'team' ? menu.team.id : '') === id;

  /** Moves a bot to a team, or out of one; `settle` gives it its place there once the move is accepted. */
  async function move(bot: Bot, teamId: string | null, settle: () => void): Promise<void> {
    if ((bot.team ?? null) === teamId) return;
    const error = teamId === null
      ? (bot.team ? await removeMember(bot.team, bot.name) : null)
      : await addMember(teamId, bot.name);
    if (error) { toast.error(error); return; }
    settle();
    await onChanged();
  }

  /** What a section does with the dragged bot: its own puts it elsewhere in the list, a team (or none) takes a project-less one. */
  function accepts(group: BotGroup): boolean {
    if (!homeOfHeld) return false;
    if (homeOfHeld.key === group.key) return orderable(group);
    return namedTeams && !group.project && !homeOfHeld.project;
  }

  function onSectionDragOver(e: DragEvent<HTMLElement>, group: BotGroup): void {
    if (held === null || !e.dataTransfer.types.includes(BOT_DRAG_TYPE) || !accepts(group)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    const gap = orderable(group) ? gapIn(e.currentTarget, held, e.clientY) : null;
    if (dropOn?.key === group.key && dropOn.gap?.index === gap?.index && dropOn.gap?.at === gap?.at) return;
    setDropOn({ key: group.key, gap });
  }

  function onSectionDrop(e: DragEvent<HTMLElement>, group: BotGroup): void {
    const bot = bots.find((b) => b.name === held);
    if (!bot || !e.dataTransfer.types.includes(BOT_DRAG_TYPE) || !accepts(group)) return;
    e.preventDefault();
    const gap = orderable(group) ? gapIn(e.currentTarget, bot.name, e.clientY) : null;
    const settle = () => { if (gap) place(group, bot.name, gap.index); };
    // Its own section never writes the team: a bot of a team this account
    // cannot see is listed under "No team", and must not leave that team.
    if (homeOfHeld?.key === group.key) settle();
    else void move(bot, group.team?.id ?? null, settle);
    setDropOn(null);
    setHeld(null);
  }

  function newBot(): void {
    openAgentEditor({ isNew: true });
  }

  return (
    <div
      className="flex h-full min-h-0 flex-col"
      onContextMenu={(e) => {
        // The search keeps the browser's own menu: paste, spelling.
        if ((e.target as HTMLElement).closest('input, textarea, [contenteditable="true"]')) return;
        claim(e);
        setMenu({ kind: 'blank', ...atPointer(e) });
      }}
    >
      {headerActions && <div className="flex justify-end px-2 pt-1.5">{headerActions}</div>}
      <div className="min-h-0 flex-1 overflow-y-auto pb-2 pt-2">
        {main && (
          <MainBot
            bot={main}
            selected={selected === main.name}
            state={states.get(main.name)}
            menuOpen={pluginEntries ? isOpen('bot', main.name) : null}
            onSelect={onSelect}
            onMenu={(place) => setMenu({ kind: 'bot', bot: main, pinned: true, ...place })}
          />
        )}
        {groups.map((group) => {
          // Folded, a project still shows the selected agent; a search unfolds it.
          const folded = !!group.project && !searching && collapsed.has(group.key);
          const rows = folded ? group.bots.filter((bot) => bot.name === selected) : group.bots;
          const drop = held !== null && dropOn?.key === group.key ? dropOn : null;
          const draggable = (orderable(group) && group.bots.length > 1) || (namedTeams && !group.project);
          return (
            <section
              key={group.key}
              aria-label={group.project ? projectLabel(group.project) : group.team ? group.team.name : t('bots.noTeam')}
              data-drop-target={drop !== null || undefined}
              // The section lights up when it would take the bot from another one; in its own, the line says enough.
              className={cn('rounded-xl pb-1 transition-colors', drop && homeOfHeld?.key !== group.key && 'bg-muted/60')}
              onDragOver={(e) => onSectionDragOver(e, group)}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropOn((on) => (on?.key === group.key ? null : on));
              }}
              onDrop={(e) => onSectionDrop(e, group)}
            >
              {group.project ? (
                <ProjectHeading
                  project={group.project}
                  collapsed={folded}
                  count={group.bots.length}
                  onToggle={() => toggleCollapsed(group.key)}
                />
              ) : group.team ? (
                <TeamHeading
                  team={group.team}
                  menuOpen={isOpen('team', group.team.id)}
                  onMenu={(place) => setMenu({ kind: 'team', team: group.team!, ...place })}
                />
              ) : namedTeams ? (
                <div className="pb-1 pl-4 pr-4 pt-4 text-[11px] font-medium text-muted-foreground">{t('bots.noTeam')}</div>
              ) : (
                <div aria-hidden className="h-3" />
              )}
              {group.team && group.bots.length === 0 && (
                <p className="px-4 pb-1 text-[11px] text-muted-foreground/70">{t('bots.teamEmpty')}</p>
              )}
              <div data-bot-list="" className="relative flex flex-col gap-0.5">
                {rows.map((bot) => (
                  <BotRow
                    key={bot.name}
                    bot={bot}
                    project={group.project}
                    selected={selected === bot.name}
                    state={states.get(bot.name)}
                    menuOpen={isOpen('bot', bot.name)}
                    draggable={draggable}
                    onSelect={onSelect}
                    onMenu={(at) => setMenu({ kind: 'bot', bot, pinned: false, ...at })}
                    onDragState={(on) => { setHeld(on ? bot.name : null); if (!on) setDropOn(null); }}
                  />
                ))}
                {/* Where the dragged bot will land, as in the strip of working agents. */}
                {drop?.gap && drop.gap.at !== null && (
                  <span
                    aria-hidden
                    className="pointer-events-none absolute inset-x-2 z-10 h-0.5 rounded-full bg-primary"
                    style={{ top: drop.gap.at - 1 }}
                  />
                )}
              </div>
            </section>
          );
        })}
        {settled && removed.length > 0 && (
          <TooltipProvider delayDuration={300}>
            <RemovedBots bots={removed} projects={projects} open={removedOpen || searching} onToggle={() => setRemovedOpen((open) => !open)} />
          </TooltipProvider>
        )}
        {nothing && searching && (
          <p className="px-4 pt-6 text-center text-[12px] text-muted-foreground">{t('bots.noMatch')}</p>
        )}
      </div>
      {menu && (
        <RailMenuView
          key={`${menu.kind}:${menu.x}:${menu.y}`}
          menu={menu}
          teams={[...teams].sort((a, b) => compareText(a.name, b.name))}
          list={menu.kind === 'bot' && !menu.pinned ? listActions(menu.bot) : null}
          onClose={() => setMenu(null)}
          // Its old rank says nothing about its new section: it goes to the end of it.
          onMove={(bot, teamId) => { void move(bot, teamId, () => reorderTims((stored) => stored.filter((name) => name !== bot.name))); }}
          onEditTeam={(team) => setEditing({ team })}
          onNewBot={newBot}
          onNewTeam={() => setEditing({ team: null })}
          onChanged={onChanged}
        />
      )}
      <TooltipProvider delayDuration={300}>
      <div className="p-2">
        <div className="flex items-center gap-0.5 rounded-xl bg-muted/50 p-1">
          <label className="flex min-w-0 flex-1 items-center gap-2 rounded-lg pl-2 pr-1 focus-within:bg-background">
            <Search className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Escape') setQuery(''); }}
              placeholder={t('bots.search')}
              aria-label={t('bots.search')}
              className="h-8 min-w-0 flex-1 bg-transparent text-[12.5px] text-foreground outline-none placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:hidden [@media_(pointer:coarse)]:text-[16px]"
            />
            {query && (
              <RailTip label={t('bots.clearSearch')}>
                <button type="button" aria-label={t('bots.clearSearch')} onClick={() => setQuery('')} className="grid size-5 shrink-0 place-items-center rounded text-muted-foreground hover:text-foreground">
                  <X className="size-3" />
                </button>
              </RailTip>
            )}
          </label>
          <RailTip label={t('bots.newBot')}>
            <Link
              prefetch={false}
              href="/edit?new=1"
              aria-label={t('bots.newBot')}
              onClick={(e) => {
                e.preventDefault();
                newBot();
              }}
              className={ICON_BUTTON}
            >
              <Plus className="size-4" />
            </Link>
          </RailTip>
          <RailTip label={t('bots.newTeam')}>
            <button
              type="button"
              aria-label={t('bots.newTeam')}
              onClick={() => setEditing({ team: null })}
              className={ICON_BUTTON}
            >
              <UsersRound className="size-4" />
            </button>
          </RailTip>
          {/* Plugins' icon buttons (agent import…): empty, nothing painted. */}
          <SlotRegion name="bots.rail.action" className="flex items-center gap-0.5 empty:hidden" />
        </div>
      </div>
      </TooltipProvider>
      <TeamDialog open={editing !== null} editing={editing} onClose={() => setEditing(null)} onChanged={onChanged} />
    </div>
  );
}
