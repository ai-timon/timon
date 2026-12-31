import {
  ArrowDown,
  ArrowUp,
  BOTS_ROUTE,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Ellipsis,
  Eye,
  EyeOff,
  Folder,
  Pencil,
  Plus,
  Scope,
  Search,
  Trash2,
  UserMinus,
  Users,
  UsersRound,
  X,
  botsHref,
  routeBotPick,
  t
} from "/api/ui/plugin-bundles/bots/client-chunk-EDYVWB2Z.js";

// src/bots-rail-widget.tsx
import { createElement as createElement4, useCallback, useMemo } from "react";
import { cn as cn2 } from "@timon/ui";
import { useActiveAgents, useInIsland, useIslandBus, usePathname, useRouter, useSearchParams } from "@timon/system";

// src/bots-pick.ts
import { activateIslandTab, openIslandTab, setIslandTabParams } from "@timon/system";
var driven = null;
function pickBot(input) {
  const pick = routeBotPick({
    agent: input.agent,
    pathname: input.pathname,
    workspace: input.bus.present,
    tabs: input.bus.tabs,
    inIsland: input.inIsland,
    driven
  });
  switch (pick.kind) {
    case "route":
      return pick.href;
    case "activate":
      activateIslandTab(pick.tabId);
      return null;
    case "retarget":
      if (setIslandTabParams(pick.tabId, pick.params)) {
        activateIslandTab(pick.tabId);
        return null;
      }
      driven = null;
      return pickBot(input);
    case "open": {
      const tabId = openIslandTab(pick.content, { edge: pick.edge });
      if (!tabId) return botsHref(input.agent);
      driven = tabId;
      return null;
    }
  }
}

// src/bots-rail.tsx
import { createElement as createElement3, Fragment, useEffect as useEffect2, useRef, useState as useState2 } from "react";
import { createPortal } from "react-dom";
import {
  cn,
  compareText,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger
} from "@timon/ui";
import {
  accentVars,
  ActiveAgentAvatar,
  AgentAvatar,
  agentIdentity,
  agentLabel as agentLabel2,
  AgentMenuSlot,
  autoColor,
  gapAt,
  isIconUrl,
  Link,
  machineLocalStorage,
  MENU_DIMMED,
  openAgentEditor,
  placePinned,
  SlotRegion,
  toast as toast3,
  useSlotEntries
} from "@timon/system";

// src/cloisonnement.tsx
import { createElement } from "react";
import { agentLabel } from "@timon/system";
function explainDaemonError(message) {
  const match = /^(.+) and (.+) are not in the same team$/.exec(message.trim());
  if (!match) return message;
  return t("bots.crossTeamRefused", { from: match[1] ?? "", to: match[2] ?? "" });
}
function CloisonnementStrip({ bot, team }) {
  return /* @__PURE__ */ createElement("div", { className: "flex items-center gap-2 bg-muted/20 px-4 py-1.5 text-[10px] text-muted-foreground" }, /* @__PURE__ */ createElement(Users, { className: "size-3 shrink-0", style: { color: team?.color || void 0 } }), /* @__PURE__ */ createElement("span", { className: "truncate" }, team ? t("bots.talksWithTeam", { bot: agentLabel(bot), team: team.name }) : t("bots.talksWithAll", { bot: agentLabel(bot) })));
}

// src/teams-api.ts
async function write(method, path, body) {
  let response;
  try {
    response = await fetch(path, {
      method,
      cache: "no-store",
      ...body === void 0 ? {} : { headers: { "content-type": "application/json" }, body: JSON.stringify(body) }
    });
  } catch {
    return t("bots.daemonUnreachable");
  }
  if (response.ok) return null;
  const payload = await response.json().catch(() => ({}));
  if (response.status === 403) return t("bots.forbidden");
  return typeof payload.error === "string" && payload.error.trim().length > 0 ? explainDaemonError(payload.error) : t("bots.writeFailed");
}
function createTeam(name, color) {
  return write("POST", "/api/ui/teams", { name, color });
}
function updateTeam(id, patch) {
  return write("PATCH", `/api/ui/teams/${encodeURIComponent(id)}`, patch);
}
function deleteTeam(id) {
  return write("DELETE", `/api/ui/teams/${encodeURIComponent(id)}`);
}
function addMember(teamId, agent) {
  return write("POST", `/api/ui/teams/${encodeURIComponent(teamId)}/members`, { agent });
}
function removeMember(teamId, agent) {
  return write(
    "DELETE",
    `/api/ui/teams/${encodeURIComponent(teamId)}/members/${encodeURIComponent(agent)}`
  );
}

// src/teams-menu.tsx
import { createElement as createElement2, useEffect, useState } from "react";
import { Button, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, Input, Label } from "@timon/ui";
import { toast } from "@timon/system";
function TeamDialog({ open, editing, onClose, onChanged }) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) setName(editing?.team?.name ?? "");
  }, [open, editing]);
  async function submit() {
    const trimmed = name.trim();
    if (!editing || trimmed.length === 0) return;
    setBusy(true);
    const error = editing.team ? await updateTeam(editing.team.id, { name: trimmed }) : await createTeam(trimmed, null);
    setBusy(false);
    if (error) {
      toast.error(error);
      return;
    }
    toast.success(editing.team ? t("bots.teamRenamed") : t("bots.teamCreated"));
    onClose();
    await onChanged();
  }
  return /* @__PURE__ */ createElement2(Dialog, { open, onOpenChange: (next) => {
    if (!next) onClose();
  } }, /* @__PURE__ */ createElement2(DialogContent, { className: "max-w-sm" }, /* @__PURE__ */ createElement2(DialogHeader, null, /* @__PURE__ */ createElement2(DialogTitle, { className: "text-sm" }, editing?.team ? t("bots.renameTeam") : t("bots.newTeam")), /* @__PURE__ */ createElement2(DialogDescription, { className: "text-[12px]" }, t("bots.teamsExplain"))), /* @__PURE__ */ createElement2(Scope, null, /* @__PURE__ */ createElement2("div", { className: "space-y-1" }, /* @__PURE__ */ createElement2(Label, { htmlFor: "bots-team-name", className: "text-[11px]" }, t("bots.teamName")), /* @__PURE__ */ createElement2(
    Input,
    {
      id: "bots-team-name",
      value: name,
      autoFocus: true,
      onChange: (e) => setName(e.target.value),
      onKeyDown: (e) => {
        if (e.key === "Enter") void submit();
      }
    }
  ))), /* @__PURE__ */ createElement2(DialogFooter, null, /* @__PURE__ */ createElement2(Button, { size: "sm", disabled: busy || name.trim().length === 0, onClick: () => {
    void submit();
  } }, editing?.team ? t("bots.save") : t("bots.create")))));
}
async function removeTeam(team, onChanged) {
  const error = await deleteTeam(team.id);
  if (error) {
    toast.error(error);
    return;
  }
  toast.success(t("bots.teamDeleted", { team: team.name }));
  await onChanged();
}

