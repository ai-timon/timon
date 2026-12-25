import {
  Check,
  ChevronsUpDown,
  Laptop,
  Plus,
  Server,
  Settings2,
  StatusDot,
  refreshFleet,
  t,
  updateFleetMachine,
  useFleet
} from "/api/ui/plugin-bundles/machines/client-chunk-Q6I5SOHF.js";

// src/client.tsx
import { createElement as createElement4, lazy, Suspense } from "react";
import { installPackageStyles, scopedToPackage as scopedToPackage2 } from "@timon/system";

// timon:styles
var styles_default = ':where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).visible {\nvisibility: visible\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).fixed {\nposition: fixed\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).absolute {\nposition: absolute\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).relative {\nposition: relative\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).-bottom-0\\.5 {\nbottom: -0.125rem\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).-right-0\\.5 {\nright: -0.125rem\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).bottom-4 {\nbottom: 1rem\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).left-1\\/2 {\nleft: 50%\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).z-40 {\nz-index: 40\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).m-0 {\nmargin: 0px\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).mt-1\\.5 {\nmargin-top: 0.375rem\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).block {\ndisplay: block\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).inline-block {\ndisplay: inline-block\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).flex {\ndisplay: flex\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).hidden {\ndisplay: none\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).size-1\\.5 {\nwidth: 0.375rem;\nheight: 0.375rem\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).size-2 {\nwidth: 0.5rem;\nheight: 0.5rem\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).size-3\\.5 {\nwidth: 0.875rem;\nheight: 0.875rem\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).size-4 {\nwidth: 1rem;\nheight: 1rem\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).h-6 {\nheight: 1.5rem\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).h-7 {\nheight: 1.75rem\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).h-8 {\nheight: 2rem\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).w-\\[min\\(36rem\\2c calc\\(100vw-2rem\\)\\)\\] {\nwidth: min(36rem, calc(100vw - 2rem))\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).w-full {\nwidth: 100%\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).min-w-0 {\nmin-width: 0px\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).max-w-\\[65ch\\] {\nmax-width: 65ch\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).flex-1 {\nflex: 1 1 0%\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).shrink-0 {\nflex-shrink: 0\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).-translate-x-1\\/2 {\n--tw-translate-x: -50%;\ntransform: translate(var(--tw-translate-x), var(--tw-translate-y)) rotate(var(--tw-rotate)) skewX(var(--tw-skew-x)) skewY(var(--tw-skew-y)) scaleX(var(--tw-scale-x)) scaleY(var(--tw-scale-y))\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).transform {\ntransform: translate(var(--tw-translate-x), var(--tw-translate-y)) rotate(var(--tw-rotate)) skewX(var(--tw-skew-x)) skewY(var(--tw-skew-y)) scaleX(var(--tw-scale-x)) scaleY(var(--tw-scale-y))\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).flex-col {\nflex-direction: column\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).flex-wrap {\nflex-wrap: wrap\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).items-start {\nalign-items: flex-start\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).items-center {\nalign-items: center\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).justify-between {\njustify-content: space-between\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).gap-1 {\ngap: 0.25rem\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).gap-2 {\ngap: 0.5rem\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).gap-2\\.5 {\ngap: 0.625rem\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).gap-3 {\ngap: 0.75rem\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *):is(.space-y-0\\.5 > :not([hidden]) ~ :not([hidden])) {\n--tw-space-y-reverse: 0;\nmargin-top: calc(0.125rem * calc(1 - var(--tw-space-y-reverse)));\nmargin-bottom: calc(0.125rem * var(--tw-space-y-reverse))\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *):is(.space-y-1 > :not([hidden]) ~ :not([hidden])) {\n--tw-space-y-reverse: 0;\nmargin-top: calc(0.25rem * calc(1 - var(--tw-space-y-reverse)));\nmargin-bottom: calc(0.25rem * var(--tw-space-y-reverse))\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *):is(.space-y-1\\.5 > :not([hidden]) ~ :not([hidden])) {\n--tw-space-y-reverse: 0;\nmargin-top: calc(0.375rem * calc(1 - var(--tw-space-y-reverse)));\nmargin-bottom: calc(0.375rem * var(--tw-space-y-reverse))\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *):is(.space-y-2 > :not([hidden]) ~ :not([hidden])) {\n--tw-space-y-reverse: 0;\nmargin-top: calc(0.5rem * calc(1 - var(--tw-space-y-reverse)));\nmargin-bottom: calc(0.5rem * var(--tw-space-y-reverse))\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *):is(.space-y-3 > :not([hidden]) ~ :not([hidden])) {\n--tw-space-y-reverse: 0;\nmargin-top: calc(0.75rem * calc(1 - var(--tw-space-y-reverse)));\nmargin-bottom: calc(0.75rem * var(--tw-space-y-reverse))\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *):is(.space-y-6 > :not([hidden]) ~ :not([hidden])) {\n--tw-space-y-reverse: 0;\nmargin-top: calc(1.5rem * calc(1 - var(--tw-space-y-reverse)));\nmargin-bottom: calc(1.5rem * var(--tw-space-y-reverse))\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).overflow-hidden {\noverflow: hidden\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).truncate {\noverflow: hidden;\ntext-overflow: ellipsis;\nwhite-space: nowrap\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).whitespace-nowrap {\nwhite-space: nowrap\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).break-all {\nword-break: break-all\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).rounded {\nborder-radius: calc(var(--radius) * 0.4)\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).rounded-full {\nborder-radius: 9999px\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).rounded-md {\nborder-radius: calc(var(--radius) * 0.8)\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).rounded-xl {\nborder-radius: min(16px, calc(var(--radius) * 1.2))\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).border {\nborder-width: 1px\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).border-border {\nborder-color: hsl(var(--border))\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).bg-amber-500 {\n--tw-bg-opacity: 1;\nbackground-color: rgb(245 158 11 / var(--tw-bg-opacity, 1))\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).bg-background {\nbackground-color: hsl(var(--background))\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).bg-background\\/60 {\nbackground-color: hsl(var(--background) / 0.6)\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).bg-destructive {\nbackground-color: hsl(var(--destructive))\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).bg-destructive\\/10 {\nbackground-color: hsl(var(--destructive) / 0.1)\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).bg-emerald-500 {\n--tw-bg-opacity: 1;\nbackground-color: rgb(16 185 129 / var(--tw-bg-opacity, 1))\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).bg-field-page {\n--tw-bg-opacity: 1;\nbackground-color: hsl(var(--field, var(--background)) / var(--field-alpha, var(--tw-bg-opacity, 1)))\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).bg-muted-foreground\\/50 {\nbackground-color: hsl(var(--muted-foreground) / 0.5)\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).bg-muted\\/30 {\nbackground-color: hsl(var(--muted) / 0.3)\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).bg-muted\\/40 {\nbackground-color: hsl(var(--muted) / 0.4)\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).bg-popover {\nbackground-color: hsl(var(--popover))\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).bg-primary\\/10 {\nbackground-color: hsl(var(--primary) / 0.1)\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).bg-primary\\/15 {\nbackground-color: hsl(var(--primary) / 0.15)\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).p-0\\.5 {\npadding: 0.125rem\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).px-1 {\npadding-left: 0.25rem;\npadding-right: 0.25rem\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).px-2 {\npadding-left: 0.5rem;\npadding-right: 0.5rem\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).px-2\\.5 {\npadding-left: 0.625rem;\npadding-right: 0.625rem\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).px-3 {\npadding-left: 0.75rem;\npadding-right: 0.75rem\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).px-4 {\npadding-left: 1rem;\npadding-right: 1rem\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).py-0\\.5 {\npadding-top: 0.125rem;\npadding-bottom: 0.125rem\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).py-1\\.5 {\npadding-top: 0.375rem;\npadding-bottom: 0.375rem\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).py-2 {\npadding-top: 0.5rem;\npadding-bottom: 0.5rem\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).py-2\\.5 {\npadding-top: 0.625rem;\npadding-bottom: 0.625rem\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).py-3 {\npadding-top: 0.75rem;\npadding-bottom: 0.75rem\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).text-left {\ntext-align: left\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).text-\\[11\\.5px\\] {\nfont-size: 11.5px\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).text-\\[11px\\] {\nfont-size: 11px\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).text-\\[12\\.5px\\] {\nfont-size: 12.5px\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).text-\\[12px\\] {\nfont-size: 12px\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).text-\\[13px\\] {\nfont-size: 13px\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).font-medium {\nfont-weight: 500\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).tabular-nums {\n--tw-numeric-spacing: tabular-nums;\nfont-variant-numeric: var(--tw-ordinal) var(--tw-slashed-zero) var(--tw-numeric-figure) var(--tw-numeric-spacing) var(--tw-numeric-fraction)\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).leading-snug {\nline-height: 1.375\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).tracking-\\[0\\.15em\\] {\nletter-spacing: 0.15em\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).text-destructive {\ncolor: hsl(var(--destructive))\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).text-muted-foreground {\ncolor: hsl(var(--muted-foreground))\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).text-popover-foreground {\ncolor: hsl(var(--popover-foreground))\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).text-primary {\ncolor: hsl(var(--primary))\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).opacity-70 {\nopacity: 0.7\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).opacity-80 {\nopacity: 0.8\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).shadow-elev-3 {\n--tw-shadow: var(--shadow-3);\n--tw-shadow-colored: var(--shadow-3);\nbox-shadow: var(--tw-ring-offset-shadow, 0 0 #0000), var(--tw-ring-shadow, 0 0 #0000), var(--tw-shadow)\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).outline {\noutline-style: solid\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).ring-2 {\n--tw-ring-offset-shadow: var(--tw-ring-inset) 0 0 0 var(--tw-ring-offset-width) var(--tw-ring-offset-color);\n--tw-ring-shadow: var(--tw-ring-inset) 0 0 0 calc(2px + var(--tw-ring-offset-width)) var(--tw-ring-color);\nbox-shadow: var(--tw-ring-offset-shadow), var(--tw-ring-shadow), var(--tw-shadow, 0 0 #0000)\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).ring-background {\n--tw-ring-color: hsl(var(--background))\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).filter {\nfilter: var(--tw-blur) var(--tw-brightness) var(--tw-contrast) var(--tw-grayscale) var(--tw-hue-rotate) var(--tw-invert) var(--tw-saturate) var(--tw-sepia) var(--tw-drop-shadow)\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).transition-colors {\ntransition-property: color, background-color, border-color, text-decoration-color, fill, stroke;\ntransition-timing-function: cubic-bezier(0.4, 0, 0.2, 1);\ntransition-duration: 150ms\n}\n@keyframes enter {\nfrom {\nopacity: var(--tw-enter-opacity, 1);\ntransform: translate3d(var(--tw-enter-translate-x, 0), var(--tw-enter-translate-y, 0), 0) scale3d(var(--tw-enter-scale, 1), var(--tw-enter-scale, 1), var(--tw-enter-scale, 1)) rotate(var(--tw-enter-rotate, 0))\n}\n}\n@keyframes exit {\nto {\nopacity: var(--tw-exit-opacity, 1);\ntransform: translate3d(var(--tw-exit-translate-x, 0), var(--tw-exit-translate-y, 0), 0) scale3d(var(--tw-exit-scale, 1), var(--tw-exit-scale, 1), var(--tw-exit-scale, 1)) rotate(var(--tw-exit-rotate, 0))\n}\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).hover\\:bg-muted:hover {\nbackground-color: hsl(var(--muted))\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).hover\\:bg-primary\\/15:hover {\nbackground-color: hsl(var(--primary) / 0.15)\n}\n:where([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).hover\\:text-foreground:hover {\ncolor: hsl(var(--foreground))\n}\n@media (min-width: 640px) {\n:is([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).sm\\:flex-row {\nflex-direction: row\n}\n:is([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).sm\\:items-start {\nalign-items: flex-start\n}\n:is([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).sm\\:items-center {\nalign-items: center\n}\n:is([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).sm\\:justify-between {\njustify-content: space-between\n}\n}\n@media (pointer:coarse) {\n:is([data-timon-plugin="machines"],[data-timon-plugin="machines"] *).\\[\\@media_\\(pointer\\:coarse\\)\\]\\:text-\\[16px\\] {\nfont-size: 16px\n}\n}';

