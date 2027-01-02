import {
  t
} from "/api/ui/plugin-bundles/goal/client-chunk-23QNXISU.js";

// src/client.tsx
import { createElement as createElement4, lazy, Suspense } from "react";
import { installPackageStyles, scopedToPackage } from "@timon/system";
import { onAccountChange } from "@timon/ui";

// timon:styles
var styles_default = ":where([data-timon-in-goal]) .visible, :where([data-timon-in-goal]).visible {\nvisibility: visible\n}\n:where([data-timon-in-goal]) .fixed, :where([data-timon-in-goal]).fixed {\nposition: fixed\n}\n:where([data-timon-in-goal]) .mt-0\\.5, :where([data-timon-in-goal]).mt-0\\.5 {\nmargin-top: 0.125rem\n}\n:where([data-timon-in-goal]) .mt-1, :where([data-timon-in-goal]).mt-1 {\nmargin-top: 0.25rem\n}\n:where([data-timon-in-goal]) .block, :where([data-timon-in-goal]).block {\ndisplay: block\n}\n:where([data-timon-in-goal]) .flex, :where([data-timon-in-goal]).flex {\ndisplay: flex\n}\n:where([data-timon-in-goal]) .hidden, :where([data-timon-in-goal]).hidden {\ndisplay: none\n}\n:where([data-timon-in-goal]) .size-3\\.5, :where([data-timon-in-goal]).size-3\\.5 {\nwidth: 0.875rem;\nheight: 0.875rem\n}\n:where([data-timon-in-goal]) .size-4, :where([data-timon-in-goal]).size-4 {\nwidth: 1rem;\nheight: 1rem\n}\n:where([data-timon-in-goal]) .h-7, :where([data-timon-in-goal]).h-7 {\nheight: 1.75rem\n}\n:where([data-timon-in-goal]) .h-kit-button-height-sm, :where([data-timon-in-goal]).h-kit-button-height-sm {\nheight: var(--kit-button-height-sm)\n}\n:where([data-timon-in-goal]) .max-h-32, :where([data-timon-in-goal]).max-h-32 {\nmax-height: 8rem\n}\n:where([data-timon-in-goal]) .min-w-0, :where([data-timon-in-goal]).min-w-0 {\nmin-width: 0px\n}\n:where([data-timon-in-goal]) .max-w-3xl, :where([data-timon-in-goal]).max-w-3xl {\nmax-width: 48rem\n}\n:where([data-timon-in-goal]) .max-w-56, :where([data-timon-in-goal]).max-w-56 {\nmax-width: 14rem\n}\n:where([data-timon-in-goal]) .flex-1, :where([data-timon-in-goal]).flex-1 {\nflex: 1 1 0%\n}\n:where([data-timon-in-goal]) .shrink-0, :where([data-timon-in-goal]).shrink-0 {\nflex-shrink: 0\n}\n:where([data-timon-in-goal]) .flex-col, :where([data-timon-in-goal]).flex-col {\nflex-direction: column\n}\n:where([data-timon-in-goal]) .items-start, :where([data-timon-in-goal]).items-start {\nalign-items: flex-start\n}\n:where([data-timon-in-goal]) .items-center, :where([data-timon-in-goal]).items-center {\nalign-items: center\n}\n:where([data-timon-in-goal]) .justify-end, :where([data-timon-in-goal]).justify-end {\njustify-content: flex-end\n}\n:where([data-timon-in-goal]) .gap-1\\.5, :where([data-timon-in-goal]).gap-1\\.5 {\ngap: 0.375rem\n}\n:where([data-timon-in-goal]) .gap-2, :where([data-timon-in-goal]).gap-2 {\ngap: 0.5rem\n}\n:where([data-timon-in-goal]) .gap-3, :where([data-timon-in-goal]).gap-3 {\ngap: 0.75rem\n}\n:where([data-timon-in-goal]) .gap-4, :where([data-timon-in-goal]).gap-4 {\ngap: 1rem\n}\n:where([data-timon-in-goal]) .gap-6, :where([data-timon-in-goal]).gap-6 {\ngap: 1.5rem\n}\n:where([data-timon-in-goal]) .overflow-y-auto, :where([data-timon-in-goal]).overflow-y-auto {\noverflow-y: auto\n}\n:where([data-timon-in-goal]) .whitespace-nowrap, :where([data-timon-in-goal]).whitespace-nowrap {\nwhite-space: nowrap\n}\n:where([data-timon-in-goal]) .whitespace-pre-wrap, :where([data-timon-in-goal]).whitespace-pre-wrap {\nwhite-space: pre-wrap\n}\n:where([data-timon-in-goal]) .rounded-full, :where([data-timon-in-goal]).rounded-full {\nborder-radius: 9999px\n}\n:where([data-timon-in-goal]) .rounded-lg, :where([data-timon-in-goal]).rounded-lg {\nborder-radius: var(--radius)\n}\n:where([data-timon-in-goal]) .bg-\\[color\\:var\\(--kit-fill\\)\\], :where([data-timon-in-goal]).bg-\\[color\\:var\\(--kit-fill\\)\\] {\nbackground-color: var(--kit-fill)\n}\n:where([data-timon-in-goal]) .bg-foreground\\/\\[0\\.04\\], :where([data-timon-in-goal]).bg-foreground\\/\\[0\\.04\\] {\nbackground-color: hsl(var(--foreground) / 0.04)\n}\n:where([data-timon-in-goal]) .bg-foreground\\/\\[0\\.06\\], :where([data-timon-in-goal]).bg-foreground\\/\\[0\\.06\\] {\nbackground-color: hsl(var(--foreground) / 0.06)\n}\n:where([data-timon-in-goal]) .bg-warning\\/10, :where([data-timon-in-goal]).bg-warning\\/10 {\nbackground-color: hsl(var(--warning) / 0.1)\n}\n:where([data-timon-in-goal]) .p-3\\.5, :where([data-timon-in-goal]).p-3\\.5 {\npadding: 0.875rem\n}\n:where([data-timon-in-goal]) .px-2\\.5, :where([data-timon-in-goal]).px-2\\.5 {\npadding-left: 0.625rem;\npadding-right: 0.625rem\n}\n:where([data-timon-in-goal]) .px-3, :where([data-timon-in-goal]).px-3 {\npadding-left: 0.75rem;\npadding-right: 0.75rem\n}\n:where([data-timon-in-goal]) .py-2, :where([data-timon-in-goal]).py-2 {\npadding-top: 0.5rem;\npadding-bottom: 0.5rem\n}\n:where([data-timon-in-goal]) .font-mono, :where([data-timon-in-goal]).font-mono {\nfont-family: var(--font-mono), ui-monospace, monospace\n}\n:where([data-timon-in-goal]) .text-\\[11\\.5px\\], :where([data-timon-in-goal]).text-\\[11\\.5px\\] {\nfont-size: 11.5px\n}\n:where([data-timon-in-goal]) .text-\\[11px\\], :where([data-timon-in-goal]).text-\\[11px\\] {\nfont-size: 11px\n}\n:where([data-timon-in-goal]) .text-\\[12\\.5px\\], :where([data-timon-in-goal]).text-\\[12\\.5px\\] {\nfont-size: 12.5px\n}\n:where([data-timon-in-goal]) .text-\\[12px\\], :where([data-timon-in-goal]).text-\\[12px\\] {\nfont-size: 12px\n}\n:where([data-timon-in-goal]) .text-\\[13px\\], :where([data-timon-in-goal]).text-\\[13px\\] {\nfont-size: 13px\n}\n:where([data-timon-in-goal]) .font-medium, :where([data-timon-in-goal]).font-medium {\nfont-weight: 500\n}\n:where([data-timon-in-goal]) .font-semibold, :where([data-timon-in-goal]).font-semibold {\nfont-weight: 600\n}\n:where([data-timon-in-goal]) .tabular-nums, :where([data-timon-in-goal]).tabular-nums {\n--tw-numeric-spacing: tabular-nums;\nfont-variant-numeric: var(--tw-ordinal) var(--tw-slashed-zero) var(--tw-numeric-figure) var(--tw-numeric-spacing) var(--tw-numeric-fraction)\n}\n:where([data-timon-in-goal]) .leading-snug, :where([data-timon-in-goal]).leading-snug {\nline-height: 1.375\n}\n:where([data-timon-in-goal]) .text-foreground, :where([data-timon-in-goal]).text-foreground {\ncolor: hsl(var(--foreground))\n}\n:where([data-timon-in-goal]) .text-muted-foreground, :where([data-timon-in-goal]).text-muted-foreground {\ncolor: hsl(var(--muted-foreground))\n}\n:where([data-timon-in-goal]) .text-primary, :where([data-timon-in-goal]).text-primary {\ncolor: hsl(var(--primary))\n}\n:where([data-timon-in-goal]) .text-warning, :where([data-timon-in-goal]).text-warning {\ncolor: hsl(var(--warning))\n}\n:where([data-timon-in-goal]) .filter, :where([data-timon-in-goal]).filter {\nfilter: var(--tw-blur) var(--tw-brightness) var(--tw-contrast) var(--tw-grayscale) var(--tw-hue-rotate) var(--tw-invert) var(--tw-saturate) var(--tw-sepia) var(--tw-drop-shadow)\n}\n:where([data-timon-in-goal]) .transition-colors, :where([data-timon-in-goal]).transition-colors {\ntransition-property: color, background-color, border-color, text-decoration-color, fill, stroke;\ntransition-timing-function: cubic-bezier(0.4, 0, 0.2, 1);\ntransition-duration: 150ms\n}\n@keyframes enter {\nfrom {\nopacity: var(--tw-enter-opacity, 1);\ntransform: translate3d(var(--tw-enter-translate-x, 0), var(--tw-enter-translate-y, 0), 0) scale3d(var(--tw-enter-scale, 1), var(--tw-enter-scale, 1), var(--tw-enter-scale, 1)) rotate(var(--tw-enter-rotate, 0))\n}\n}\n@keyframes exit {\nto {\nopacity: var(--tw-exit-opacity, 1);\ntransform: translate3d(var(--tw-exit-translate-x, 0), var(--tw-exit-translate-y, 0), 0) scale3d(var(--tw-exit-scale, 1), var(--tw-exit-scale, 1), var(--tw-exit-scale, 1)) rotate(var(--tw-exit-rotate, 0))\n}\n}\n:where([data-timon-in-goal]) .running, :where([data-timon-in-goal]).running {\nanimation-play-state: running\n}\n:where([data-timon-in-goal]) .paused, :where([data-timon-in-goal]).paused {\nanimation-play-state: paused\n}\n:where([data-timon-in-goal]) .\\[--kit-fill\\:var\\(--kit-surface-sunken\\)\\], :where([data-timon-in-goal]).\\[--kit-fill\\:var\\(--kit-surface-sunken\\)\\] {\n--kit-fill: var(--kit-surface-sunken)\n}\n:where([data-timon-in-goal]) .\\[overflow-wrap\\:anywhere\\], :where([data-timon-in-goal]).\\[overflow-wrap\\:anywhere\\] {\noverflow-wrap: anywhere\n}\n:where([data-timon-in-goal]) .hover\\:bg-foreground\\/\\[0\\.1\\]:hover, :where([data-timon-in-goal]).hover\\:bg-foreground\\/\\[0\\.1\\]:hover {\nbackground-color: hsl(var(--foreground) / 0.1)\n}\n:where([data-timon-in-goal]) .hover\\:bg-warning\\/20:hover, :where([data-timon-in-goal]).hover\\:bg-warning\\/20:hover {\nbackground-color: hsl(var(--warning) / 0.2)\n}\n@media (prefers-reduced-motion: no-preference) {\n@keyframes pulse {\n50% {\nopacity: .5\n}\n}\n:is([data-timon-in-goal]) .motion-safe\\:animate-pulse, :is([data-timon-in-goal]).motion-safe\\:animate-pulse {\nanimation: pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite\n}\n}\n@media not all and (min-width: 768px) {\n:is([data-timon-in-goal]) .max-md\\:hidden, :is([data-timon-in-goal]).max-md\\:hidden {\ndisplay: none\n}\n:is([data-timon-in-goal]) .max-md\\:size-4, :is([data-timon-in-goal]).max-md\\:size-4 {\nwidth: 1rem;\nheight: 1rem\n}\n:is([data-timon-in-goal]) .max-md\\:size-8, :is([data-timon-in-goal]).max-md\\:size-8 {\nwidth: 2rem;\nheight: 2rem\n}\n:is([data-timon-in-goal]) .max-md\\:justify-center, :is([data-timon-in-goal]).max-md\\:justify-center {\njustify-content: center\n}\n:is([data-timon-in-goal]) .max-md\\:px-0, :is([data-timon-in-goal]).max-md\\:px-0 {\npadding-left: 0px;\npadding-right: 0px\n}\n}\n@container(max-width:520px) {\n:where([data-timon-in-goal]) .\\[\\@container\\(max-width\\:520px\\)\\]\\:hidden, :where([data-timon-in-goal]).\\[\\@container\\(max-width\\:520px\\)\\]\\:hidden {\ndisplay: none\n}\n}";

