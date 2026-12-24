// src/company-view.tsx
import { createElement, Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChatLink, chatHref, openAgentEditor, sharedGet, useAgentLabels } from "@timon/system";

// src/model.ts
import { mainAgentOf, resolveHierarchy } from "@timon/system";
var CARD_WIDTH = 224;
var CARD_HEIGHT = 104;
var SIBLING_GAP = 32;
var LEVEL_GAP = 56;
function readOrganization(raw) {
  const value = raw && typeof raw === "object" ? raw.positions : null;
  const positions = /* @__PURE__ */ Object.create(null);
  if (value && typeof value === "object" && !Array.isArray(value)) {
    for (const [name, rawPosition] of Object.entries(value)) {
      if (!name.trim() || !rawPosition || typeof rawPosition !== "object") continue;
      const position = rawPosition;
      const clean = {};
      if (typeof position.title === "string") clean.title = position.title.trim().slice(0, 80);
      if (position.manager === null) clean.manager = null;
      else if (typeof position.manager === "string" && position.manager.trim()) clean.manager = position.manager.trim();
      positions[name] = clean;
    }
  }
  return { version: 1, positions };
}
function companyMembers(agents, organization, workspaces = []) {
  const names = new Set(agents.filter((a) => typeof a?.name === "string" && a.name.trim()).map((a) => a.name));
  const byId = /* @__PURE__ */ new Map();
  const repaired = /* @__PURE__ */ new Set();
  const main = mainAgentOf(agents.filter((a) => names.has(a?.name)), workspaces.map((w) => w.lead_agent));
  const { parentOf } = resolveHierarchy(agents.filter((a) => names.has(a?.name)), workspaces, main);
  for (const agent of agents) {
    if (!names.has(agent?.name) || byId.has(agent.name)) continue;
    const saved = organization.positions[agent.name];
    const parent = parentOf.get(agent.name) ?? null;
    let manager = parent?.kind === "agent" ? parent.id : parent && main && main !== agent.name ? main : null;
    if (manager && (manager === agent.name || !names.has(manager))) {
      repaired.add(agent.name);
      manager = null;
    }
    byId.set(agent.name, { id: agent.name, title: saved?.title || (agent.name === main ? "CEO" : agent.role || "Agent"), manager, project: agent.project ?? null });
  }
  const complete = /* @__PURE__ */ new Set();
  for (const id of [...byId.keys()].sort()) {
    const path = /* @__PURE__ */ new Set();
    let current = id;
    while (current && !complete.has(current)) {
      if (path.has(current)) {
        byId.get(current).manager = null;
        repaired.add(current);
        break;
      }
      path.add(current);
      current = byId.get(current)?.manager ?? null;
    }
    for (const name of path) complete.add(name);
  }
  return { members: [...byId.values()].sort((a, b) => a.id.localeCompare(b.id)), repaired: [...repaired] };
}
function canReportTo(members, agent, manager) {
  if (manager === null) return true;
  const byId = new Map(members.map((member) => [member.id, member]));
  if (!byId.has(agent) || !byId.has(manager)) return false;
  const seen = /* @__PURE__ */ new Set([agent]);
  let current = manager;
  while (current) {
    if (seen.has(current)) return false;
    seen.add(current);
    current = byId.get(current)?.manager ?? null;
  }
  return true;
}
function setTitle(organization, name, title) {
  return readOrganization({ positions: { ...organization.positions, [name]: { title } } });
}
function legacyManagers(agents, organization) {
  const names = new Set(agents.map((a) => a.name));
  return agents.flatMap((agent) => {
    const manager = organization.positions[agent.name]?.manager;
    if (!manager || agent.reports_to || manager === agent.name || !names.has(manager)) return [];
    return [{ agent: agent.name, manager }];
  });
}
function withoutManagers(organization) {
  const positions = /* @__PURE__ */ Object.create(null);
  for (const [name, position] of Object.entries(organization.positions)) positions[name] = position.title ? { title: position.title } : {};
  return { version: 1, positions };
}
function layoutCompany(members) {
  const children = /* @__PURE__ */ new Map();
  for (const member of members) {
    const siblings = children.get(member.manager) ?? [];
    siblings.push(member);
    children.set(member.manager, siblings);
  }
  const widths = /* @__PURE__ */ new Map();
  const roots = children.get(null) ?? [];
  const widthOf = (node) => {
    const subs = children.get(node.id) ?? [];
    const width2 = Math.max(CARD_WIDTH, subs.reduce((sum, sub) => sum + widthOf(sub), 0) + Math.max(0, subs.length - 1) * SIBLING_GAP);
    widths.set(node.id, width2);
    return width2;
  };
  const width = Math.max(320, roots.reduce((sum, root) => sum + widthOf(root), 0) + Math.max(0, roots.length - 1) * SIBLING_GAP + 48);
  const nodes = [];
  let maxDepth = 0;
  const place = (node, left2, depth) => {
    const ownWidth = widths.get(node.id);
    nodes.push({ ...node, x: left2 + (ownWidth - CARD_WIDTH) / 2, y: 24 + depth * (CARD_HEIGHT + LEVEL_GAP) });
    maxDepth = Math.max(maxDepth, depth);
    const subs = children.get(node.id) ?? [];
    const childWidth = subs.reduce((sum, sub) => sum + widths.get(sub.id), 0) + Math.max(0, subs.length - 1) * SIBLING_GAP;
    let childLeft = left2 + (ownWidth - childWidth) / 2;
    for (const sub of subs) {
      place(sub, childLeft, depth + 1);
      childLeft += widths.get(sub.id) + SIBLING_GAP;
    }
  };
  let left = 24;
  for (const root of roots) {
    place(root, left, 0);
    left += widths.get(root.id) + SIBLING_GAP;
  }
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const edges = nodes.flatMap((node) => {
    const parent = node.manager ? byId.get(node.manager) : null;
    if (!parent) return [];
    const x1 = parent.x + CARD_WIDTH / 2, y1 = parent.y + CARD_HEIGHT;
    const x2 = node.x + CARD_WIDTH / 2, y2 = node.y;
    const mid = y1 + LEVEL_GAP / 2;
    return [{ id: node.id, path: `M${x1},${y1} V${mid} H${x2} V${y2}` }];
  });
  return { nodes, edges, width, height: 48 + CARD_HEIGHT + maxDepth * (CARD_HEIGHT + LEVEL_GAP) };
}