// src/types.ts
import { mainAgentOf } from "@timon/system";
function mainBotOf(bots) {
  return mainAgentOf(bots);
}
var NO_TEAM = "__none__";

// src/use-tims-list.ts
import { useSyncExternalStore } from "react";
import { onAccountChange } from "@timon/ui";
import { AGENTS_CHANGED_EVENT, toast as toast2 } from "@timon/system";
var ENDPOINT = "/api/ui/prefs/tims-list";
var INITIAL = { order: [], hidden: [], ready: false, settled: false };
var state = INITIAL;
var version = 0;
var epoch = 0;
var readQueued = false;
var queue = Promise.resolve();
var listeners = /* @__PURE__ */ new Set();
function set(next) {
  state = next;
  for (const listener of listeners) listener();
}
var names = (raw) => Array.isArray(raw) ? raw.filter((name) => typeof name === "string") : [];
async function request(init) {
  try {
    const response = await fetch(ENDPOINT, { cache: "no-store", ...init });
    if (!response.ok) return null;
    const body = await response.json();
    return { order: names(body?.order), hidden: names(body?.hidden) };
  } catch {
    return null;
  }
}
function load() {
  if (readQueued) return;
  readQueued = true;
  const at = epoch;
  queue = queue.then(async () => {
    if (at !== epoch) return;
    readQueued = false;
    const startedAt = version;
    const stored = await request();
    if (at !== epoch || startedAt !== version) return;
    if (stored) set({ ...stored, ready: true, settled: true });
    else if (!state.settled) set({ ...state, settled: true });
  });
}
function write2(next) {
  if (!state.ready) return;
  const previous = state;
  version += 1;
  const mine = version;
  const at = epoch;
  set({ ...state, ...next });
  queue = queue.then(async () => {
    if (at !== epoch) return;
    const stored = await request({
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ order: next.order, hidden: next.hidden })
    });
    if (at !== epoch) return;
    if (stored) {
      if (mine === version) set({ ...state, ...stored });
      return;
    }
    toast2.error(t("bots.listSaveFailed"), { id: "tims-list-save" });
    if (mine === version) set(previous);
    else load();
  });
}
function reorderTims(change) {
  const order = change(state.order);
  if (order.length === state.order.length && order.every((name, i) => name === state.order[i])) return;
  write2({ order, hidden: state.hidden });
}
function hideTim(name) {
  if (!state.hidden.includes(name)) write2({ order: state.order, hidden: [...state.hidden, name] });
}
function showTim(name) {
  if (state.hidden.includes(name)) write2({ order: state.order, hidden: state.hidden.filter((other) => other !== name) });
}
onAccountChange(() => {
  version += 1;
  epoch += 1;
  readQueued = false;
  set(INITIAL);
  if (listeners.size > 0) load();
});
function subscribe(listener) {
  listeners.add(listener);
  if (listeners.size === 1) {
    window.addEventListener(AGENTS_CHANGED_EVENT, load);
    window.addEventListener("focus", load);
    load();
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size > 0) return;
    window.removeEventListener(AGENTS_CHANGED_EVENT, load);
    window.removeEventListener("focus", load);
  };
}
var snapshot = () => state;
var serverSnapshot = () => INITIAL;
function useTimsList() {
  return useSyncExternalStore(subscribe, snapshot, serverSnapshot);
}