// src/scope.tsx
import { createElement, Fragment } from "react";
import { scopedToPackage } from "@timon/system";
var PLUGIN = "machines";
var PackageScope = scopedToPackage(PLUGIN, ({ children }) => /* @__PURE__ */ createElement(Fragment, null, children));

// src/switcher.tsx
import { createElement as createElement3, Fragment as Fragment3, useEffect as useEffect2, useState as useState2 } from "react";
import { createPortal } from "react-dom";
import { activeMachineId, DropdownMenuGroup, fleetErrorKind, LOCAL_MACHINE_ID, MENU_DIMMED, MENU_FOLLOWS, remoteAccountLabel, requestAddMachine, switchToMachine, toast, useHoldNavExpanded, useNavChrome, useSettingsNavigation } from "@timon/system";
import { cn, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@timon/ui";

// src/banner.tsx
import { createElement as createElement2, Fragment as Fragment2, useEffect, useState } from "react";
import { apiLevelVerdict, BackToLocalButton, machineSessionStorage, probeMachine } from "@timon/system";
import { Button } from "@timon/ui";
var PROBE_INTERVAL_MS = 3e4;
var DISMISSED_KEY = "timon.machines.levelNoticeDismissed";
function dismissedThisSession() {
  try {
    return machineSessionStorage()?.getItem(DISMISSED_KEY) === "1";
  } catch {
    return false;
  }
}
function MachineBanner({ machineId, machine }) {
  const [unreachable, setUnreachable] = useState(false);
  const [dismissed, setDismissed] = useState(dismissedThisSession);
  useEffect(() => {
    let stopped = false;
    const check = async () => {
      if (document.visibilityState !== "visible") return;
      const result = await probeMachine(machineId);
      if (stopped) return;
      if (!result.ok) return;
      updateFleetMachine(result.value.machine);
      setUnreachable(!result.value.reachable);
    };
    const timer = setInterval(() => {
      void check();
    }, PROBE_INTERVAL_MS);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [machineId]);
  const name = machine?.name ?? t("machines.blocked.unnamed");
  const verdict = machine ? apiLevelVerdict(machine.api_level) : "ok";
  const levelNotice = !dismissed && (verdict === "unknown" || verdict === "newer");
  if (!unreachable && !levelNotice) return null;
  const dismiss = () => {
    setDismissed(true);
    try {
      machineSessionStorage()?.setItem(DISMISSED_KEY, "1");
    } catch {
    }
  };
  return /* @__PURE__ */ createElement2(
    "div",
    {
      role: unreachable ? "alert" : "status",
      className: "fixed bottom-4 left-1/2 z-40 flex w-[min(36rem,calc(100vw-2rem))] -translate-x-1/2 flex-wrap items-center gap-3 rounded-xl bg-popover px-4 py-3 text-[13px] text-popover-foreground shadow-elev-3"
    },
    /* @__PURE__ */ createElement2("p", { className: "m-0 min-w-0 flex-1 leading-snug" }, unreachable ? t("machines.banner.unreachable", { name }) : t(verdict === "newer" ? "machines.banner.apiNewer" : "machines.banner.apiUnknown", { name })),
    /* @__PURE__ */ createElement2("div", { className: "flex shrink-0 flex-wrap items-start gap-2" }, unreachable ? /* @__PURE__ */ createElement2(Fragment2, null, /* @__PURE__ */ createElement2(BackToLocalButton, null), /* @__PURE__ */ createElement2(Button, { type: "button", size: "sm", variant: "ghost", onClick: () => {
      window.location.reload();
    } }, t("machines.banner.retry"))) : /* @__PURE__ */ createElement2(Button, { type: "button", size: "sm", variant: "ghost", onClick: dismiss }, t("machines.banner.dismiss")))
  );
}

// src/settings-target.ts
var MACHINES_SETTINGS_TARGET = { category: "plugins", tab: PLUGIN };

// src/switcher.tsx
function MachineIcon({ local, status }) {
  const Icon = local ? Laptop : Server;
  return /* @__PURE__ */ createElement3("span", { className: "relative shrink-0" }, /* @__PURE__ */ createElement3(Icon, { className: "size-4", "aria-hidden": true }), /* @__PURE__ */ createElement3(StatusDot, { status, className: "absolute -bottom-0.5 -right-0.5 size-1.5 ring-2 ring-background" }));
}
function MachineSwitcher() {
  const { expanded, forceLabel } = useNavChrome();
  const showLabel = expanded || forceLabel;
  const fleet = useFleet();
  const settings = useSettingsNavigation();
  const [switching, setSwitching] = useState2(null);
  const [open, setOpen] = useState2(false);
  useHoldNavExpanded(open);
  const [activeId, setActiveId] = useState2(LOCAL_MACHINE_ID);
  useEffect2(() => {
    setActiveId(activeMachineId());
  }, []);
  const local = activeId === LOCAL_MACHINE_ID;
  const active = local ? null : fleet.machines?.find((m) => m.id === activeId) ?? null;
  const name = local ? t("machines.thisComputer") : active?.name ?? "…";
  const account = active ? remoteAccountLabel(active) : null;
  const status = local ? "online" : active?.status ?? "unknown";
  const go = async (id, label) => {
    if (id === activeId) return;
    setSwitching(label);
    const outcome = await switchToMachine(id);
    if (outcome.ok) {
      if (outcome.kept) setSwitching(null);
      return;
    }
    setSwitching(null);
    toast.error(t(`machines.errors.${fleetErrorKind(outcome)}`));
    void refreshFleet();
  };
  const title = switching ? t("machines.switcher.switching", { name: switching }) : name;
  return /* @__PURE__ */ createElement3(Fragment3, null, /* @__PURE__ */ createElement3(DropdownMenu, { modal: false, open, onOpenChange: setOpen }, /* @__PURE__ */ createElement3(DropdownMenuTrigger, { asChild: true }, /* @__PURE__ */ createElement3(
    "button",
    {
      type: "button",
      "aria-label": t("machines.switcher.trigger", { name }),
      title: showLabel ? void 0 : title,
      disabled: switching !== null,
      className: cn(
        "flex w-full items-center gap-3 overflow-hidden whitespace-nowrap rounded-md px-3 py-2 text-left text-[12.5px] transition-colors",
        // Another machine is driven: it must show at a glance.
        local ? "text-muted-foreground hover:bg-muted hover:text-foreground" : "bg-primary/10 text-primary hover:bg-primary/15"
      )
    },
    /* @__PURE__ */ createElement3(MachineIcon, { local, status }),
    showLabel && /* @__PURE__ */ createElement3(Fragment3, null, /* @__PURE__ */ createElement3("span", { className: "flex min-w-0 flex-1 flex-col" }, /* @__PURE__ */ createElement3("span", { className: "truncate" }, title), account && !switching && /* @__PURE__ */ createElement3("span", { className: "truncate text-[11px] opacity-80" }, t("machines.switcher.actingAs", { account }))), /* @__PURE__ */ createElement3(ChevronsUpDown, { className: "size-3.5 shrink-0 opacity-70", "aria-hidden": true }))
  )), /* @__PURE__ */ createElement3(DropdownMenuContent, { side: "top", align: "start", style: { width: "18rem", maxWidth: "calc(100vw - 1rem)" } }, /* @__PURE__ */ createElement3(PackageScope, null, /* @__PURE__ */ createElement3(DropdownMenuLabel, { className: "text-[12px] text-muted-foreground" }, t("machines.switcher.menuTitle")), /* @__PURE__ */ createElement3(DropdownMenuGroup, null, /* @__PURE__ */ createElement3(DropdownMenuItem, { onSelect: () => void go(LOCAL_MACHINE_ID, t("machines.thisComputer")), className: "gap-2.5" }, /* @__PURE__ */ createElement3(MachineIcon, { local: true, status: "online" }), /* @__PURE__ */ createElement3("span", { className: "min-w-0 flex-1 truncate" }, t("machines.thisComputer")), local && /* @__PURE__ */ createElement3(Check, { className: cn("size-4 text-primary", MENU_FOLLOWS), "aria-label": t("machines.switcher.active") })), (fleet.machines ?? []).map((machine) => {
    const as = remoteAccountLabel(machine);
    return /* @__PURE__ */ createElement3(DropdownMenuItem, { key: machine.id, onSelect: () => void go(machine.id, machine.name), className: "gap-2.5" }, /* @__PURE__ */ createElement3(MachineIcon, { local: false, status: machine.status }), /* @__PURE__ */ createElement3("span", { className: "flex min-w-0 flex-1 flex-col" }, /* @__PURE__ */ createElement3("span", { className: "truncate" }, machine.name), as && /* @__PURE__ */ createElement3("span", { className: cn("truncate text-[11px]", MENU_DIMMED) }, t("machines.switcher.actingAs", { account: as }))), machine.id === activeId && /* @__PURE__ */ createElement3(Check, { className: cn("size-4 text-primary", MENU_FOLLOWS), "aria-label": t("machines.switcher.active") }));
  }), fleet.failed && fleet.machines === null && /* @__PURE__ */ createElement3("p", { role: "alert", className: "px-2 py-1.5 text-[12px] text-destructive" }, t("machines.switcher.loadError"))), /* @__PURE__ */ createElement3(DropdownMenuGroup, { className: "mt-1.5" }, /* @__PURE__ */ createElement3(DropdownMenuItem, { onSelect: () => {
    requestAddMachine();
    settings.open(MACHINES_SETTINGS_TARGET);
  }, className: "gap-2.5" }, /* @__PURE__ */ createElement3(Plus, { className: "size-4", "aria-hidden": true }), t("machines.switcher.add")), /* @__PURE__ */ createElement3(DropdownMenuItem, { onSelect: () => {
    settings.open(MACHINES_SETTINGS_TARGET);
  }, className: "gap-2.5" }, /* @__PURE__ */ createElement3(Settings2, { className: "size-4", "aria-hidden": true }), t("machines.switcher.manage")))))), !forceLabel && !local && typeof document !== "undefined" && createPortal(/* @__PURE__ */ createElement3(PackageScope, null, /* @__PURE__ */ createElement3(MachineBanner, { machineId: activeId, machine: active })), document.body));
}

// src/client.tsx
var Settings = lazy(() => import("/api/ui/plugin-bundles/machines/client-settings-NOC4LEJM.js").then((m) => ({ default: m.MachinesSettings })));
function apply(ctx) {
  ctx.effect(() => installPackageStyles(PLUGIN, styles_default));
  ctx.effect(() => ctx.slots.register({ slot: "settings.section" }, scopedToPackage2(PLUGIN, () => /* @__PURE__ */ createElement4(Suspense, { fallback: null }, /* @__PURE__ */ createElement4(Settings, null)))));
  ctx.effect(() => ctx.slots.register({ slot: "nav.footer" }, scopedToPackage2(PLUGIN, MachineSwitcher)));
}
export {
  apply
};