// src/strings.ts
import { createTranslator } from "@timon/ui";

// src/messages.json
var messages_default = {
  en: {
    count: "{count} agents",
    search: "Find an agent or role…",
    fit: "Fit chart",
    zoomIn: "Zoom in",
    zoomOut: "Zoom out",
    refresh: "Refresh agents",
    loading: "Loading your organization…",
    loadError: "Could not load the organization.",
    retry: "Try again",
    empty: "No agents yet. Create an agent to start your organization.",
    create: "Create an agent",
    title: "Job title",
    manager: "Reports to",
    root: "Default · project lead or main agent",
    save: "Save position",
    saving: "Saving…",
    saved: "Position saved",
    cancel: "Cancel",
    edit: "Edit {name}",
    chat: "Open chat",
    saveError: "Could not save. Your changes are still in the form.",
    invalid: "Choose a manager outside this agent’s own team.",
    hint: "Select an agent to edit its role and reporting line.",
    noMatch: "No matching agent or role.",
    repaired: "Some reporting lines were invalid. These agents are shown at the top level; select them to choose a manager.",
    report: "1 direct report",
    reports: "{count} direct reports",
    reportingTo: "Reports to {manager}",
    diagram: "Agent organization chart",
    stale: "The agent list could not be refreshed.",
    close: "Close position editor",
    heading: "Company"
  },
  fr: {
    count: "{count} agents",
    search: "Chercher un agent ou un rôle…",
    fit: "Ajuster la vue",
    zoomIn: "Zoom avant",
    zoomOut: "Zoom arrière",
    refresh: "Actualiser les agents",
    loading: "Chargement de votre organisation…",
    loadError: "Impossible de charger l’organisation.",
    retry: "Réessayer",
    empty: "Aucun agent pour le moment. Créez un agent pour commencer votre organisation.",
    create: "Créer un agent",
    title: "Poste",
    manager: "Responsable",
    root: "Par défaut · lead du projet ou agent principal",
    save: "Enregistrer le poste",
    saving: "Enregistrement…",
    saved: "Poste enregistré",
    cancel: "Annuler",
    edit: "Modifier {name}",
    chat: "Ouvrir le chat",
    saveError: "Enregistrement impossible. Vos modifications restent dans le formulaire.",
    invalid: "Choisissez un responsable en dehors de l’équipe de cet agent.",
    hint: "Sélectionnez un agent pour modifier son poste et son responsable.",
    noMatch: "Aucun agent ou rôle correspondant.",
    repaired: "Certains liens hiérarchiques étaient invalides. Ces agents apparaissent au premier niveau ; sélectionnez-les pour choisir leur responsable.",
    report: "1 collaborateur direct",
    reports: "{count} collaborateurs directs",
    reportingTo: "Responsable : {manager}",
    diagram: "Organigramme des agents",
    stale: "La liste des agents n’a pas pu être actualisée.",
    close: "Fermer l’éditeur de poste",
    heading: "Entreprise"
  }
};