// src/goals.ts
var RETRY_MS = 1e4;
var api = null;
var entries = /* @__PURE__ */ new Map();
var listeners = /* @__PURE__ */ new Set();
var repaint = () => {
  for (const listener of [...listeners]) listener();
};
var pathOf = (missionId) => `goals/${encodeURIComponent(missionId)}`;
var goalOf = (missionId) => missionId ? entries.get(missionId)?.goal ?? null : null;
function read(body) {
  const goal = body?.goal;
  if (goal === null) return null;
  return typeof goal === "object" && typeof goal.condition === "string" ? { ...goal, readAt: Date.now() } : void 0;
}
async function load(missionId) {
  const entry = entries.get(missionId);
  if (!api || !entry) return;
  const turn = ++entry.latest;
  clearTimeout(entry.retry);
  let status = 0;
  let goal;
  try {
    const response = await api(pathOf(missionId), { cache: "no-store" });
    status = response.status;
    if (response.ok) goal = read(await response.json());
  } catch {
  }
  if (entries.get(missionId) !== entry || entry.latest !== turn) return;
  if (goal !== void 0) {
    entry.goal = goal;
    repaint();
  } else if ((status === 0 || status >= 500) && entry.watchers > 0) {
    entry.retry = setTimeout(() => {
      void load(missionId);
    }, RETRY_MS);
  }
}
function watchGoal(missionId, listener) {
  let entry = entries.get(missionId);
  if (!entry) entries.set(missionId, entry = { goal: null, watchers: 0, latest: 0 });
  entry.watchers += 1;
  listeners.add(listener);
  if (entry.watchers === 1) void load(missionId);
  return () => {
    listeners.delete(listener);
    const now = entries.get(missionId);
    if (!now || --now.watchers > 0) return;
    clearTimeout(now.retry);
    entries.delete(missionId);
  };
}
function goalMoved(payload) {
  const missionId = payload?.missionId;
  if (typeof missionId === "string") void load(missionId);
}
function reloadGoals() {
  for (const missionId of entries.keys()) void load(missionId);
}
function forgetGoals() {
  for (const entry of entries.values()) {
    entry.goal = null;
    entry.latest += 1;
    clearTimeout(entry.retry);
  }
  repaint();
}
async function gesture(missionId, name) {
  if (!api) return false;
  let goal;
  try {
    const response = await api(`${pathOf(missionId)}/${name}`, { method: "POST" });
    if (response.ok) goal = read(await response.json());
  } catch {
  }
  const entry = entries.get(missionId);
  if (goal === void 0) {
    void load(missionId);
    return false;
  }
  if (entry) {
    entry.latest += 1;
    entry.goal = goal;
    repaint();
  }
  return true;
}
function connectGoals(call) {
  api = call;
  reloadGoals();
  return () => {
    if (api !== call) return;
    api = null;
    forgetGoals();
  };
}
var elapsedAt = (goal, now) => Math.min(goal.maxMs, goal.elapsedMs + (goal.state === "active" ? Math.max(0, now - goal.readAt) : 0));