// src/bots-rail.tsx
var AGENT_MENU_SLOT = "agent.menu.item";
var PROJECT_GROUP = "project:";
function projectLabel(project) {
  return project.name?.trim() || project.slug;
}
var byLabel = (a, b) => compareText(agentLabel2(a), agentLabel2(b)) || compareText(a.name, b.name);
function groupBots(bots, teams, projects = [], order = []) {
  const ranks = new Map(order.map((name, rank) => [name, rank]));
  const rankOf = (bot) => ranks.get(bot.name) ?? ranks.size;
  const byOrder = (a, b) => rankOf(a) - rankOf(b) || byLabel(a, b);
  const byTeam = /* @__PURE__ */ new Map();
  const byProject = /* @__PURE__ */ new Map();
  const main = mainBotOf(bots);
  for (const bot of bots) {
    if (bot.name === main) continue;
    if (bot.project) {
      const slug = bot.project.toLowerCase();
      const list2 = byProject.get(slug);
      if (list2) list2.push(bot);
      else byProject.set(slug, [bot]);
      continue;
    }
    const key = bot.team ?? NO_TEAM;
    const list = byTeam.get(key);
    if (list) list.push(bot);
    else byTeam.set(key, [bot]);
  }
  const sorted = [...teams].sort((a, b) => compareText(a.name, b.name));
  const groups = sorted.map((team) => ({
    key: team.id,
    team,
    project: null,
    bots: (byTeam.get(team.id) ?? []).sort(byOrder)
  }));
  const known = new Set(sorted.map((team) => team.id));
  const loose = [...byTeam.entries()].filter(([key]) => key === NO_TEAM || !known.has(key)).flatMap(([, list]) => list).sort(byOrder);
  if (loose.length > 0) groups.push({ key: NO_TEAM, team: null, project: null, bots: loose });
  const knownProjects = new Map(projects.map((project) => [project.slug.toLowerCase(), project]));
  const projectGroups = [...byProject.entries()].map(([slug, list]) => ({ slug, list, project: knownProjects.get(slug) ?? { slug: list[0]?.project ?? slug } })).sort((a, b) => compareText(projectLabel(a.project), projectLabel(b.project))).map(({ slug, list, project }) => ({
    key: `${PROJECT_GROUP}${slug}`,
    team: null,
    project,
    bots: list.sort(byOrder)
  }));
  return [...groups, ...projectGroups];
}
var fold = (s) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
function botMatches(bot, query) {
  const q = fold(query.trim());
  if (q.length === 0) return true;
  return fold(agentLabel2(bot)).includes(q) || fold(bot.name).includes(q) || fold(bot.role ?? "").includes(q);
}
function visibleGroups(groups, query) {
  const q = fold(query.trim());
  if (q.length === 0) return [...groups];
  return groups.map((group) => {
    const named = group.project && (fold(projectLabel(group.project)).includes(q) || fold(group.project.slug).includes(q));
    return named ? group : { ...group, bots: group.bots.filter((bot) => botMatches(bot, query)) };
  }).filter((group) => group.bots.length > 0);
}
var RAIL_TIP = "rounded-md bg-popover px-2 py-1 text-[11.5px] font-medium text-popover-foreground shadow-elev-2";
function RailTip({ label, children }) {
  return /* @__PURE__ */ createElement3(Tooltip, null, /* @__PURE__ */ createElement3(TooltipTrigger, { asChild: true }, children), /* @__PURE__ */ createElement3(TooltipContent, { side: "top", sideOffset: 6, className: RAIL_TIP }, label));
}
var ICON_BUTTON = "grid size-8 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-background hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
var BOT_DRAG_TYPE = "application/x-timon-bot";
function gapIn(section, dragged, pointer) {
  const list = section.querySelector("[data-bot-list]");
  if (!list) return null;
  const rows = Array.from(list.querySelectorAll("[data-bot-row]")).filter((row) => row.dataset.botRow !== dragged).map((row) => row.getBoundingClientRect());
  const index = gapAt(rows.map((row) => row.top + row.height / 2), pointer);
  const before = rows[index - 1];
  const after = rows[index];
  const at = before && after ? (before.bottom + after.top) / 2 : before ? before.bottom + 1 : after ? after.top - 1 : null;
  return { index, at: at === null ? null : at - list.getBoundingClientRect().top };
}
function atPointer(e) {
  return { x: e.clientX, y: e.clientY, align: "start" };
}
function atButton(el) {
  const r = el.getBoundingClientRect();
  return { x: r.right, y: r.bottom, align: "end" };
}
function claim(e) {
  e.preventDefault();
  e.stopPropagation();
}
function MoreButton({ label, open, onOpen, className }) {
  const wasOpen = useRef(false);
  return /* @__PURE__ */ createElement3(
    "button",
    {
      type: "button",
      "aria-label": label,
      "aria-haspopup": "menu",
      "aria-expanded": open,
      "data-open": open,
      onPointerDown: () => {
        wasOpen.current = open;
      },
      onClick: (e) => {
        e.stopPropagation();
        if (wasOpen.current) {
          wasOpen.current = false;
          return;
        }
        onOpen(atButton(e.currentTarget));
      },
      className: cn(
        "grid size-7 shrink-0 place-items-center rounded-md text-muted-foreground opacity-0 transition-opacity hover:bg-background hover:text-foreground focus-visible:opacity-100 group-hover:opacity-100 data-[open=true]:opacity-100 [@media_(pointer:coarse)]:opacity-100",
        className
      )
    },
    /* @__PURE__ */ createElement3(Ellipsis, { className: "size-4" })
  );
}
var ITEM_ICON = `mr-2 size-3.5 ${MENU_DIMMED}`;
function RailMenuView({ menu, teams, list, onClose, onMove, onEditTeam, onNewBot, onNewTeam, onChanged }) {
  const [page, setPage] = useState2("root");
  const pluginEntries = useSlotEntries(AGENT_MENU_SLOT).length > 0;
  const anchor = /* @__PURE__ */ createElement3(DropdownMenuTrigger, { asChild: true }, /* @__PURE__ */ createElement3("span", { "aria-hidden": true, className: "pointer-events-none fixed size-0", style: { left: menu.x, top: menu.y } }));
  let body;
  if (menu.kind === "bot" && page === "teams") {
    const { bot } = menu;
    body = /* @__PURE__ */ createElement3(Fragment, null, /* @__PURE__ */ createElement3(DropdownMenuItem, { onSelect: (e) => {
      e.preventDefault();
      setPage("root");
    } }, /* @__PURE__ */ createElement3(ChevronLeft, { className: ITEM_ICON }), t("bots.back")), /* @__PURE__ */ createElement3(DropdownMenuLabel, { className: "text-[11px] font-normal text-muted-foreground" }, t("bots.moveToTeam")), teams.map((team) => /* @__PURE__ */ createElement3(DropdownMenuItem, { key: team.id, disabled: team.id === bot.team, onSelect: () => onMove(bot, team.id) }, /* @__PURE__ */ createElement3("span", { className: "min-w-0 flex-1 truncate" }, team.name), team.id === bot.team && /* @__PURE__ */ createElement3(Check, { className: "ml-2 size-3.5" }))));
  } else if (menu.kind === "bot") {
    const { bot, pinned } = menu;
    const teamable = !pinned && !bot.project;
    const canMove = teamable && teams.length > 0;
    const canLeave = teamable && !!bot.team;
    body = /* @__PURE__ */ createElement3(Fragment, null, canMove && /* @__PURE__ */ createElement3(DropdownMenuItem, { onSelect: (e) => {
      e.preventDefault();
      setPage("teams");
    } }, /* @__PURE__ */ createElement3(UsersRound, { className: ITEM_ICON }), /* @__PURE__ */ createElement3("span", { className: "flex-1" }, t("bots.moveToTeam")), /* @__PURE__ */ createElement3(ChevronRight, { className: cn("ml-2 size-3.5", MENU_DIMMED) })), canLeave && /* @__PURE__ */ createElement3(DropdownMenuItem, { onSelect: () => onMove(bot, null) }, /* @__PURE__ */ createElement3(UserMinus, { className: ITEM_ICON }), t("bots.leaveTeam")), list && /* @__PURE__ */ createElement3(Fragment, null, (canMove || canLeave) && /* @__PURE__ */ createElement3("div", { "aria-hidden": true, className: "h-1.5" }), /* @__PURE__ */ createElement3(DropdownMenuItem, { disabled: !list.up, onSelect: (e) => {
      e.preventDefault();
      list.up?.();
    } }, /* @__PURE__ */ createElement3(ArrowUp, { className: ITEM_ICON }), t("bots.moveUp")), /* @__PURE__ */ createElement3(DropdownMenuItem, { disabled: !list.down, onSelect: (e) => {
      e.preventDefault();
      list.down?.();
    } }, /* @__PURE__ */ createElement3(ArrowDown, { className: ITEM_ICON }), t("bots.moveDown")), /* @__PURE__ */ createElement3(DropdownMenuItem, { disabled: !list.remove, onSelect: () => list.remove?.() }, /* @__PURE__ */ createElement3(EyeOff, { className: ITEM_ICON }), t("bots.removeFromList"))), list && pluginEntries && /* @__PURE__ */ createElement3("div", { "aria-hidden": true, className: "h-1.5" }), /* @__PURE__ */ createElement3(AgentMenuSlot, { agent: { name: bot.name, role: bot.role ?? null } }));
  } else {
    body = null;
  }
  return /* @__PURE__ */ createElement3(DropdownMenu, { modal: false, open: true, onOpenChange: (open) => {
    if (!open) onClose();
  } }, typeof document === "undefined" ? anchor : createPortal(anchor, document.body), /* @__PURE__ */ createElement3(
    DropdownMenuContent,
    {
      align: menu.align,
      sideOffset: 4,
      className: "w-56",
      onCloseAutoFocus: (e) => e.preventDefault()
    },
    /* @__PURE__ */ createElement3(Scope, null, body, menu.kind === "team" && /* @__PURE__ */ createElement3(TeamItems, { team: menu.team, onEditTeam, onChanged }), menu.kind === "blank" && /* @__PURE__ */ createElement3(BlankItems, { onNewBot, onNewTeam }))
  ));
}
function TeamItems({ team, onEditTeam, onChanged }) {
  return /* @__PURE__ */ createElement3(Fragment, null, /* @__PURE__ */ createElement3(DropdownMenuItem, { onSelect: () => onEditTeam(team) }, /* @__PURE__ */ createElement3(Pencil, { className: ITEM_ICON }), t("bots.renameTeam")), /* @__PURE__ */ createElement3(DropdownMenuItem, { variant: "destructive", onSelect: () => {
    void removeTeam(team, onChanged);
  } }, /* @__PURE__ */ createElement3(Trash2, { className: "mr-2 size-3.5" }), t("bots.deleteTeam")));
}
function BlankItems({ onNewBot, onNewTeam }) {
  return /* @__PURE__ */ createElement3(Fragment, null, /* @__PURE__ */ createElement3(DropdownMenuItem, { onSelect: onNewBot }, /* @__PURE__ */ createElement3(Plus, { className: ITEM_ICON }), t("bots.newBot")), /* @__PURE__ */ createElement3(DropdownMenuItem, { onSelect: onNewTeam }, /* @__PURE__ */ createElement3(UsersRound, { className: ITEM_ICON }), t("bots.newTeam")));
}
function BotFace({ bot, state: state2, size, project }) {
  const identity = agentIdentity(bot, project ? { color: project.color ?? null, icon: project.icon ?? null } : null);
  return state2 ? /* @__PURE__ */ createElement3(ActiveAgentAvatar, { identity, state: state2, size }) : /* @__PURE__ */ createElement3(AgentAvatar, { identity, size, roleBadge: false });
}
function MainBot({ bot, selected, state: state2, menuOpen, onSelect, onMenu }) {
  return /* @__PURE__ */ createElement3(
    "div",
    {
      className: cn(
        "group relative mx-2 rounded-2xl transition-colors hover:bg-muted/40",
        selected && "bg-muted/70 hover:bg-muted/70"
      ),
      onContextMenu: menuOpen === null ? void 0 : (e) => {
        claim(e);
        onMenu(atPointer(e));
      }
    },
    /* @__PURE__ */ createElement3(
      "button",
      {
        type: "button",
        onClick: () => onSelect(bot.name),
        className: "flex w-full flex-col items-center gap-2.5 rounded-2xl px-3 pb-4 pt-5 text-center outline-none focus-visible:ring-2 focus-visible:ring-ring"
      },
      /* @__PURE__ */ createElement3(BotFace, { bot, state: state2, size: "xl" }),
      /* @__PURE__ */ createElement3("span", { className: "min-w-0 max-w-full" }, /* @__PURE__ */ createElement3("span", { className: "block truncate text-[14px] font-semibold text-foreground" }, agentLabel2(bot)), bot.role && /* @__PURE__ */ createElement3("span", { className: "block truncate text-[11px] text-muted-foreground" }, bot.role))
    ),
    menuOpen !== null && /* @__PURE__ */ createElement3(MoreButton, { label: t("bots.botMenu", { name: agentLabel2(bot) }), open: menuOpen, onOpen: onMenu, className: "absolute right-2 top-2" })
  );
}
function BotRow({ bot, project, selected, state: state2, menuOpen, draggable, onSelect, onMenu, onDragState }) {
  return /* @__PURE__ */ createElement3(
    "div",
    {
      "data-bot-row": bot.name,
      draggable,
      onDragStart: draggable ? (e) => {
        e.dataTransfer.setData(BOT_DRAG_TYPE, bot.name);
        e.dataTransfer.effectAllowed = "move";
        onDragState(true);
      } : void 0,
      onDragEnd: draggable ? () => onDragState(false) : void 0,
      className: cn(
        "group mx-2 flex items-center gap-1 rounded-xl pr-1.5 transition-colors hover:bg-muted/40",
        selected && "bg-muted/70 hover:bg-muted/70"
      ),
      onContextMenu: (e) => {
        claim(e);
        onMenu(atPointer(e));
      }
    },
    /* @__PURE__ */ createElement3(
      "span",
      {
        role: "button",
        tabIndex: 0,
        onClick: () => onSelect(bot.name),
        onKeyDown: (e) => {
          if (e.key !== "Enter" && e.key !== " ") return;
          e.preventDefault();
          onSelect(bot.name);
        },
        className: "flex min-w-0 flex-1 cursor-pointer select-none items-center gap-3 rounded-xl py-1.5 pl-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
      },
      /* @__PURE__ */ createElement3(BotFace, { bot, state: state2, size: "lg", project }),
      /* @__PURE__ */ createElement3("span", { className: "min-w-0 flex-1" }, /* @__PURE__ */ createElement3("span", { className: "block truncate text-[13px] font-medium text-foreground" }, agentLabel2(bot)), bot.role && /* @__PURE__ */ createElement3("span", { className: "block truncate text-[11px] text-muted-foreground" }, bot.role))
    ),
    /* @__PURE__ */ createElement3(MoreButton, { label: t("bots.botMenu", { name: agentLabel2(bot) }), open: menuOpen, onOpen: onMenu })
  );
}
function RemovedBots({ bots, projects, open, onToggle }) {
  return /* @__PURE__ */ createElement3("section", { "aria-label": t("bots.removedTims"), className: "pb-1" }, /* @__PURE__ */ createElement3(
    "button",
    {
      type: "button",
      onClick: onToggle,
      "aria-expanded": open,
      className: "flex w-full items-center gap-1.5 rounded-md pb-1 pl-4 pr-4 pt-4 text-left text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
    },
    /* @__PURE__ */ createElement3(EyeOff, { "aria-hidden": true, className: "size-3.5 shrink-0" }),
    /* @__PURE__ */ createElement3("span", { className: "min-w-0 flex-1 truncate text-[11px] font-medium" }, t("bots.removedTims")),
    /* @__PURE__ */ createElement3("span", { className: "shrink-0 text-[10.5px] tabular-nums" }, bots.length),
    /* @__PURE__ */ createElement3(ChevronDown, { "aria-hidden": true, className: cn("size-3.5 shrink-0 transition-transform", !open && "-rotate-90") })
  ), open && /* @__PURE__ */ createElement3("div", { className: "flex flex-col gap-0.5" }, bots.map((bot) => {
    const slug = bot.project?.toLowerCase();
    const project = slug ? projects.find((p) => p.slug.toLowerCase() === slug) ?? null : null;
    return /* @__PURE__ */ createElement3("div", { key: bot.name, "data-removed-bot": bot.name, className: "mx-2 flex items-center gap-3 rounded-xl py-1.5 pl-2 pr-1.5" }, /* @__PURE__ */ createElement3("span", { className: "opacity-60" }, /* @__PURE__ */ createElement3(BotFace, { bot, state: void 0, size: "lg", project })), /* @__PURE__ */ createElement3("span", { className: "min-w-0 flex-1" }, /* @__PURE__ */ createElement3("span", { className: "block truncate text-[13px] font-medium text-muted-foreground" }, agentLabel2(bot)), bot.role && /* @__PURE__ */ createElement3("span", { className: "block truncate text-[11px] text-muted-foreground" }, bot.role)), /* @__PURE__ */ createElement3(RailTip, { label: t("bots.addBack") }, /* @__PURE__ */ createElement3("button", { type: "button", "aria-label": t("bots.addBackNamed", { name: agentLabel2(bot) }), onClick: () => showTim(bot.name), className: ICON_BUTTON }, /* @__PURE__ */ createElement3(Eye, { className: "size-4" }))));
  })));
}
function ProjectPicto({ project, color }) {
  const icon = project.icon?.trim() || null;
  if (icon && isIconUrl(icon)) {
    return /* @__PURE__ */ createElement3("img", { src: icon, alt: "", className: "size-3.5 shrink-0 rounded-sm object-contain" });
  }
  if (icon) return /* @__PURE__ */ createElement3("span", { "aria-hidden": true, className: "w-3.5 shrink-0 text-center text-[12px] leading-none" }, icon);
  return /* @__PURE__ */ createElement3(Folder, { "aria-hidden": true, className: "size-3.5 shrink-0 text-[var(--accent)] dark:text-[var(--accent-dark)]", style: accentVars(color) });
}
function ProjectHeading({ project, collapsed, count, onToggle }) {
  const label = projectLabel(project);
  const color = project.color || autoColor(label);
  return /* @__PURE__ */ createElement3(
    "button",
    {
      type: "button",
      onClick: onToggle,
      "aria-expanded": !collapsed,
      "aria-label": t(collapsed ? "bots.expandProject" : "bots.collapseProject", { project: label }),
      className: "group flex w-full items-center gap-1.5 rounded-md pb-1 pl-4 pr-4 pt-4 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
    },
    /* @__PURE__ */ createElement3(ProjectPicto, { project, color }),
    /* @__PURE__ */ createElement3(
      "span",
      {
        className: "min-w-0 flex-1 truncate text-[11px] font-medium text-[var(--accent)] dark:text-[var(--accent-dark)]",
        style: accentVars(color)
      },
      label
    ),
    collapsed && /* @__PURE__ */ createElement3("span", { className: "shrink-0 text-[10.5px] tabular-nums text-muted-foreground" }, count),
    /* @__PURE__ */ createElement3(
      ChevronDown,
      {
        "aria-hidden": true,
        className: cn("size-3.5 shrink-0 text-muted-foreground transition-transform", collapsed && "-rotate-90")
      }
    )
  );
}
var COLLAPSED_KEY = "timon.bots.collapsedProjects";
function useCollapsedProjects() {
  const [collapsed, setCollapsed] = useState2(() => /* @__PURE__ */ new Set());
  useEffect2(() => {
    try {
      const raw = machineLocalStorage()?.getItem(COLLAPSED_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      if (Array.isArray(parsed)) setCollapsed(new Set(parsed.filter((v) => typeof v === "string")));
    } catch {
    }
  }, []);
  const toggle = (key) => {
    const next = new Set(collapsed);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    setCollapsed(next);
    try {
      machineLocalStorage()?.setItem(COLLAPSED_KEY, JSON.stringify([...next]));
    } catch {
    }
  };
  return [collapsed, toggle];
}
function TeamHeading({ team, menuOpen, onMenu }) {
  return /* @__PURE__ */ createElement3(
    "div",
    {
      className: "group flex items-center gap-1 pb-1 pl-4 pr-3.5 pt-4",
      onContextMenu: (e) => {
        claim(e);
        onMenu(atPointer(e));
      }
    },
    /* @__PURE__ */ createElement3("span", { className: "min-w-0 flex-1 truncate text-[11px] font-medium text-muted-foreground" }, team.name),
    /* @__PURE__ */ createElement3(MoreButton, { label: t("bots.teamMenu", { team: team.name }), open: menuOpen, onOpen: onMenu, className: "size-6" })
  );
}
function BotsRail({
  bots,
  teams,
  projects = [],
  selected,
  states,
  onSelect,
  onChanged,
  headerActions
}) {
  const [query, setQuery] = useState2("");
  const [editing, setEditing] = useState2(null);
  const [menu, setMenu] = useState2(null);
  const [held, setHeld] = useState2(null);
  const [dropOn, setDropOn] = useState2(null);
  const [collapsed, toggleCollapsed] = useCollapsedProjects();
  const [removedOpen, setRemovedOpen] = useState2(false);
  const { order, hidden, ready, settled } = useTimsList();
  const pluginEntries = useSlotEntries(AGENT_MENU_SLOT).length > 0;
  const searching = query.trim().length > 0;
  const mainName = mainBotOf(bots);
  const off = new Set(hidden.filter((name) => name !== mainName));
  const listed = bots.filter((bot) => !off.has(bot.name));
  const removed = bots.filter((bot) => off.has(bot.name) && botMatches(bot, query)).sort(byLabel);
  const groups = settled ? visibleGroups(groupBots(listed, teams, projects, order), query) : [];
  const main = bots.find((bot) => bot.name === mainName && botMatches(bot, query)) ?? null;
  const namedTeams = teams.length > 0;
  const nothing = settled && !main && groups.length === 0 && removed.length === 0;
  const homeOfHeld = held === null ? null : groups.find((group) => group.bots.some((bot) => bot.name === held)) ?? null;
  const orderable = (group) => ready && !searching && !(group.project && collapsed.has(group.key));
  function place(group, name, index) {
    const shown = group.bots.map((bot) => bot.name);
    if (shown.indexOf(name) === index) return;
    reorderTims((stored) => placePinned(stored, shown, name, index));
  }
  function listActions(bot) {
    const group = groups.find((g) => g.bots.some((other) => other.name === bot.name));
    const at = group && orderable(group) ? group.bots.findIndex((other) => other.name === bot.name) : -1;
    return {
      up: group && at > 0 ? () => place(group, bot.name, at - 1) : null,
      down: group && at >= 0 && at < group.bots.length - 1 ? () => place(group, bot.name, at + 1) : null,
      remove: ready ? () => {
        hideTim(bot.name);
        toast3(t("bots.removedFromList", { name: agentLabel2(bot) }), {
          id: "tims-list-save",
          action: { label: t("bots.addBack"), onClick: () => showTim(bot.name) }
        });
      } : null
    };
  }
  const isOpen = (kind, id) => menu !== null && menu.kind === kind && (menu.kind === "bot" ? menu.bot.name : menu.kind === "team" ? menu.team.id : "") === id;
  async function move(bot, teamId, settle) {
    if ((bot.team ?? null) === teamId) return;
    const error = teamId === null ? bot.team ? await removeMember(bot.team, bot.name) : null : await addMember(teamId, bot.name);
    if (error) {
      toast3.error(error);
      return;
    }
    settle();
    await onChanged();
  }
  function accepts(group) {
    if (!homeOfHeld) return false;
    if (homeOfHeld.key === group.key) return orderable(group);
    return namedTeams && !group.project && !homeOfHeld.project;
  }
  function onSectionDragOver(e, group) {
    if (held === null || !e.dataTransfer.types.includes(BOT_DRAG_TYPE) || !accepts(group)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    const gap = orderable(group) ? gapIn(e.currentTarget, held, e.clientY) : null;
    if (dropOn?.key === group.key && dropOn.gap?.index === gap?.index && dropOn.gap?.at === gap?.at) return;
    setDropOn({ key: group.key, gap });
  }
  function onSectionDrop(e, group) {
    const bot = bots.find((b) => b.name === held);
    if (!bot || !e.dataTransfer.types.includes(BOT_DRAG_TYPE) || !accepts(group)) return;
    e.preventDefault();
    const gap = orderable(group) ? gapIn(e.currentTarget, bot.name, e.clientY) : null;
    const settle = () => {
      if (gap) place(group, bot.name, gap.index);
    };
    if (homeOfHeld?.key === group.key) settle();
    else void move(bot, group.team?.id ?? null, settle);
    setDropOn(null);
    setHeld(null);
  }
  function newBot() {
    openAgentEditor({ isNew: true });
  }
  return /* @__PURE__ */ createElement3(
    "div",
    {
      className: "flex h-full min-h-0 flex-col",
      onContextMenu: (e) => {
        if (e.target.closest('input, textarea, [contenteditable="true"]')) return;
        claim(e);
        setMenu({ kind: "blank", ...atPointer(e) });
      }
    },
    headerActions && /* @__PURE__ */ createElement3("div", { className: "flex justify-end px-2 pt-1.5" }, headerActions),
    /* @__PURE__ */ createElement3("div", { className: "min-h-0 flex-1 overflow-y-auto pb-2 pt-2" }, main && /* @__PURE__ */ createElement3(
      MainBot,
      {
        bot: main,
        selected: selected === main.name,
        state: states.get(main.name),
        menuOpen: pluginEntries ? isOpen("bot", main.name) : null,
        onSelect,
        onMenu: (place2) => setMenu({ kind: "bot", bot: main, pinned: true, ...place2 })
      }
    ), groups.map((group) => {
      const folded = !!group.project && !searching && collapsed.has(group.key);
      const rows = folded ? group.bots.filter((bot) => bot.name === selected) : group.bots;
      const drop = held !== null && dropOn?.key === group.key ? dropOn : null;
      const draggable = orderable(group) && group.bots.length > 1 || namedTeams && !group.project;
      return /* @__PURE__ */ createElement3(
        "section",
        {
          key: group.key,
          "aria-label": group.project ? projectLabel(group.project) : group.team ? group.team.name : t("bots.noTeam"),
          "data-drop-target": drop !== null || void 0,
          className: cn("rounded-xl pb-1 transition-colors", drop && homeOfHeld?.key !== group.key && "bg-muted/60"),
          onDragOver: (e) => onSectionDragOver(e, group),
          onDragLeave: (e) => {
            if (!e.currentTarget.contains(e.relatedTarget)) setDropOn((on) => on?.key === group.key ? null : on);
          },
          onDrop: (e) => onSectionDrop(e, group)
        },
        group.project ? /* @__PURE__ */ createElement3(
          ProjectHeading,
          {
            project: group.project,
            collapsed: folded,
            count: group.bots.length,
            onToggle: () => toggleCollapsed(group.key)
          }
        ) : group.team ? /* @__PURE__ */ createElement3(
          TeamHeading,
          {
            team: group.team,
            menuOpen: isOpen("team", group.team.id),
            onMenu: (place2) => setMenu({ kind: "team", team: group.team, ...place2 })
          }
        ) : namedTeams ? /* @__PURE__ */ createElement3("div", { className: "pb-1 pl-4 pr-4 pt-4 text-[11px] font-medium text-muted-foreground" }, t("bots.noTeam")) : /* @__PURE__ */ createElement3("div", { "aria-hidden": true, className: "h-3" }),
        group.team && group.bots.length === 0 && /* @__PURE__ */ createElement3("p", { className: "px-4 pb-1 text-[11px] text-muted-foreground/70" }, t("bots.teamEmpty")),
        /* @__PURE__ */ createElement3("div", { "data-bot-list": "", className: "relative flex flex-col gap-0.5" }, rows.map((bot) => /* @__PURE__ */ createElement3(
          BotRow,
          {
            key: bot.name,
            bot,
            project: group.project,
            selected: selected === bot.name,
            state: states.get(bot.name),
            menuOpen: isOpen("bot", bot.name),
            draggable,
            onSelect,
            onMenu: (at) => setMenu({ kind: "bot", bot, pinned: false, ...at }),
            onDragState: (on) => {
              setHeld(on ? bot.name : null);
              if (!on) setDropOn(null);
            }
          }
        )), drop?.gap && drop.gap.at !== null && /* @__PURE__ */ createElement3(
          "span",
          {
            "aria-hidden": true,
            className: "pointer-events-none absolute inset-x-2 z-10 h-0.5 rounded-full bg-primary",
            style: { top: drop.gap.at - 1 }
          }
        ))
      );
    }), settled && removed.length > 0 && /* @__PURE__ */ createElement3(TooltipProvider, { delayDuration: 300 }, /* @__PURE__ */ createElement3(RemovedBots, { bots: removed, projects, open: removedOpen || searching, onToggle: () => setRemovedOpen((open) => !open) })), nothing && searching && /* @__PURE__ */ createElement3("p", { className: "px-4 pt-6 text-center text-[12px] text-muted-foreground" }, t("bots.noMatch"))),
    menu && /* @__PURE__ */ createElement3(
      RailMenuView,
      {
        key: `${menu.kind}:${menu.x}:${menu.y}`,
        menu,
        teams: [...teams].sort((a, b) => compareText(a.name, b.name)),
        list: menu.kind === "bot" && !menu.pinned ? listActions(menu.bot) : null,
        onClose: () => setMenu(null),
        onMove: (bot, teamId) => {
          void move(bot, teamId, () => reorderTims((stored) => stored.filter((name) => name !== bot.name)));
        },
        onEditTeam: (team) => setEditing({ team }),
        onNewBot: newBot,
        onNewTeam: () => setEditing({ team: null }),
        onChanged
      }
    ),
    /* @__PURE__ */ createElement3(TooltipProvider, { delayDuration: 300 }, /* @__PURE__ */ createElement3("div", { className: "p-2" }, /* @__PURE__ */ createElement3("div", { className: "flex items-center gap-0.5 rounded-xl bg-muted/50 p-1" }, /* @__PURE__ */ createElement3("label", { className: "flex min-w-0 flex-1 items-center gap-2 rounded-lg pl-2 pr-1 focus-within:bg-background" }, /* @__PURE__ */ createElement3(Search, { className: "size-3.5 shrink-0 text-muted-foreground", "aria-hidden": true }), /* @__PURE__ */ createElement3(
      "input",
      {
        type: "search",
        value: query,
        onChange: (e) => setQuery(e.target.value),
        onKeyDown: (e) => {
          if (e.key === "Escape") setQuery("");
        },
        placeholder: t("bots.search"),
        "aria-label": t("bots.search"),
        className: "h-8 min-w-0 flex-1 bg-transparent text-[12.5px] text-foreground outline-none placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:hidden [@media_(pointer:coarse)]:text-[16px]"
      }
    ), query && /* @__PURE__ */ createElement3(RailTip, { label: t("bots.clearSearch") }, /* @__PURE__ */ createElement3("button", { type: "button", "aria-label": t("bots.clearSearch"), onClick: () => setQuery(""), className: "grid size-5 shrink-0 place-items-center rounded text-muted-foreground hover:text-foreground" }, /* @__PURE__ */ createElement3(X, { className: "size-3" })))), /* @__PURE__ */ createElement3(RailTip, { label: t("bots.newBot") }, /* @__PURE__ */ createElement3(
      Link,
      {
        prefetch: false,
        href: "/edit?new=1",
        "aria-label": t("bots.newBot"),
        onClick: (e) => {
          e.preventDefault();
          newBot();
        },
        className: ICON_BUTTON
      },
      /* @__PURE__ */ createElement3(Plus, { className: "size-4" })
    )), /* @__PURE__ */ createElement3(RailTip, { label: t("bots.newTeam") }, /* @__PURE__ */ createElement3(
      "button",
      {
        type: "button",
        "aria-label": t("bots.newTeam"),
        onClick: () => setEditing({ team: null }),
        className: ICON_BUTTON
      },
      /* @__PURE__ */ createElement3(UsersRound, { className: "size-4" })
    )), /* @__PURE__ */ createElement3(SlotRegion, { name: "bots.rail.action", className: "flex items-center gap-0.5 empty:hidden" })))),
    /* @__PURE__ */ createElement3(TeamDialog, { open: editing !== null, editing, onClose: () => setEditing(null), onChanged })
  );
}

// src/use-bots.ts
import { useSyncExternalStore as useSyncExternalStore2 } from "react";
import { AGENTS_CHANGED_EVENT as AGENTS_CHANGED_EVENT2, isGlobalAgent, sharedGet } from "@timon/system";
function isBotsViewAgent(bot, mainName) {
  if (bot.ephemeral) return false;
  return bot.name === mainName || !isGlobalAgent(bot.name);
}
function linkedBot(bots, asked) {
  const wanted = asked?.trim().toLowerCase();
  if (!wanted) return null;
  return bots.find((bot) => bot.name.toLowerCase() === wanted) ?? null;
}
var INITIAL2 = { bots: [], teams: [], projects: [], loading: true };
var snapshot2 = INITIAL2;
var subscribers = /* @__PURE__ */ new Set();
var epoch2 = 0;
var running = null;
var queued = null;
function publish(next) {
  snapshot2 = next;
  for (const fn of subscribers) fn();
}
async function read() {
  const at = epoch2;
  const [agentsRes, teamsRes, projectsRes] = await Promise.all([
    sharedGet("/api/ui/agents").catch(() => null),
    fetch("/api/ui/teams", { cache: "no-store" }).catch(() => null),
    fetch("/api/ui/projects", { cache: "no-store" }).catch(() => null)
  ]);
  let { bots, teams, projects } = snapshot2;
  try {
    if (agentsRes?.ok) {
      const json = await agentsRes.json();
      const all = json.agents ?? [];
      const mainName = mainBotOf(all);
      bots = all.filter((b) => isBotsViewAgent(b, mainName));
    }
    if (teamsRes?.ok) {
      const json = await teamsRes.json();
      teams = json.teams ?? [];
    }
    if (projectsRes?.ok) {
      const json = await projectsRes.json();
      projects = json.projects ?? [];
    }
  } catch {
  }
  if (at !== epoch2) return;
  publish({ bots, teams, projects, loading: false });
}
function refresh() {
  if (!running) {
    running = read().finally(() => {
      running = null;
    });
    return running;
  }
  queued ??= running.then(() => {
    queued = null;
    return refresh();
  });
  return queued;
}
function onAgentsChanged() {
  void refresh();
}
function subscribe2(fn) {
  subscribers.add(fn);
  if (subscribers.size === 1) {
    window.addEventListener(AGENTS_CHANGED_EVENT2, onAgentsChanged);
    void refresh();
  }
  return () => {
    subscribers.delete(fn);
    if (subscribers.size > 0) return;
    window.removeEventListener(AGENTS_CHANGED_EVENT2, onAgentsChanged);
    epoch2 += 1;
    snapshot2 = INITIAL2;
  };
}
var getSnapshot = () => snapshot2;
var getServerSnapshot = () => INITIAL2;
function useBots() {
  const { bots, teams, projects, loading } = useSyncExternalStore2(subscribe2, getSnapshot, getServerSnapshot);
  return { bots, teams, projects, loading, refresh };
}

// src/bots-rail-widget.tsx
function useBotStates() {
  const active = useActiveAgents();
  return useMemo(() => {
    const map = /* @__PURE__ */ new Map();
    for (const agent of active) map.set(agent.name, agent.state);
    return map;
  }, [active]);
}
function useBotPick(after) {
  const router = useRouter();
  const pathname = usePathname();
  const bus = useIslandBus();
  const inIsland = useInIsland();
  return useCallback((name) => {
    const href = pickBot({ agent: name, pathname, bus, inIsland });
    if (href) router.push(href);
    after?.();
  }, [router, pathname, bus, inIsland, after]);
}
function BotsRailWidget({ handle, className }) {
  const pathname = usePathname();
  const params = useSearchParams();
  const { bots, teams, projects, refresh: refresh2 } = useBots();
  const states = useBotStates();
  const pick = useBotPick();
  const selected = pathname === BOTS_ROUTE ? params.get("agent") : null;
  return /* @__PURE__ */ createElement4("div", { className: cn2("flex h-full min-h-0 flex-col", className) }, /* @__PURE__ */ createElement4(
    BotsRail,
    {
      bots,
      teams,
      projects,
      selected,
      states,
      onSelect: pick,
      onChanged: refresh2,
      headerActions: handle
    }
  ));
}

export {
  CloisonnementStrip,
  mainBotOf,
  BotsRail,
  linkedBot,
  useBots,
  useBotStates,
  useBotPick,
  BotsRailWidget
};
