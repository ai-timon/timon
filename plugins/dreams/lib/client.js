import {
  t
} from "/api/ui/plugin-bundles/dreams/client-chunk-KNVMG3DH.js";

// src/client.tsx
import { createElement as createElement3, lazy, Suspense } from "react";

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

// ../../app/node_modules/lucide-react/dist/esm/icons/sparkles.js
var Sparkles = createLucideIcon("Sparkles", [
  [
    "path",
    {
      d: "M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z",
      key: "4pj2yx"
    }
  ],
  ["path", { d: "M20 3v4", key: "1olli1" }],
  ["path", { d: "M22 5h-4", key: "1gvqau" }],
  ["path", { d: "M4 17v2", key: "vumght" }],
  ["path", { d: "M5 18H3", key: "zchphs" }]
]);

// src/client.tsx
import {
  installPackageStyles,
  registerCockpitCard,
  registerProductPage,
  scopedToPackage,
  whileModuleOption
} from "@timon/system";

// timon:styles
var styles_default = ':where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).visible {\nvisibility: visible\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).relative {\nposition: relative\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).mx-auto {\nmargin-left: auto;\nmargin-right: auto\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).mb-1\\.5 {\nmargin-bottom: 0.375rem\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).mb-2 {\nmargin-bottom: 0.5rem\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).mb-4 {\nmargin-bottom: 1rem\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).ml-auto {\nmargin-left: auto\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).mr-2 {\nmargin-right: 0.5rem\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).mt-1 {\nmargin-top: 0.25rem\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).mt-1\\.5 {\nmargin-top: 0.375rem\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).mt-2 {\nmargin-top: 0.5rem\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).mt-3 {\nmargin-top: 0.75rem\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).flex {\ndisplay: flex\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).inline-flex {\ndisplay: inline-flex\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).size-1\\.5 {\nwidth: 0.375rem;\nheight: 0.375rem\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).h-full {\nheight: 100%\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).min-h-0 {\nmin-height: 0px\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).min-w-0 {\nmin-width: 0px\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).max-w-3xl {\nmax-width: 48rem\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).flex-1 {\nflex: 1 1 0%\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).shrink-0 {\nflex-shrink: 0\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).flex-col {\nflex-direction: column\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).flex-wrap {\nflex-wrap: wrap\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).items-center {\nalign-items: center\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).justify-center {\njustify-content: center\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).gap-0\\.5 {\ngap: 0.125rem\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).gap-1 {\ngap: 0.25rem\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).gap-1\\.5 {\ngap: 0.375rem\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).gap-2 {\ngap: 0.5rem\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).gap-3 {\ngap: 0.75rem\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).overflow-auto {\noverflow: auto\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).truncate {\noverflow: hidden;\ntext-overflow: ellipsis;\nwhite-space: nowrap\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).whitespace-pre-wrap {\nwhite-space: pre-wrap\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).rounded {\nborder-radius: calc(var(--radius) * 0.4)\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).rounded-full {\nborder-radius: 9999px\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).rounded-lg {\nborder-radius: var(--radius)\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).rounded-md {\nborder-radius: calc(var(--radius) * 0.8)\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).border {\nborder-width: 1px\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).border-l-4 {\nborder-left-width: 4px\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).border-border {\nborder-color: hsl(var(--border))\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).border-emerald-500\\/40 {\nborder-color: rgb(16 185 129 / 0.4)\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).border-l-amber-500 {\n--tw-border-opacity: 1;\nborder-left-color: rgb(245 158 11 / var(--tw-border-opacity, 1))\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).border-l-sky-500 {\n--tw-border-opacity: 1;\nborder-left-color: rgb(14 165 233 / var(--tw-border-opacity, 1))\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).bg-background {\nbackground-color: hsl(var(--background))\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).bg-card {\nbackground-color: hsl(var(--card))\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).bg-emerald-400 {\n--tw-bg-opacity: 1;\nbackground-color: rgb(52 211 153 / var(--tw-bg-opacity, 1))\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).bg-emerald-500\\/10 {\nbackground-color: rgb(16 185 129 / 0.1)\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).bg-field-page {\n--tw-bg-opacity: 1;\nbackground-color: hsl(var(--field, var(--background)) / var(--field-alpha, var(--tw-bg-opacity, 1)))\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).bg-muted-foreground\\/50 {\nbackground-color: hsl(var(--muted-foreground) / 0.5)\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).bg-muted\\/20 {\nbackground-color: hsl(var(--muted) / 0.2)\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).bg-muted\\/30 {\nbackground-color: hsl(var(--muted) / 0.3)\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).bg-muted\\/40 {\nbackground-color: hsl(var(--muted) / 0.4)\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).p-0\\.5 {\npadding: 0.125rem\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).p-3\\.5 {\npadding: 0.875rem\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).px-2\\.5 {\npadding-left: 0.625rem;\npadding-right: 0.625rem\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).px-4 {\npadding-left: 1rem;\npadding-right: 1rem\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).py-1 {\npadding-top: 0.25rem;\npadding-bottom: 0.25rem\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).py-2 {\npadding-top: 0.5rem;\npadding-bottom: 0.5rem\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).py-2\\.5 {\npadding-top: 0.625rem;\npadding-bottom: 0.625rem\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).py-3 {\npadding-top: 0.75rem;\npadding-bottom: 0.75rem\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).py-5 {\npadding-top: 1.25rem;\npadding-bottom: 1.25rem\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).py-6 {\npadding-top: 1.5rem;\npadding-bottom: 1.5rem\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).font-mono {\nfont-family: var(--font-mono), ui-monospace, monospace\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).text-\\[10\\.5px\\] {\nfont-size: 10.5px\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).text-\\[10px\\] {\nfont-size: 10px\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).text-\\[11\\.5px\\] {\nfont-size: 11.5px\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).text-\\[11px\\] {\nfont-size: 11px\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).text-\\[12px\\] {\nfont-size: 12px\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).text-\\[13px\\] {\nfont-size: 13px\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).text-\\[14px\\] {\nfont-size: 14px\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).text-lg {\nfont-size: 1.125rem;\nline-height: 1.75rem\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).text-sm {\nfont-size: 0.875rem;\nline-height: 1.25rem\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).font-medium {\nfont-weight: 500\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).font-semibold {\nfont-weight: 600\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).uppercase {\ntext-transform: uppercase\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).italic {\nfont-style: italic\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).leading-none {\nline-height: 1\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).leading-relaxed {\nline-height: 1.625\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).leading-snug {\nline-height: 1.375\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).tracking-\\[0\\.14em\\] {\nletter-spacing: 0.14em\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).tracking-\\[0\\.1em\\] {\nletter-spacing: 0.1em\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).text-emerald-400 {\n--tw-text-opacity: 1;\ncolor: rgb(52 211 153 / var(--tw-text-opacity, 1))\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).text-foreground\\/85 {\ncolor: hsl(var(--foreground) / 0.85)\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).text-foreground\\/90 {\ncolor: hsl(var(--foreground) / 0.9)\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).text-muted-foreground {\ncolor: hsl(var(--muted-foreground))\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).text-muted-foreground\\/50 {\ncolor: hsl(var(--muted-foreground) / 0.5)\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).text-muted-foreground\\/60 {\ncolor: hsl(var(--muted-foreground) / 0.6)\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).text-sky-500 {\n--tw-text-opacity: 1;\ncolor: rgb(14 165 233 / var(--tw-text-opacity, 1))\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).underline {\ntext-decoration-line: underline\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).underline-offset-2 {\ntext-underline-offset: 2px\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).shadow-sm {\n--tw-shadow: 0 1px 2px 0 rgb(0 0 0 / 0.05);\n--tw-shadow-colored: 0 1px 2px 0 var(--tw-shadow-color);\nbox-shadow: var(--tw-ring-offset-shadow, 0 0 #0000), var(--tw-ring-shadow, 0 0 #0000), var(--tw-shadow)\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).outline {\noutline-style: solid\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).filter {\nfilter: var(--tw-blur) var(--tw-brightness) var(--tw-contrast) var(--tw-grayscale) var(--tw-hue-rotate) var(--tw-invert) var(--tw-saturate) var(--tw-sepia) var(--tw-drop-shadow)\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).transition-colors {\ntransition-property: color, background-color, border-color, text-decoration-color, fill, stroke;\ntransition-timing-function: cubic-bezier(0.4, 0, 0.2, 1);\ntransition-duration: 150ms\n}\n@keyframes enter {\nfrom {\nopacity: var(--tw-enter-opacity, 1);\ntransform: translate3d(var(--tw-enter-translate-x, 0), var(--tw-enter-translate-y, 0), 0) scale3d(var(--tw-enter-scale, 1), var(--tw-enter-scale, 1), var(--tw-enter-scale, 1)) rotate(var(--tw-enter-rotate, 0))\n}\n}\n@keyframes exit {\nto {\nopacity: var(--tw-exit-opacity, 1);\ntransform: translate3d(var(--tw-exit-translate-x, 0), var(--tw-exit-translate-y, 0), 0) scale3d(var(--tw-exit-scale, 1), var(--tw-exit-scale, 1), var(--tw-exit-scale, 1)) rotate(var(--tw-exit-rotate, 0))\n}\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).running {\nanimation-play-state: running\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).hover\\:bg-emerald-500\\/15:hover {\nbackground-color: rgb(16 185 129 / 0.15)\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).hover\\:bg-primary\\/10:hover {\nbackground-color: hsl(var(--primary) / 0.1)\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).hover\\:text-foreground:hover {\ncolor: hsl(var(--foreground))\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).hover\\:text-sky-400:hover {\n--tw-text-opacity: 1;\ncolor: rgb(56 189 248 / var(--tw-text-opacity, 1))\n}\n:where([data-timon-plugin="dreams"],[data-timon-plugin="dreams"] *).disabled\\:opacity-50:disabled {\nopacity: 0.5\n}';