// src/pill.tsx
import { createElement as createElement3, Fragment, useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

// ../../app/node_modules/lucide-react/dist/esm/createLucideIcon.js
import { forwardRef as forwardRef2, createElement as createElement2 } from "react";

// ../../app/node_modules/lucide-react/dist/esm/shared/src/utils.js
var toKebabCase = (string) => string.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase();
var mergeClasses = (...classes) => classes.filter((className, index, array) => {
  return Boolean(className) && className.trim() !== "" && array.indexOf(className) === index;
}).join(" ").trim();

// ../../app/node_modules/lucide-react/dist/esm/Icon.js
import { forwardRef, createElement } from "react";

// ../../app/node_modules/lucide-react/dist/esm/defaultAttributes.js
var defaultAttributes = {
  xmlns: "http://www.w3.org/2000/svg",
  width: 24,
  height: 24,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round"
};

// ../../app/node_modules/lucide-react/dist/esm/Icon.js
var Icon = forwardRef(
  ({
    color = "currentColor",
    size = 24,
    strokeWidth = 2,
    absoluteStrokeWidth,
    className = "",
    children,
    iconNode,
    ...rest
  }, ref) => {
    return createElement(
      "svg",
      {
        ref,
        ...defaultAttributes,
        width: size,
        height: size,
        stroke: color,
        strokeWidth: absoluteStrokeWidth ? Number(strokeWidth) * 24 / Number(size) : strokeWidth,
        className: mergeClasses("lucide", className),
        ...rest
      },
      [
        ...iconNode.map(([tag, attrs]) => createElement(tag, attrs)),
        ...Array.isArray(children) ? children : [children]
      ]
    );
  }
);

// ../../app/node_modules/lucide-react/dist/esm/createLucideIcon.js
var createLucideIcon = (iconName, iconNode) => {
  const Component = forwardRef2(
    ({ className, ...props }, ref) => createElement2(Icon, {
      ref,
      iconNode,
      className: mergeClasses(`lucide-${toKebabCase(iconName)}`, className),
      ...props
    })
  );
  Component.displayName = `${iconName}`;
  return Component;
};

// ../../app/node_modules/lucide-react/dist/esm/icons/check.js
var Check = createLucideIcon("Check", [["path", { d: "M20 6 9 17l-5-5", key: "1gmf2c" }]]);

// ../../app/node_modules/lucide-react/dist/esm/icons/circle-pause.js
var CirclePause = createLucideIcon("CirclePause", [
  ["circle", { cx: "12", cy: "12", r: "10", key: "1mglay" }],
  ["line", { x1: "10", x2: "10", y1: "15", y2: "9", key: "c1nkhi" }],
  ["line", { x1: "14", x2: "14", y1: "15", y2: "9", key: "h65svq" }]
]);

// ../../app/node_modules/lucide-react/dist/esm/icons/octagon-alert.js
var OctagonAlert = createLucideIcon("OctagonAlert", [
  ["path", { d: "M12 16h.01", key: "1drbdi" }],
  ["path", { d: "M12 8v4", key: "1got3b" }],
  [
    "path",
    {
      d: "M15.312 2a2 2 0 0 1 1.414.586l4.688 4.688A2 2 0 0 1 22 8.688v6.624a2 2 0 0 1-.586 1.414l-4.688 4.688a2 2 0 0 1-1.414.586H8.688a2 2 0 0 1-1.414-.586l-4.688-4.688A2 2 0 0 1 2 15.312V8.688a2 2 0 0 1 .586-1.414l4.688-4.688A2 2 0 0 1 8.688 2z",
      key: "1fd625"
    }
  ]
]);

// ../../app/node_modules/lucide-react/dist/esm/icons/target.js
var Target = createLucideIcon("Target", [
  ["circle", { cx: "12", cy: "12", r: "10", key: "1mglay" }],
  ["circle", { cx: "12", cy: "12", r: "6", key: "1vlfrh" }],
  ["circle", { cx: "12", cy: "12", r: "2", key: "1c9p78" }]
]);

// src/pill.tsx
import { AnchoredPopover, Button, cn, getLocale, useChatMission } from "@timon/ui";
import { toast } from "@timon/system";

// src/format.ts
var unit = (value, name, locale) => new Intl.NumberFormat(locale, { style: "unit", unit: name, unitDisplay: "short" }).format(value);
function duration(ms, locale) {
  const total = Math.max(0, Math.floor(ms / 6e4));
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  return [...hours ? [unit(hours, "hour", locale)] : [], ...minutes || !hours ? [unit(minutes, "minute", locale)] : []].join(" ");
}
var moment = (at, locale, zone = false) => new Intl.DateTimeFormat(locale, {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  ...zone ? { timeZoneName: "short" } : {}
}).format(at);

// src/pill.tsx
var BROKEN = /* @__PURE__ */ new Set(["turn_failed", "judge_failed", "send_failed", "quota"]);
var BOUNDED = /* @__PURE__ */ new Set(["turns", "duration"]);
var CLOCK_MS = 15e3;
var over = (goal) => goal.state === "met" || goal.state === "impossible";
function useGoal(missionId) {
  const subscribe = useCallback((listener) => missionId ? watchGoal(missionId, listener) : () => {
  }, [missionId]);
  const read2 = () => goalOf(missionId);
  return useSyncExternalStore(subscribe, read2, read2);
}
function pillWords(goal) {
  if (goal.state === "paused") return t("pill.paused");
  if (goal.state === "met") return t("pill.met");
  if (goal.state !== "active") return t("pill.stopped");
  if (goal.turns === 0) return "";
  return goal.maxTurns === null ? t("pill.turns", { turns: goal.turns }) : t("pill.turnsOf", { turns: goal.turns, max: goal.maxTurns });
}
function StateIcon({ goal, className }) {
  const Icon2 = goal.state === "met" ? Check : goal.state === "paused" ? CirclePause : goal.state === "active" ? Target : OctagonAlert;
  return /* @__PURE__ */ createElement3(Icon2, { "aria-hidden": "true", className });
}
function GoalPill() {
  const missionId = useChatMission()?.missionId ?? null;
  const goal = useGoal(missionId);
  const [openOn, setOpenOn] = useState(null);
  const button = useRef(null);
  const close = useCallback(() => setOpenOn(null), []);
  if (!missionId || !goal) return null;
  const open = openOn === missionId;
  const words = pillWords(goal);
  const label = t("pill.open", { state: [t(`state.${goal.state}`), goal.state === "active" ? words : ""].filter(Boolean).join(", ") });
  const attention = goal.state !== "active" && goal.state !== "met";
  return /* @__PURE__ */ createElement3(Fragment, null, /* @__PURE__ */ createElement3(
    "button",
    {
      ref: button,
      type: "button",
      onClick: () => setOpenOn(open ? null : missionId),
      "aria-haspopup": "dialog",
      "aria-expanded": open,
      "aria-label": label,
      title: label,
      "data-goal-state": goal.state,
      className: cn(
        "flex h-7 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-[11.5px] tabular-nums transition-colors max-md:size-8 max-md:justify-center max-md:px-0",
        attention ? "bg-warning/10 text-warning hover:bg-warning/20" : "bg-foreground/[0.06] text-foreground hover:bg-foreground/[0.1]"
      )
    },
    /* @__PURE__ */ createElement3(StateIcon, { goal, className: cn("size-3.5 shrink-0 max-md:size-4", goal.checking && "motion-safe:animate-pulse") }),
    /* @__PURE__ */ createElement3("span", { className: "max-md:hidden [@container(max-width:520px)]:hidden" }, [t("pill.name"), words].filter(Boolean).join(" · "))
  ), /* @__PURE__ */ createElement3(AnchoredPopover, { open, onClose: close, anchorRef: button, placement: "above", align: "end", width: 340, maxHeight: 480, label: t("detail.label"), focusOnOpen: true, sheet: true }, /* @__PURE__ */ createElement3(GoalDetail, { key: missionId, missionId, goal, onCleared: close })));
}
function Figure({ name, children }) {
  return /* @__PURE__ */ createElement3("div", { className: "min-w-0 flex-1" }, /* @__PURE__ */ createElement3("dt", { className: "text-[11px] text-muted-foreground" }, name), /* @__PURE__ */ createElement3("dd", { className: "text-[12.5px] font-medium tabular-nums" }, children));
}
function Said({ name, children }) {
  return /* @__PURE__ */ createElement3("div", null, /* @__PURE__ */ createElement3("div", { className: "text-[11px] text-muted-foreground" }, name), children);
}
var TEXT = "max-h-32 overflow-y-auto whitespace-pre-wrap text-[12.5px] leading-snug [overflow-wrap:anywhere]";
function GoalDetail({ missionId, goal, onCleared }) {
  const [now, setNow] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);
  const active = goal.state === "active";
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => setNow(Date.now()), CLOCK_MS);
    return () => clearInterval(timer);
  }, [active]);
  async function act(name) {
    setBusy(true);
    const done = await gesture(missionId, name);
    setBusy(false);
    if (!done) toast.error(t("detail.failed"));
    else if (name === "clear") onCleared();
  }
  const locale = getLocale();
  const doing = goal.checking ? "checking" : goal.waiting ? "waiting" : "working";
  const attention = !active && goal.state !== "met";
  const broken = BROKEN.has(goal.reason) && goal.detail;
  const last = goal.checks.at(-1);
  const missing = goal.state === "met" || broken ? null : last?.unproven ? t("unproven") : last?.missing ?? null;
  return /* @__PURE__ */ createElement3("div", { className: "flex flex-col gap-3 p-3.5" }, /* @__PURE__ */ createElement3("div", { className: "flex items-start gap-2" }, /* @__PURE__ */ createElement3(StateIcon, { goal, className: cn("mt-0.5 size-4 shrink-0", attention ? "text-warning" : "text-primary") }), /* @__PURE__ */ createElement3("div", { className: "min-w-0" }, /* @__PURE__ */ createElement3("div", { className: "text-[13px] font-semibold leading-snug" }, t(`state.${goal.state}`)), /* @__PURE__ */ createElement3("p", { role: "status", className: "text-[12px] leading-snug text-muted-foreground" }, goal.reason ? t(`reason.${goal.reason}`) : t(`doing.${doing}`)))), /* @__PURE__ */ createElement3("p", { tabIndex: 0, "aria-label": t("pill.name"), className: cn(TEXT, "rounded-lg bg-foreground/[0.04] px-3 py-2") }, goal.condition), /* @__PURE__ */ createElement3("dl", { className: "flex gap-4" }, /* @__PURE__ */ createElement3(Figure, { name: t("detail.turns") }, goal.maxTurns === null ? goal.turns : t("detail.turnsOf", { turns: goal.turns, max: goal.maxTurns })), /* @__PURE__ */ createElement3(Figure, { name: t("detail.time") }, t("detail.timeOf", { spent: duration(elapsedAt(goal, now), locale), max: duration(goal.maxMs, locale) }))), goal.state === "met" && goal.detail && /* @__PURE__ */ createElement3(Said, { name: t("detail.proof") }, /* @__PURE__ */ createElement3("pre", { tabIndex: 0, className: cn(TEXT, "mt-1 rounded-lg bg-foreground/[0.04] px-3 py-2 font-mono text-[11.5px]") }, goal.detail)), broken && /* @__PURE__ */ createElement3(Said, { name: t("detail.error") }, /* @__PURE__ */ createElement3("p", { className: TEXT }, goal.detail)), missing && /* @__PURE__ */ createElement3(Said, { name: t("detail.missing") }, /* @__PURE__ */ createElement3("p", { className: TEXT }, missing)), goal.reopensAt !== null && goal.reopensAt > now && /* @__PURE__ */ createElement3("p", { className: "text-[12px] leading-snug text-muted-foreground" }, t("detail.reopens", { at: moment(goal.reopensAt, locale) })), goal.vague && !over(goal) && /* @__PURE__ */ createElement3("p", { className: "rounded-lg bg-warning/10 px-3 py-2 text-[12px] leading-snug text-warning" }, t("vague")), BOUNDED.has(goal.reason) && /* @__PURE__ */ createElement3("p", { className: "text-[12px] leading-snug text-muted-foreground" }, t("detail.moreOnResume")), /* @__PURE__ */ createElement3("div", { className: "flex justify-end gap-2" }, /* @__PURE__ */ createElement3(Button, { type: "button", size: "sm", variant: "ghost", disabled: busy, onClick: () => void act("clear") }, t("detail.clear")), !over(goal) && /* @__PURE__ */ createElement3(Button, { type: "button", size: "sm", variant: active ? "secondary" : "default", disabled: busy, onClick: () => void act(active ? "pause" : "resume") }, t(active ? "detail.pause" : "detail.resume"))));
}