// src/strings.ts
var t = createTranslator(messages_default);

// src/company-view.tsx
var ENDPOINT = "/api/ui/layout?scope=company.hierarchy";
var ROLES = ["CEO", "CTO", "COO", "CFO", "Sales", "Marketing", "SEO Expert", "Product Manager", "Developer", "Designer"];
var CSS = `
.timon-company { color:hsl(var(--foreground)); display:flex; flex-direction:column; flex:1; min-height:0; height:100%; font:13px var(--font-sans); }
.timon-company * { box-sizing:border-box; }
.timon-company button, .timon-company input, .timon-company select { font:inherit; }
.timon-company button, .timon-company .co-link { cursor:pointer; border:1px solid hsl(var(--border)); background:hsl(var(--card)); color:hsl(var(--foreground)); border-radius:6px; padding:7px 10px; text-decoration:none; }
.timon-company button:hover, .timon-company .co-link:hover { background:hsl(var(--muted)); }
.timon-company button:disabled { opacity:.5; cursor:wait; }
.timon-company :is(button,input,select,a):focus-visible { outline:2px solid hsl(var(--ring)); outline-offset:2px; }
.timon-company .co-primary { background:hsl(var(--primary)); color:hsl(var(--primary-foreground)); border-color:transparent; }
.timon-company .co-primary:hover { background:hsl(var(--primary)); filter:brightness(.95); }
.timon-company .co-toolbar { display:flex; flex-wrap:wrap; align-items:center; gap:8px; padding:12px 0; }
.timon-company h1 { font-size:16px; font-weight:600; margin:0; }
.timon-company .co-muted { color:hsl(var(--muted-foreground)); }
.timon-company .co-search { margin-left:auto; width:220px; min-width:120px; }
.timon-company input, .timon-company select { min-width:0; border:1px solid hsl(var(--input)); border-radius:6px; padding:8px; background:hsl(var(--card)); color:hsl(var(--foreground)); }
.timon-company input::placeholder { color:hsl(var(--muted-foreground)); }
.timon-company .co-search input { width:100%; }
.timon-company .co-tools { display:flex; align-items:center; gap:4px; }
.timon-company .co-tools output { min-width:40px; text-align:center; font-variant-numeric:tabular-nums; font-size:11px; }
.timon-company .co-hint { margin:10px 0; font-size:12px; color:hsl(var(--muted-foreground)); }
.timon-company .co-notice { margin:8px 0; font-size:12px; color:hsl(var(--warning)); }
.timon-company .co-error { color:hsl(var(--destructive)); margin:8px 0; }
.timon-company .co-editor { display:flex; flex-wrap:wrap; align-items:end; gap:10px; padding:12px 0; }
.timon-company .co-editor fieldset { display:contents; border:0; padding:0; margin:0; }
.timon-company .co-editor label { display:flex; flex:1; min-width:140px; flex-direction:column; gap:5px; font-size:12px; }
.timon-company .co-editor strong { flex-basis:100%; overflow-wrap:anywhere; font-weight:600; }
.timon-company .co-editor .co-error { flex-basis:100%; }
.timon-company .co-viewport { flex:1; min-height:200px; overflow:auto; overscroll-behavior:contain; }
.timon-company .co-world { position:relative; transform-origin:0 0; }
.timon-company .co-edges { position:absolute; inset:0; overflow:visible; pointer-events:none; }
.timon-company .co-node { position:absolute; display:flex; flex-direction:column; gap:5px; padding:14px 16px; text-align:left; border-radius:10px; transition:background-color 150ms,border-color 150ms; }
.timon-company .co-node[aria-pressed=true] { border-color:hsl(var(--primary)); outline:2px solid hsl(var(--primary) / .3); outline-offset:2px; }
.timon-company .co-node[data-dim=true] { opacity:.35; }
.timon-company .co-node strong { font-size:15px; font-weight:600; }
.timon-company .co-node :is(strong,span) { overflow:hidden; white-space:nowrap; text-overflow:ellipsis; width:100%; }
.timon-company .co-node small { font-size:11px; color:hsl(var(--muted-foreground)); }
.timon-company .co-empty { flex:1; display:flex; align-items:center; justify-content:center; flex-direction:column; gap:12px; padding:32px; text-align:center; }
@media(max-width:600px) { .timon-company .co-search { order:3; width:100%; margin-left:0; } .timon-company .co-tools { margin-left:auto; } .timon-company .co-editor { max-height:40dvh; overflow:auto; } }
@media (pointer: coarse) { .timon-company input, .timon-company select { font-size: 16px; } }
@media(prefers-reduced-motion:reduce) { .timon-company .co-node { transition:none; } }
`;
async function readWorkspaces(signal) {
  const res = await fetch("/api/ui/workspaces", { cache: "no-store", signal }).catch(() => null);
  if (!res?.ok) return [];
  const body = await res.json().catch(() => ({}));
  return Array.isArray(body.workspaces) ? body.workspaces : [];
}
async function writeReportsTo(agent, manager, signal) {
  const res = await fetch(`/api/ui/agents/${encodeURIComponent(agent)}/config`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ reports_to: manager }),
    signal
  }).catch(() => null);
  return !!res?.ok;
}
async function readAgents(signal) {
  const res = await sharedGet("/api/ui/agents", { signal });
  if (!res.ok) throw new Error("agents");
  const body = await res.json();
  if (!Array.isArray(body.agents)) throw new Error("agents");
  return body.agents.filter((agent) => agent && typeof agent.name === "string" && agent.name.trim());
}
function CompanyView() {
  const labelOf = useAgentLabels();
  const [agents, setAgents] = useState([]);
  const [organization, setOrganization] = useState(null);
  const [workspaces, setWorkspaces] = useState([]);
  const [error, setError] = useState(false);
  const [stale, setStale] = useState(false);
  const [revision, setRevision] = useState(0);
  const [selection, setSelection] = useState(null);
  const [draft, setDraft] = useState({ title: "", manager: "", initialManager: "" });
  const [query, setQuery] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [saved, setSaved] = useState(false);
  const [zoom, setZoom] = useState(1);
  const viewport = useRef(null);
  const fitted = useRef(true);
  const mounted = useRef(false);
  const pendingSave = useRef(null);
  useEffect(() => {
    mounted.current = true;
    const abort = new AbortController();
    setError(false);
    let loaded = false;
    let polling = false;
    void Promise.all([
      readAgents(abort.signal),
      fetch(ENDPOINT, { cache: "no-store", signal: abort.signal }).then(async (res) => {
        if (!res.ok) throw new Error("layout");
        return readOrganization((await res.json()).layout);
      }),
      readWorkspaces(abort.signal)
    ]).then(async ([roster, layout, poles]) => {
      if (abort.signal.aborted) return;
      const legacy = legacyManagers(roster, layout);
      if (legacy.length) {
        const moved = /* @__PURE__ */ new Set();
        for (const line of legacy) if (await writeReportsTo(line.agent, line.manager, abort.signal)) moved.add(line.agent);
        if (moved.size === legacy.length) {
          const clean = withoutManagers(layout);
          const put = await fetch(ENDPOINT, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ layout: clean }), signal: abort.signal }).catch(() => null);
          if (put?.ok) layout = clean;
        }
        if (moved.size) roster = roster.map((agent) => moved.has(agent.name) ? { ...agent, reports_to: legacy.find((line) => line.agent === agent.name).manager } : agent);
      }
      if (abort.signal.aborted) return;
      setAgents(roster);
      setOrganization(layout);
      setWorkspaces(poles);
      loaded = true;
    }).catch(() => {
      if (!abort.signal.aborted) setError(true);
    });
    const timer = setInterval(() => {
      if (!loaded || polling) return;
      polling = true;
      void readAgents(abort.signal).then((roster) => {
        if (!abort.signal.aborted) {
          setAgents(roster);
          setStale(false);
        }
      }).catch(() => {
        if (!abort.signal.aborted) setStale(true);
      }).finally(() => {
        polling = false;
      });
    }, 2e4);
    return () => {
      mounted.current = false;
      abort.abort();
      pendingSave.current?.abort();
      clearInterval(timer);
    };
  }, [revision]);
  const { members, repaired } = useMemo(() => companyMembers(agents, organization ?? readOrganization(null), workspaces), [agents, organization, workspaces]);
  const scene = useMemo(() => layoutCompany(members), [members]);
  const selected = members.find((member) => member.id === selection);
  const search = query.trim().toLocaleLowerCase();
  const matches = (id, title) => !search || `${labelOf(id)} ${id} ${title}`.toLocaleLowerCase().includes(search);
  const found = members.some((member) => matches(member.id, member.title));
  const fit = useCallback((overview = false) => {
    const area = viewport.current;
    if (!area) return;
    const next = Math.max(overview ? 0.25 : 0.8, Math.min(1, (area.clientWidth - 16) / scene.width, (area.clientHeight - 16) / scene.height));
    setZoom(next);
    area.scrollTo({ left: Math.max(0, (scene.width * next - area.clientWidth) / 2), top: 0 });
  }, [scene.width, scene.height]);
  useEffect(() => {
    if (!viewport.current) return;
    const observer = new ResizeObserver(() => {
      if (fitted.current) fit();
    });
    observer.observe(viewport.current);
    if (fitted.current) fit();
    return () => observer.disconnect();
  }, [fit, organization !== null]);
  async function save(event) {
    event.preventDefault();
    if (!selected || !organization || pendingSave.current) return;
    const manager = draft.manager || null;
    if (!canReportTo(members, selected.id, manager)) {
      setSaveError(t("invalid"));
      return;
    }
    const next = setTitle(organization, selected.id, draft.title);
    const abort = new AbortController();
    pendingSave.current = abort;
    setSaving(true);
    setSaveError("");
    setSaved(false);
    try {
      if (draft.manager !== draft.initialManager && !await writeReportsTo(selected.id, manager, abort.signal)) throw new Error("save");
      const res = await fetch(ENDPOINT, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ layout: next }), signal: abort.signal });
      if (!res.ok) throw new Error("save");
      const roster = draft.manager !== draft.initialManager ? await readAgents(abort.signal).catch(() => null) : null;
      if (mounted.current) {
        if (roster) setAgents(roster);
        setOrganization(next);
        setSelection(null);
        setSaved(true);
        fitted.current = true;
      }
    } catch {
      if (mounted.current && !abort.signal.aborted) setSaveError(t("saveError"));
    } finally {
      pendingSave.current = null;
      if (mounted.current) setSaving(false);
    }
  }
  return /* @__PURE__ */ createElement("section", { className: "timon-company", "aria-label": t("heading") }, /* @__PURE__ */ createElement("style", null, CSS), /* @__PURE__ */ createElement("header", { className: "co-toolbar" }, /* @__PURE__ */ createElement("h1", null, t("heading")), /* @__PURE__ */ createElement("span", { className: "co-muted" }, organization && t("count", { count: members.length })), /* @__PURE__ */ createElement("label", { className: "co-search" }, /* @__PURE__ */ createElement("input", { type: "search", value: query, onChange: (event) => setQuery(event.target.value), placeholder: t("search"), "aria-label": t("search") })), /* @__PURE__ */ createElement("div", { className: "co-tools" }, /* @__PURE__ */ createElement("button", { type: "button", "aria-label": t("zoomOut"), title: t("zoomOut"), disabled: zoom <= 0.25, onClick: () => {
    fitted.current = false;
    setZoom((value) => Math.max(0.25, value - 0.15));
  } }, "−"), /* @__PURE__ */ createElement("output", { "aria-live": "polite" }, Math.round(zoom * 100), "%"), /* @__PURE__ */ createElement("button", { type: "button", "aria-label": t("zoomIn"), title: t("zoomIn"), disabled: zoom >= 1.75, onClick: () => {
    fitted.current = false;
    setZoom((value) => Math.min(1.75, value + 0.15));
  } }, "+"), /* @__PURE__ */ createElement("button", { type: "button", onClick: () => {
    fitted.current = false;
    fit(true);
  } }, t("fit")))), error ? /* @__PURE__ */ createElement("div", { className: "co-empty", role: "alert" }, /* @__PURE__ */ createElement("p", null, t("loadError")), /* @__PURE__ */ createElement("button", { type: "button", onClick: () => setRevision((value) => value + 1) }, t("retry"))) : !organization ? /* @__PURE__ */ createElement("p", { className: "co-hint", role: "status" }, t("loading")) : members.length === 0 ? /* @__PURE__ */ createElement("div", { className: "co-empty" }, /* @__PURE__ */ createElement("p", null, t("empty")), /* @__PURE__ */ createElement("a", { className: "co-link", href: "/edit?new=1", onClick: (e) => {
    e.preventDefault();
    openAgentEditor({ isNew: true });
  } }, t("create"))) : /* @__PURE__ */ createElement(Fragment, null, stale && /* @__PURE__ */ createElement("p", { className: "co-notice", role: "status" }, t("stale")), repaired.length > 0 && /* @__PURE__ */ createElement("p", { className: "co-notice", role: "status" }, t("repaired")), selected ? /* @__PURE__ */ createElement("form", { className: "co-editor", onSubmit: save, "aria-label": t("edit", { name: labelOf(selected.id) }) }, /* @__PURE__ */ createElement("fieldset", { disabled: saving }, /* @__PURE__ */ createElement("strong", { title: selected.id }, labelOf(selected.id)), /* @__PURE__ */ createElement("label", null, t("title"), /* @__PURE__ */ createElement("input", { list: "company-roles", required: true, maxLength: 80, value: draft.title, onChange: (event) => setDraft((value) => ({ ...value, title: event.target.value })) })), /* @__PURE__ */ createElement("datalist", { id: "company-roles" }, ROLES.map((role) => /* @__PURE__ */ createElement("option", { key: role, value: role }))), /* @__PURE__ */ createElement("label", null, t("manager"), /* @__PURE__ */ createElement("select", { value: draft.manager, onChange: (event) => setDraft((value) => ({ ...value, manager: event.target.value })) }, /* @__PURE__ */ createElement("option", { value: "" }, t("root")), members.filter((member) => canReportTo(members, selected.id, member.id)).map((member) => /* @__PURE__ */ createElement("option", { key: member.id, value: member.id }, member.title, " · ", labelOf(member.id))))), /* @__PURE__ */ createElement("button", { type: "submit", className: "co-primary" }, t(saving ? "saving" : "save")), /* @__PURE__ */ createElement("button", { type: "button", onClick: () => setSelection(null) }, t("cancel")), /* @__PURE__ */ createElement(ChatLink, { className: "co-link", href: chatHref(selected.id) }, t("chat"))), saveError && /* @__PURE__ */ createElement("p", { className: "co-error", role: "alert" }, saveError)) : /* @__PURE__ */ createElement("p", { className: "co-hint", role: "status" }, saved ? t("saved") : t("hint")), search && !found && /* @__PURE__ */ createElement("p", { className: "co-hint", role: "status" }, t("noMatch")), /* @__PURE__ */ createElement("div", { ref: viewport, className: "co-viewport", role: "region", "aria-label": t("diagram"), tabIndex: 0 }, /* @__PURE__ */ createElement("div", { style: { width: scene.width * zoom, height: scene.height * zoom, margin: "0 auto" } }, /* @__PURE__ */ createElement("div", { className: "co-world", style: { width: scene.width, height: scene.height, transform: `scale(${zoom})` } }, /* @__PURE__ */ createElement("svg", { className: "co-edges", width: scene.width, height: scene.height, "aria-hidden": "true" }, /* @__PURE__ */ createElement("g", { fill: "none", stroke: "hsl(var(--muted-foreground) / 0.6)", strokeWidth: "1.5" }, scene.edges.map((edge) => /* @__PURE__ */ createElement("path", { key: edge.id, d: edge.path })))), scene.nodes.map((node) => /* @__PURE__ */ createElement("button", { type: "button", className: "co-node", key: node.id, "data-agent": node.id, "aria-pressed": selection === node.id, "data-dim": !matches(node.id, node.title), "aria-label": `${node.title} · ${labelOf(node.id)} · ${t("reportingTo", { manager: node.manager ? labelOf(node.manager) : t("root") })}`, disabled: saving, style: { width: CARD_WIDTH, height: CARD_HEIGHT, left: node.x, top: node.y }, onClick: () => {
    setSelection(node.id);
    setDraft({ title: node.title, manager: node.manager ?? "", initialManager: node.manager ?? "" });
    setSaveError("");
    setSaved(false);
  } }, /* @__PURE__ */ createElement("strong", { title: node.title }, node.title), /* @__PURE__ */ createElement("span", { className: "co-muted", title: node.id }, labelOf(node.id)), /* @__PURE__ */ createElement("small", null, t(members.filter((member) => member.manager === node.id).length === 1 ? "report" : "reports", { count: members.filter((member) => member.manager === node.id).length })))))))));
}
export {
  CompanyView
};