// src/client.tsx
var PLUGIN = "dreams";
var PICTO = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z"/><path d="M16.5 3.5v3M15 5h3M20.2 8.5v2.4M19 9.7h2.4"/></svg>';
var DreamsPage = lazy(() => import("/api/ui/plugin-bundles/dreams/client-page-BAOPXEKR.js"));
var DreamsTile = lazy(() => import("/api/ui/plugin-bundles/dreams/client-cockpit-dreams-tile-CDLGYI4H.js"));
function Page() {
  return /* @__PURE__ */ createElement3(Suspense, { fallback: null }, /* @__PURE__ */ createElement3(DreamsPage, null));
}
function Card(props) {
  return /* @__PURE__ */ createElement3(Suspense, { fallback: null }, /* @__PURE__ */ createElement3(DreamsTile, { ...props }));
}
function apply(ctx) {
  ctx.effect(() => installPackageStyles(PLUGIN, styles_default));
  whileModuleOption(ctx, "@timon/dreams", "ui", (held) => {
    registerProductPage(held, {
      route: "/dreams",
      Component: scopedToPackage(PLUGIN, Page),
      nav: { label: () => t("nav"), icon: Sparkles, order: 100, zone: "nav.dreams" }
    });
    registerCockpitCard(held, {
      key: "dreams",
      zone: "cockpit.dreams",
      widget: {
        title: t("widget.title"),
        description: t("widget.description"),
        icon: PICTO,
        height: 220,
        minHeight: 120,
        frame: "none",
        // The place a person gave the card while the dreams were a module.
        formerIds: ["plugin:@timon/dreams:dreams"]
      },
      Component: scopedToPackage(PLUGIN, Card)
    });
  });
}
export {
  apply
};