// src/client.tsx
var PLUGIN = "goal";
var Settings = lazy(() => import("/api/ui/plugin-bundles/goal/client-settings-5SYPPYNW.js").then((m) => ({ default: m.GoalSettings })));
function apply(ctx) {
  ctx.effect(() => installPackageStyles(PLUGIN, styles_default));
  ctx.effect(() => connectGoals((path, init) => ctx.api(path, init)));
  ctx.effect(() => ctx.realtime.subscribe("changed", goalMoved));
  ctx.effect(() => {
    const onVisible = () => {
      if (!document.hidden) reloadGoals();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  });
  ctx.effect(() => onAccountChange(() => {
    forgetGoals();
    reloadGoals();
  }));
  ctx.effect(() => ctx.slots.register({ slot: "chat.composer.action" }, scopedToPackage(PLUGIN, GoalPill)));
  ctx.effect(() => ctx.slots.register(
    { slot: "settings.section" },
    scopedToPackage(PLUGIN, () => /* @__PURE__ */ createElement4(Suspense, { fallback: null }, /* @__PURE__ */ createElement4(Settings, { settings: ctx.settings })))
  ));
}
export {
  apply
};
/*! Bundled license information:

lucide-react/dist/esm/shared/src/utils.js:
lucide-react/dist/esm/defaultAttributes.js:
lucide-react/dist/esm/Icon.js:
lucide-react/dist/esm/createLucideIcon.js:
lucide-react/dist/esm/icons/check.js:
lucide-react/dist/esm/icons/circle-pause.js:
lucide-react/dist/esm/icons/octagon-alert.js:
lucide-react/dist/esm/icons/target.js:
lucide-react/dist/esm/lucide-react.js:
  (**
   * @license lucide-react v0.460.0 - ISC
   *
   * This source code is licensed under the ISC license.
   * See the LICENSE file in the root directory of this source tree.
   *)
*/
/*! Licences of the bundled libraries

lucide-react

ISC License

Copyright (c) for portions of Lucide are held by Cole Bemis 2013-2022 as part of Feather (MIT). All other copyright (c) for Lucide are held by Lucide Contributors 2022.

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.
*/
