// src/client.tsx
import { installPackageStyles, scopedToPackage } from "@timon/system";

// timon:styles
var styles_default = ":where([data-timon-in-jobs]) .sr-only, :where([data-timon-in-jobs]).sr-only {\nposition: absolute;\nwidth: 1px;\nheight: 1px;\npadding: 0;\nmargin: -1px;\noverflow: hidden;\nclip: rect(0, 0, 0, 0);\nwhite-space: nowrap;\nborder-width: 0\n}\n:where([data-timon-in-jobs]) .visible, :where([data-timon-in-jobs]).visible {\nvisibility: visible\n}\n:where([data-timon-in-jobs]) .absolute, :where([data-timon-in-jobs]).absolute {\nposition: absolute\n}\n:where([data-timon-in-jobs]) .relative, :where([data-timon-in-jobs]).relative {\nposition: relative\n}\n:where([data-timon-in-jobs]) .-inset-1, :where([data-timon-in-jobs]).-inset-1 {\ninset: -0.25rem\n}\n:where([data-timon-in-jobs]) .inset-0, :where([data-timon-in-jobs]).inset-0 {\ninset: 0px\n}\n:where([data-timon-in-jobs]) .inset-\\[14\\%\\], :where([data-timon-in-jobs]).inset-\\[14\\%\\] {\ninset: 14%\n}\n:where([data-timon-in-jobs]) .col-start-2, :where([data-timon-in-jobs]).col-start-2 {\ngrid-column-start: 2\n}\n:where([data-timon-in-jobs]) .row-span-2, :where([data-timon-in-jobs]).row-span-2 {\ngrid-row: span 2 / span 2\n}\n:where([data-timon-in-jobs]) .mx-2, :where([data-timon-in-jobs]).mx-2 {\nmargin-left: 0.5rem;\nmargin-right: 0.5rem\n}\n:where([data-timon-in-jobs]) .ml-2, :where([data-timon-in-jobs]).ml-2 {\nmargin-left: 0.5rem\n}\n:where([data-timon-in-jobs]) .ml-auto, :where([data-timon-in-jobs]).ml-auto {\nmargin-left: auto\n}\n:where([data-timon-in-jobs]) .mt-0\\.5, :where([data-timon-in-jobs]).mt-0\\.5 {\nmargin-top: 0.125rem\n}\n:where([data-timon-in-jobs]) .mt-\\[0\\.1875rem\\], :where([data-timon-in-jobs]).mt-\\[0\\.1875rem\\] {\nmargin-top: 0.1875rem\n}\n:where([data-timon-in-jobs]) .line-clamp-2, :where([data-timon-in-jobs]).line-clamp-2 {\noverflow: hidden;\ndisplay: -webkit-box;\n-webkit-box-orient: vertical;\n-webkit-line-clamp: 2\n}\n:where([data-timon-in-jobs]) .line-clamp-3, :where([data-timon-in-jobs]).line-clamp-3 {\noverflow: hidden;\ndisplay: -webkit-box;\n-webkit-box-orient: vertical;\n-webkit-line-clamp: 3\n}\n:where([data-timon-in-jobs]) .block, :where([data-timon-in-jobs]).block {\ndisplay: block\n}\n:where([data-timon-in-jobs]) .flex, :where([data-timon-in-jobs]).flex {\ndisplay: flex\n}\n:where([data-timon-in-jobs]) .inline-flex, :where([data-timon-in-jobs]).inline-flex {\ndisplay: inline-flex\n}\n:where([data-timon-in-jobs]) .grid, :where([data-timon-in-jobs]).grid {\ndisplay: grid\n}\n:where([data-timon-in-jobs]) .hidden, :where([data-timon-in-jobs]).hidden {\ndisplay: none\n}\n:where([data-timon-in-jobs]) .size-2, :where([data-timon-in-jobs]).size-2 {\nwidth: 0.5rem;\nheight: 0.5rem\n}\n:where([data-timon-in-jobs]) .size-3\\.5, :where([data-timon-in-jobs]).size-3\\.5 {\nwidth: 0.875rem;\nheight: 0.875rem\n}\n:where([data-timon-in-jobs]) .size-4, :where([data-timon-in-jobs]).size-4 {\nwidth: 1rem;\nheight: 1rem\n}\n:where([data-timon-in-jobs]) .size-\\[--ring\\], :where([data-timon-in-jobs]).size-\\[--ring\\] {\nwidth: var(--ring);\nheight: var(--ring)\n}\n:where([data-timon-in-jobs]) .size-full, :where([data-timon-in-jobs]).size-full {\nwidth: 100%;\nheight: 100%\n}\n:where([data-timon-in-jobs]) .h-5, :where([data-timon-in-jobs]).h-5 {\nheight: 1.25rem\n}\n:where([data-timon-in-jobs]) .min-h-7, :where([data-timon-in-jobs]).min-h-7 {\nmin-height: 1.75rem\n}\n:where([data-timon-in-jobs]) .w-auto, :where([data-timon-in-jobs]).w-auto {\nwidth: auto\n}\n:where([data-timon-in-jobs]) .w-full, :where([data-timon-in-jobs]).w-full {\nwidth: 100%\n}\n:where([data-timon-in-jobs]) .min-w-0, :where([data-timon-in-jobs]).min-w-0 {\nmin-width: 0px\n}\n:where([data-timon-in-jobs]) .max-w-\\[11rem\\], :where([data-timon-in-jobs]).max-w-\\[11rem\\] {\nmax-width: 11rem\n}\n:where([data-timon-in-jobs]) .max-w-\\[40\\%\\], :where([data-timon-in-jobs]).max-w-\\[40\\%\\] {\nmax-width: 40%\n}\n:where([data-timon-in-jobs]) .max-w-full, :where([data-timon-in-jobs]).max-w-full {\nmax-width: 100%\n}\n:where([data-timon-in-jobs]) .flex-1, :where([data-timon-in-jobs]).flex-1 {\nflex: 1 1 0%\n}\n:where([data-timon-in-jobs]) .shrink-0, :where([data-timon-in-jobs]).shrink-0 {\nflex-shrink: 0\n}\n:where([data-timon-in-jobs]) .-rotate-90, :where([data-timon-in-jobs]).-rotate-90 {\n--tw-rotate: -90deg;\ntransform: translate(var(--tw-translate-x), var(--tw-translate-y)) rotate(var(--tw-rotate)) skewX(var(--tw-skew-x)) skewY(var(--tw-skew-y)) scaleX(var(--tw-scale-x)) scaleY(var(--tw-scale-y))\n}\n:where([data-timon-in-jobs]) .rotate-180, :where([data-timon-in-jobs]).rotate-180 {\n--tw-rotate: 180deg;\ntransform: translate(var(--tw-translate-x), var(--tw-translate-y)) rotate(var(--tw-rotate)) skewX(var(--tw-skew-x)) skewY(var(--tw-skew-y)) scaleX(var(--tw-scale-x)) scaleY(var(--tw-scale-y))\n}\n:where([data-timon-in-jobs]) .transform, :where([data-timon-in-jobs]).transform {\ntransform: translate(var(--tw-translate-x), var(--tw-translate-y)) rotate(var(--tw-rotate)) skewX(var(--tw-skew-x)) skewY(var(--tw-skew-y)) scaleX(var(--tw-scale-x)) scaleY(var(--tw-scale-y))\n}\n:where([data-timon-in-jobs]) .grid-cols-\\[var\\(--ring\\)_minmax\\(0\\2c 1fr\\)\\], :where([data-timon-in-jobs]).grid-cols-\\[var\\(--ring\\)_minmax\\(0\\2c 1fr\\)\\] {\ngrid-template-columns: var(--ring) minmax(0,1fr)\n}\n:where([data-timon-in-jobs]) .flex-col, :where([data-timon-in-jobs]).flex-col {\nflex-direction: column\n}\n:where([data-timon-in-jobs]) .flex-wrap, :where([data-timon-in-jobs]).flex-wrap {\nflex-wrap: wrap\n}\n:where([data-timon-in-jobs]) .place-items-center, :where([data-timon-in-jobs]).place-items-center {\nplace-items: center\n}\n:where([data-timon-in-jobs]) .items-start, :where([data-timon-in-jobs]).items-start {\nalign-items: flex-start\n}\n:where([data-timon-in-jobs]) .items-center, :where([data-timon-in-jobs]).items-center {\nalign-items: center\n}\n:where([data-timon-in-jobs]) .items-baseline, :where([data-timon-in-jobs]).items-baseline {\nalign-items: baseline\n}\n:where([data-timon-in-jobs]) .justify-between, :where([data-timon-in-jobs]).justify-between {\njustify-content: space-between\n}\n:where([data-timon-in-jobs]) .gap-1\\.5, :where([data-timon-in-jobs]).gap-1\\.5 {\ngap: 0.375rem\n}\n:where([data-timon-in-jobs]) .gap-2, :where([data-timon-in-jobs]).gap-2 {\ngap: 0.5rem\n}\n:where([data-timon-in-jobs]) .gap-2\\.5, :where([data-timon-in-jobs]).gap-2\\.5 {\ngap: 0.625rem\n}\n:where([data-timon-in-jobs]) .gap-3, :where([data-timon-in-jobs]).gap-3 {\ngap: 0.75rem\n}\n:where([data-timon-in-jobs]) .gap-6, :where([data-timon-in-jobs]).gap-6 {\ngap: 1.5rem\n}\n:where([data-timon-in-jobs]) .gap-x-2, :where([data-timon-in-jobs]).gap-x-2 {\ncolumn-gap: 0.5rem\n}\n:where([data-timon-in-jobs]) .gap-x-4, :where([data-timon-in-jobs]).gap-x-4 {\ncolumn-gap: 1rem\n}\n:where([data-timon-in-jobs]) .gap-x-6, :where([data-timon-in-jobs]).gap-x-6 {\ncolumn-gap: 1.5rem\n}\n:where([data-timon-in-jobs]) .gap-y-1\\.5, :where([data-timon-in-jobs]).gap-y-1\\.5 {\nrow-gap: 0.375rem\n}\n:where([data-timon-in-jobs]) .gap-y-2, :where([data-timon-in-jobs]).gap-y-2 {\nrow-gap: 0.5rem\n}\n:where([data-timon-in-jobs]) .gap-y-4, :where([data-timon-in-jobs]).gap-y-4 {\nrow-gap: 1rem\n}\n:where([data-timon-in-jobs]) :is(.space-y-0\\.5 > :not([hidden]) ~ :not([hidden])), :where([data-timon-in-jobs]):is(.space-y-0\\.5 > :not([hidden]) ~ :not([hidden])) {\n--tw-space-y-reverse: 0;\nmargin-top: calc(0.125rem * calc(1 - var(--tw-space-y-reverse)));\nmargin-bottom: calc(0.125rem * var(--tw-space-y-reverse))\n}\n:where([data-timon-in-jobs]) :is(.space-y-1 > :not([hidden]) ~ :not([hidden])), :where([data-timon-in-jobs]):is(.space-y-1 > :not([hidden]) ~ :not([hidden])) {\n--tw-space-y-reverse: 0;\nmargin-top: calc(0.25rem * calc(1 - var(--tw-space-y-reverse)));\nmargin-bottom: calc(0.25rem * var(--tw-space-y-reverse))\n}\n:where([data-timon-in-jobs]) :is(.space-y-1\\.5 > :not([hidden]) ~ :not([hidden])), :where([data-timon-in-jobs]):is(.space-y-1\\.5 > :not([hidden]) ~ :not([hidden])) {\n--tw-space-y-reverse: 0;\nmargin-top: calc(0.375rem * calc(1 - var(--tw-space-y-reverse)));\nmargin-bottom: calc(0.375rem * var(--tw-space-y-reverse))\n}\n:where([data-timon-in-jobs]) :is(.space-y-2 > :not([hidden]) ~ :not([hidden])), :where([data-timon-in-jobs]):is(.space-y-2 > :not([hidden]) ~ :not([hidden])) {\n--tw-space-y-reverse: 0;\nmargin-top: calc(0.5rem * calc(1 - var(--tw-space-y-reverse)));\nmargin-bottom: calc(0.5rem * var(--tw-space-y-reverse))\n}\n:where([data-timon-in-jobs]) :is(.space-y-4 > :not([hidden]) ~ :not([hidden])), :where([data-timon-in-jobs]):is(.space-y-4 > :not([hidden]) ~ :not([hidden])) {\n--tw-space-y-reverse: 0;\nmargin-top: calc(1rem * calc(1 - var(--tw-space-y-reverse)));\nmargin-bottom: calc(1rem * var(--tw-space-y-reverse))\n}\n:where([data-timon-in-jobs]) .self-start, :where([data-timon-in-jobs]).self-start {\nalign-self: flex-start\n}\n:where([data-timon-in-jobs]) .truncate, :where([data-timon-in-jobs]).truncate {\noverflow: hidden;\ntext-overflow: ellipsis;\nwhite-space: nowrap\n}\n:where([data-timon-in-jobs]) .whitespace-pre-wrap, :where([data-timon-in-jobs]).whitespace-pre-wrap {\nwhite-space: pre-wrap\n}\n:where([data-timon-in-jobs]) .rounded, :where([data-timon-in-jobs]).rounded {\nborder-radius: calc(var(--radius) * 0.4)\n}\n:where([data-timon-in-jobs]) .rounded-full, :where([data-timon-in-jobs]).rounded-full {\nborder-radius: 9999px\n}\n:where([data-timon-in-jobs]) .rounded-lg, :where([data-timon-in-jobs]).rounded-lg {\nborder-radius: var(--radius)\n}\n:where([data-timon-in-jobs]) .rounded-md, :where([data-timon-in-jobs]).rounded-md {\nborder-radius: calc(var(--radius) * 0.8)\n}\n:where([data-timon-in-jobs]) .border-0, :where([data-timon-in-jobs]).border-0 {\nborder-width: 0px\n}\n:where([data-timon-in-jobs]) .bg-foreground\\/\\[0\\.04\\], :where([data-timon-in-jobs]).bg-foreground\\/\\[0\\.04\\] {\nbackground-color: hsl(var(--foreground) / 0.04)\n}\n:where([data-timon-in-jobs]) .bg-muted-foreground\\/50, :where([data-timon-in-jobs]).bg-muted-foreground\\/50 {\nbackground-color: hsl(var(--muted-foreground) / 0.5)\n}\n:where([data-timon-in-jobs]) .bg-primary\\/10, :where([data-timon-in-jobs]).bg-primary\\/10 {\nbackground-color: hsl(var(--primary) / 0.1)\n}\n:where([data-timon-in-jobs]) .bg-primary\\/15, :where([data-timon-in-jobs]).bg-primary\\/15 {\nbackground-color: hsl(var(--primary) / 0.15)\n}\n:where([data-timon-in-jobs]) .bg-success, :where([data-timon-in-jobs]).bg-success {\nbackground-color: hsl(var(--success))\n}\n:where([data-timon-in-jobs]) .fill-success, :where([data-timon-in-jobs]).fill-success {\nfill: hsl(var(--success))\n}\n:where([data-timon-in-jobs]) .stroke-foreground\\/\\[0\\.12\\], :where([data-timon-in-jobs]).stroke-foreground\\/\\[0\\.12\\] {\nstroke: hsl(var(--foreground) / 0.12)\n}\n:where([data-timon-in-jobs]) .stroke-primary, :where([data-timon-in-jobs]).stroke-primary {\nstroke: hsl(var(--primary))\n}\n:where([data-timon-in-jobs]) .p-1\\.5, :where([data-timon-in-jobs]).p-1\\.5 {\npadding: 0.375rem\n}\n:where([data-timon-in-jobs]) .p-3, :where([data-timon-in-jobs]).p-3 {\npadding: 0.75rem\n}\n:where([data-timon-in-jobs]) .px-1, :where([data-timon-in-jobs]).px-1 {\npadding-left: 0.25rem;\npadding-right: 0.25rem\n}\n:where([data-timon-in-jobs]) .px-2, :where([data-timon-in-jobs]).px-2 {\npadding-left: 0.5rem;\npadding-right: 0.5rem\n}\n:where([data-timon-in-jobs]) .px-3, :where([data-timon-in-jobs]).px-3 {\npadding-left: 0.75rem;\npadding-right: 0.75rem\n}\n:where([data-timon-in-jobs]) .py-1, :where([data-timon-in-jobs]).py-1 {\npadding-top: 0.25rem;\npadding-bottom: 0.25rem\n}\n:where([data-timon-in-jobs]) .py-1\\.5, :where([data-timon-in-jobs]).py-1\\.5 {\npadding-top: 0.375rem;\npadding-bottom: 0.375rem\n}\n:where([data-timon-in-jobs]) .py-2, :where([data-timon-in-jobs]).py-2 {\npadding-top: 0.5rem;\npadding-bottom: 0.5rem\n}\n:where([data-timon-in-jobs]) .py-2\\.5, :where([data-timon-in-jobs]).py-2\\.5 {\npadding-top: 0.625rem;\npadding-bottom: 0.625rem\n}\n:where([data-timon-in-jobs]) .pb-2, :where([data-timon-in-jobs]).pb-2 {\npadding-bottom: 0.5rem\n}\n:where([data-timon-in-jobs]) .pb-3, :where([data-timon-in-jobs]).pb-3 {\npadding-bottom: 0.75rem\n}\n:where([data-timon-in-jobs]) .pb-4, :where([data-timon-in-jobs]).pb-4 {\npadding-bottom: 1rem\n}\n:where([data-timon-in-jobs]) .pt-1, :where([data-timon-in-jobs]).pt-1 {\npadding-top: 0.25rem\n}\n:where([data-timon-in-jobs]) .pt-2, :where([data-timon-in-jobs]).pt-2 {\npadding-top: 0.5rem\n}\n:where([data-timon-in-jobs]) .text-left, :where([data-timon-in-jobs]).text-left {\ntext-align: left\n}\n:where([data-timon-in-jobs]) .text-\\[11px\\], :where([data-timon-in-jobs]).text-\\[11px\\] {\nfont-size: 11px\n}\n:where([data-timon-in-jobs]) .text-\\[13px\\], :where([data-timon-in-jobs]).text-\\[13px\\] {\nfont-size: 13px\n}\n:where([data-timon-in-jobs]) .text-\\[15px\\], :where([data-timon-in-jobs]).text-\\[15px\\] {\nfont-size: 15px\n}\n:where([data-timon-in-jobs]) .text-sm, :where([data-timon-in-jobs]).text-sm {\nfont-size: 0.875rem;\nline-height: 1.25rem\n}\n:where([data-timon-in-jobs]) .text-xs, :where([data-timon-in-jobs]).text-xs {\nfont-size: 0.75rem;\nline-height: 1rem\n}\n:where([data-timon-in-jobs]) .font-medium, :where([data-timon-in-jobs]).font-medium {\nfont-weight: 500\n}\n:where([data-timon-in-jobs]) .font-normal, :where([data-timon-in-jobs]).font-normal {\nfont-weight: 400\n}\n:where([data-timon-in-jobs]) .font-semibold, :where([data-timon-in-jobs]).font-semibold {\nfont-weight: 600\n}\n:where([data-timon-in-jobs]) .tabular-nums, :where([data-timon-in-jobs]).tabular-nums {\n--tw-numeric-spacing: tabular-nums;\nfont-variant-numeric: var(--tw-ordinal) var(--tw-slashed-zero) var(--tw-numeric-figure) var(--tw-numeric-spacing) var(--tw-numeric-fraction)\n}\n:where([data-timon-in-jobs]) .leading-5, :where([data-timon-in-jobs]).leading-5 {\nline-height: 1.25rem\n}\n:where([data-timon-in-jobs]) .leading-\\[1\\.125rem\\], :where([data-timon-in-jobs]).leading-\\[1\\.125rem\\] {\nline-height: 1.125rem\n}\n:where([data-timon-in-jobs]) .tracking-\\[-0\\.01em\\], :where([data-timon-in-jobs]).tracking-\\[-0\\.01em\\] {\nletter-spacing: -0.01em\n}\n:where([data-timon-in-jobs]) .tracking-\\[-0\\.02em\\], :where([data-timon-in-jobs]).tracking-\\[-0\\.02em\\] {\nletter-spacing: -0.02em\n}\n:where([data-timon-in-jobs]) .tracking-normal, :where([data-timon-in-jobs]).tracking-normal {\nletter-spacing: 0em\n}\n:where([data-timon-in-jobs]) .text-card, :where([data-timon-in-jobs]).text-card {\ncolor: hsl(var(--card))\n}\n:where([data-timon-in-jobs]) .text-destructive, :where([data-timon-in-jobs]).text-destructive {\ncolor: hsl(var(--destructive))\n}\n:where([data-timon-in-jobs]) .text-foreground, :where([data-timon-in-jobs]).text-foreground {\ncolor: hsl(var(--foreground))\n}\n:where([data-timon-in-jobs]) .text-foreground\\/90, :where([data-timon-in-jobs]).text-foreground\\/90 {\ncolor: hsl(var(--foreground) / 0.9)\n}\n:where([data-timon-in-jobs]) .text-muted-foreground, :where([data-timon-in-jobs]).text-muted-foreground {\ncolor: hsl(var(--muted-foreground))\n}\n:where([data-timon-in-jobs]) .text-primary, :where([data-timon-in-jobs]).text-primary {\ncolor: hsl(var(--primary))\n}\n:where([data-timon-in-jobs]) .opacity-60, :where([data-timon-in-jobs]).opacity-60 {\nopacity: 0.6\n}\n:where([data-timon-in-jobs]) .outline-none, :where([data-timon-in-jobs]).outline-none {\noutline: 2px solid transparent;\noutline-offset: 2px\n}\n:where([data-timon-in-jobs]) .ring, :where([data-timon-in-jobs]).ring {\n--tw-ring-offset-shadow: var(--tw-ring-inset) 0 0 0 var(--tw-ring-offset-width) var(--tw-ring-offset-color);\n--tw-ring-shadow: var(--tw-ring-inset) 0 0 0 calc(3px + var(--tw-ring-offset-width)) var(--tw-ring-color);\nbox-shadow: var(--tw-ring-offset-shadow), var(--tw-ring-shadow), var(--tw-shadow, 0 0 #0000)\n}\n:where([data-timon-in-jobs]) .filter, :where([data-timon-in-jobs]).filter {\nfilter: var(--tw-blur) var(--tw-brightness) var(--tw-contrast) var(--tw-grayscale) var(--tw-hue-rotate) var(--tw-invert) var(--tw-saturate) var(--tw-sepia) var(--tw-drop-shadow)\n}\n:where([data-timon-in-jobs]) .transition-colors, :where([data-timon-in-jobs]).transition-colors {\ntransition-property: color, background-color, border-color, text-decoration-color, fill, stroke;\ntransition-timing-function: cubic-bezier(0.4, 0, 0.2, 1);\ntransition-duration: 150ms\n}\n@keyframes enter {\nfrom {\nopacity: var(--tw-enter-opacity, 1);\ntransform: translate3d(var(--tw-enter-translate-x, 0), var(--tw-enter-translate-y, 0), 0) scale3d(var(--tw-enter-scale, 1), var(--tw-enter-scale, 1), var(--tw-enter-scale, 1)) rotate(var(--tw-enter-rotate, 0))\n}\n}\n@keyframes exit {\nto {\nopacity: var(--tw-exit-opacity, 1);\ntransform: translate3d(var(--tw-exit-translate-x, 0), var(--tw-exit-translate-y, 0), 0) scale3d(var(--tw-exit-scale, 1), var(--tw-exit-scale, 1), var(--tw-exit-scale, 1)) rotate(var(--tw-exit-rotate, 0))\n}\n}\n:where([data-timon-in-jobs]) .running, :where([data-timon-in-jobs]).running {\nanimation-play-state: running\n}\n:where([data-timon-in-jobs]) .\\[--kit-fill\\:hsl\\(var\\(--foreground\\)\\/0\\.08\\)\\], :where([data-timon-in-jobs]).\\[--kit-fill\\:hsl\\(var\\(--foreground\\)\\/0\\.08\\)\\] {\n--kit-fill: hsl(var(--foreground)/0.08)\n}\n:where([data-timon-in-jobs]) .\\[--ring\\:3\\.25rem\\], :where([data-timon-in-jobs]).\\[--ring\\:3\\.25rem\\] {\n--ring: 3.25rem\n}\n:where([data-timon-in-jobs]) .\\[container-type\\:inline-size\\], :where([data-timon-in-jobs]).\\[container-type\\:inline-size\\] {\ncontainer-type: inline-size\n}\n:where([data-timon-in-jobs]) .\\[grid-template-columns\\:repeat\\(auto-fit\\2c minmax\\(min\\(100\\%\\2c 16rem\\)\\2c 1fr\\)\\)\\], :where([data-timon-in-jobs]).\\[grid-template-columns\\:repeat\\(auto-fit\\2c minmax\\(min\\(100\\%\\2c 16rem\\)\\2c 1fr\\)\\)\\] {\ngrid-template-columns: repeat(auto-fit,minmax(min(100%, 16rem),1fr))\n}\n:where([data-timon-in-jobs]) .\\[overflow-wrap\\:anywhere\\], :where([data-timon-in-jobs]).\\[overflow-wrap\\:anywhere\\] {\noverflow-wrap: anywhere\n}\n:where([data-timon-in-jobs]) .empty\\:hidden:empty, :where([data-timon-in-jobs]).empty\\:hidden:empty {\ndisplay: none\n}\n:where([data-timon-in-jobs]) .hover\\:bg-foreground\\/\\[0\\.06\\]:hover, :where([data-timon-in-jobs]).hover\\:bg-foreground\\/\\[0\\.06\\]:hover {\nbackground-color: hsl(var(--foreground) / 0.06)\n}\n:where([data-timon-in-jobs]) .hover\\:bg-primary\\/15:hover, :where([data-timon-in-jobs]).hover\\:bg-primary\\/15:hover {\nbackground-color: hsl(var(--primary) / 0.15)\n}\n:where([data-timon-in-jobs]) .hover\\:text-foreground:hover, :where([data-timon-in-jobs]).hover\\:text-foreground:hover {\ncolor: hsl(var(--foreground))\n}\n:where([data-timon-in-jobs]) .focus-visible\\:ring-2:focus-visible, :where([data-timon-in-jobs]).focus-visible\\:ring-2:focus-visible {\n--tw-ring-offset-shadow: var(--tw-ring-inset) 0 0 0 var(--tw-ring-offset-width) var(--tw-ring-offset-color);\n--tw-ring-shadow: var(--tw-ring-inset) 0 0 0 calc(2px + var(--tw-ring-offset-width)) var(--tw-ring-color);\nbox-shadow: var(--tw-ring-offset-shadow), var(--tw-ring-shadow), var(--tw-shadow, 0 0 #0000)\n}\n:where([data-timon-in-jobs]) .focus-visible\\:ring-ring:focus-visible, :where([data-timon-in-jobs]).focus-visible\\:ring-ring:focus-visible {\n--tw-ring-color: hsl(var(--ring))\n}\n@media (prefers-reduced-motion: no-preference) {\n@keyframes ping {\n75%, 100% {\ntransform: scale(2);\nopacity: 0\n}\n}\n:is([data-timon-in-jobs]) .motion-safe\\:animate-\\[ping_1\\.8s_ease-out_infinite\\], :is([data-timon-in-jobs]).motion-safe\\:animate-\\[ping_1\\.8s_ease-out_infinite\\] {\nanimation: ping 1.8s ease-out infinite\n}\n@keyframes pulse {\n50% {\nopacity: .5\n}\n}\n:is([data-timon-in-jobs]) .motion-safe\\:animate-pulse, :is([data-timon-in-jobs]).motion-safe\\:animate-pulse {\nanimation: pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite\n}\n:is([data-timon-in-jobs]) .motion-safe\\:transition-transform, :is([data-timon-in-jobs]).motion-safe\\:transition-transform {\ntransition-property: transform;\ntransition-timing-function: cubic-bezier(0.4, 0, 0.2, 1);\ntransition-duration: 150ms\n}\n}\n@media (prefers-reduced-motion: reduce) {\n:is([data-timon-in-jobs]) .motion-reduce\\:hidden, :is([data-timon-in-jobs]).motion-reduce\\:hidden {\ndisplay: none\n}\n}\n@container (min-width:420px) {\n:where([data-timon-in-jobs]) .\\[\\@container_\\(min-width\\:420px\\)\\]\\:\\!pl-\\[calc\\(var\\(--ring\\)\\+1\\.75rem\\)\\], :where([data-timon-in-jobs]).\\[\\@container_\\(min-width\\:420px\\)\\]\\:\\!pl-\\[calc\\(var\\(--ring\\)\\+1\\.75rem\\)\\] {\npadding-left: calc(var(--ring) + 1.75rem) !important\n}\n}\n@container (min-width:500px) {\n:where([data-timon-in-jobs]) .\\[\\@container_\\(min-width\\:500px\\)\\]\\:\\!text-\\[15px\\], :where([data-timon-in-jobs]).\\[\\@container_\\(min-width\\:500px\\)\\]\\:\\!text-\\[15px\\] {\nfont-size: 15px !important\n}\n:where([data-timon-in-jobs]) .\\[\\@container_\\(min-width\\:500px\\)\\]\\:\\[--ring\\:4\\.5rem\\], :where([data-timon-in-jobs]).\\[\\@container_\\(min-width\\:500px\\)\\]\\:\\[--ring\\:4\\.5rem\\] {\n--ring: 4.5rem\n}\n}\n@container (min-width:640px) {\n:where([data-timon-in-jobs]) .\\[\\@container_\\(min-width\\:640px\\)\\]\\:\\!col-start-3, :where([data-timon-in-jobs]).\\[\\@container_\\(min-width\\:640px\\)\\]\\:\\!col-start-3 {\ngrid-column-start: 3 !important\n}\n:where([data-timon-in-jobs]) .\\[\\@container_\\(min-width\\:640px\\)\\]\\:\\!row-span-1, :where([data-timon-in-jobs]).\\[\\@container_\\(min-width\\:640px\\)\\]\\:\\!row-span-1 {\ngrid-row: span 1 / span 1 !important\n}\n:where([data-timon-in-jobs]) .\\[\\@container_\\(min-width\\:640px\\)\\]\\:\\!grid-cols-\\[var\\(--ring\\)_minmax\\(0\\2c 1fr\\)_auto\\], :where([data-timon-in-jobs]).\\[\\@container_\\(min-width\\:640px\\)\\]\\:\\!grid-cols-\\[var\\(--ring\\)_minmax\\(0\\2c 1fr\\)_auto\\] {\ngrid-template-columns: var(--ring) minmax(0,1fr) auto !important\n}\n:where([data-timon-in-jobs]) .\\[\\@container_\\(min-width\\:640px\\)\\]\\:grid-cols-2, :where([data-timon-in-jobs]).\\[\\@container_\\(min-width\\:640px\\)\\]\\:grid-cols-2 {\ngrid-template-columns: repeat(2, minmax(0, 1fr))\n}\n:where([data-timon-in-jobs]) .\\[\\@container_\\(min-width\\:640px\\)\\]\\:\\!gap-x-5, :where([data-timon-in-jobs]).\\[\\@container_\\(min-width\\:640px\\)\\]\\:\\!gap-x-5 {\ncolumn-gap: 1.25rem !important\n}\n:where([data-timon-in-jobs]) .\\[\\@container_\\(min-width\\:640px\\)\\]\\:\\!self-center, :where([data-timon-in-jobs]).\\[\\@container_\\(min-width\\:640px\\)\\]\\:\\!self-center {\nalign-self: center !important\n}\n:where([data-timon-in-jobs]) .\\[\\@container_\\(min-width\\:640px\\)\\]\\:\\!pl-\\[calc\\(var\\(--ring\\)\\+2rem\\)\\], :where([data-timon-in-jobs]).\\[\\@container_\\(min-width\\:640px\\)\\]\\:\\!pl-\\[calc\\(var\\(--ring\\)\\+2rem\\)\\] {\npadding-left: calc(var(--ring) + 2rem) !important\n}\n:where([data-timon-in-jobs]) :is(.\\[\\@container_\\(min-width\\:640px\\)\\]\\:\\[\\&\\>\\:last-child\\:nth-child\\(odd\\)\\]\\:col-span-2>:last-child:nth-child(odd)), :where([data-timon-in-jobs]):is(.\\[\\@container_\\(min-width\\:640px\\)\\]\\:\\[\\&\\>\\:last-child\\:nth-child\\(odd\\)\\]\\:col-span-2>:last-child:nth-child(odd)) {\ngrid-column: span 2 / span 2\n}\n}\n@media (pointer:coarse) {\n:is([data-timon-in-jobs]) .\\[\\@media_\\(pointer\\:coarse\\)\\]\\:min-h-11, :is([data-timon-in-jobs]).\\[\\@media_\\(pointer\\:coarse\\)\\]\\:min-h-11 {\nmin-height: 2.75rem\n}\n:is([data-timon-in-jobs]) .\\[\\@media_\\(pointer\\:coarse\\)\\]\\:py-2\\.5, :is([data-timon-in-jobs]).\\[\\@media_\\(pointer\\:coarse\\)\\]\\:py-2\\.5 {\npadding-top: 0.625rem;\npadding-bottom: 0.625rem\n}\n}";

// src/strings.ts
import { createTranslator } from "@timon/ui";

// locales/de.json
var de_default = {
  widget: {
    title: "Vorhaben",
    description: "Ihre laufenden Ziele in allen Projekten: Fortschritt, nächster Schritt und was auf Sie wartet."
  },
  section: {
    turn: "Sie sind dran",
    active: "In Arbeit",
    queued: "Als Nächstes",
    blocked: "Blockiert außerhalb der Vorhaben",
    working: "In Arbeit außerhalb der Vorhaben",
    finished: "Diese Woche abgeschlossen"
  },
  empty: {
    turn: "Keine Entscheidung zu treffen",
    active: "Kein aktives Vorhaben. Ein Agent kann auf Anfrage eines eröffnen."
  },
  filter: {
    label: "Nach Projekt filtern",
    all: "Alle Projekte"
  },
  turn: {
    delivery: "Lieferung zu bestätigen",
    decision: "Entscheidung",
    person: "Ihre Aktion",
    step: "Schritt zu genehmigen",
    publish: "Veröffentlichung zu genehmigen",
    question: "Frage",
    series_plan: "Plan zu genehmigen"
  },
  next: {
    blocked: "Blockiert: {reason}",
    waitingOn: "Wartet auf: {what}"
  },
  progress: {
    milestones: "{validated}/{total, plural, one {# Meilenstein} other {# Meilensteine}}",
    none: "Keine Meilensteine"
  },
  missions: {
    active: "{count, plural, one {# aktive Mission} other {# aktive Missionen}}",
    waiting: "Wartet"
  },
  milestone: {
    validated: "bestätigt",
    ready: "Arbeit erledigt, zu bestätigen"
  },
  state: {
    waiting: "Sie sind dran",
    blocked: "Blockiert",
    working: "In Arbeit",
    done: "Erledigt"
  },
  link: {
    task: "Aufgabe",
    mission: "Mission",
    series: "Serie",
    todo: "TO DO",
    pull_request: "Pull Request"
  },
  delivery: {
    question: "Ist dieses Vorhaben geliefert?",
    confirm: "Lieferung bestätigen",
    decline: "Noch nicht"
  },
  detail: {
    doneWhen: "Abgeschlossen, wenn",
    milestones: "Meilensteine",
    work: "Verknüpfte Arbeit",
    conversation: "Unterhaltung öffnen"
  },
  finished: {
    more: "{count} weitere anzeigen",
    less: "Weniger anzeigen"
  },
  loading: "Wird geladen…",
  retry: "Erneut versuchen",
  unreachable: "Timon antwortet nicht."
};

// locales/en.json
var en_default = {
  widget: {
    title: "Workstreams",
    description: "Your ongoing goals across projects: progress, next step and what waits for you."
  },
  section: {
    turn: "Your turn",
    active: "In progress",
    queued: "Up next",
    blocked: "Blocked outside workstreams",
    working: "In progress outside workstreams",
    finished: "Finished this week"
  },
  empty: {
    turn: "No decision to make",
    active: "No active workstream. An agent can open one when asked."
  },
  filter: {
    label: "Filter by project",
    all: "All projects"
  },
  turn: {
    delivery: "Delivery to confirm",
    decision: "Decision",
    person: "Your action",
    step: "Step to approve",
    publish: "Publication to approve",
    question: "Question",
    series_plan: "Plan to approve"
  },
  next: {
    blocked: "Blocked: {reason}",
    waitingOn: "Waiting for: {what}"
  },
  progress: {
    milestones: "{validated}/{total, plural, one {# milestone} other {# milestones}}",
    none: "No milestones"
  },
  missions: {
    active: "{count, plural, one {# active mission} other {# active missions}}",
    waiting: "Waiting"
  },
  milestone: {
    validated: "validated",
    ready: "work done, to validate"
  },
  state: {
    waiting: "Your turn",
    blocked: "Blocked",
    working: "In progress",
    done: "Done"
  },
  link: {
    task: "Task",
    mission: "Mission",
    series: "Series",
    todo: "TO DO",
    pull_request: "Pull request"
  },
  delivery: {
    question: "Is this workstream delivered?",
    confirm: "Confirm the delivery",
    decline: "Not yet"
  },
  detail: {
    doneWhen: "Finished when",
    milestones: "Milestones",
    work: "Linked work",
    conversation: "Open the conversation"
  },
  finished: {
    more: "Show {count} more",
    less: "Show less"
  },
  loading: "Loading…",
  retry: "Try again",
  unreachable: "Timon does not answer."
};

// locales/es.json
var es_default = {
  widget: {
    title: "Líneas de trabajo",
    description: "Tus objetivos en curso en todos los proyectos: progreso, próximo paso y lo que te espera."
  },
  section: {
    turn: "Te toca",
    active: "En curso",
    queued: "A continuación",
    blocked: "Bloqueados fuera de las líneas de trabajo",
    working: "En curso fuera de las líneas de trabajo",
    finished: "Terminados esta semana"
  },
  empty: {
    turn: "Ninguna decisión que tomar",
    active: "Ninguna línea de trabajo activa. Un agente puede abrir una si se lo pides."
  },
  filter: {
    label: "Filtrar por proyecto",
    all: "Todos los proyectos"
  },
  turn: {
    delivery: "Entrega por confirmar",
    decision: "Decisión",
    person: "Tu acción",
    step: "Paso por aprobar",
    publish: "Publicación por aprobar",
    question: "Pregunta",
    series_plan: "Plan por aprobar"
  },
  next: {
    blocked: "Bloqueado: {reason}",
    waitingOn: "Esperando: {what}"
  },
  progress: {
    milestones: "{validated}/{total, plural, one {# hito} other {# hitos}}",
    none: "Sin hitos"
  },
  missions: {
    active: "{count, plural, one {# misión activa} other {# misiones activas}}",
    waiting: "En espera"
  },
  milestone: {
    validated: "validado",
    ready: "trabajo hecho, por validar"
  },
  state: {
    waiting: "Te toca",
    blocked: "Bloqueado",
    working: "En curso",
    done: "Terminado"
  },
  link: {
    task: "Tarea",
    mission: "Misión",
    series: "Serie",
    todo: "TO DO",
    pull_request: "Solicitud de cambios"
  },
  delivery: {
    question: "¿Está entregada esta línea de trabajo?",
    confirm: "Confirmar la entrega",
    decline: "Todavía no"
  },
  detail: {
    doneWhen: "Terminada cuando",
    milestones: "Hitos",
    work: "Trabajo vinculado",
    conversation: "Abrir la conversación"
  },
  finished: {
    more: "Mostrar {count} más",
    less: "Mostrar menos"
  },
  loading: "Cargando…",
  retry: "Reintentar",
  unreachable: "Timon no responde."
};

// locales/fr.json
var fr_default = {
  widget: {
    title: "Suivi des chantiers",
    description: "Vos objectifs en cours sur tous les projets : avancement, prochaine étape et ce qui vous attend."
  },
  section: {
    turn: "À toi",
    active: "En cours",
    queued: "À suivre",
    blocked: "Bloqués hors chantier",
    working: "En cours hors chantier",
    finished: "Terminés cette semaine"
  },
  empty: {
    turn: "Aucune décision à prendre",
    active: "Aucun chantier actif. Un agent peut en ouvrir un sur demande."
  },
  filter: {
    label: "Filtrer par projet",
    all: "Tous les projets"
  },
  turn: {
    delivery: "Livraison à confirmer",
    decision: "Décision",
    person: "Action à faire",
    step: "Étape à approuver",
    publish: "Publication à approuver",
    question: "Question",
    series_plan: "Plan à valider"
  },
  next: {
    blocked: "Bloqué : {reason}",
    waitingOn: "En attente : {what}"
  },
  progress: {
    milestones: "{validated}/{total, plural, one {# jalon} other {# jalons}}",
    none: "Aucun jalon"
  },
  missions: {
    active: "{count, plural, one {# mission active} other {# missions actives}}",
    waiting: "En attente"
  },
  milestone: {
    validated: "validé",
    ready: "travail fini, à valider"
  },
  state: {
    waiting: "À toi",
    blocked: "Bloqué",
    working: "En cours",
    done: "Fini"
  },
  link: {
    task: "Tâche",
    mission: "Mission",
    series: "Série",
    todo: "TO DO",
    pull_request: "Pull request"
  },
  delivery: {
    question: "Ce chantier est-il livré ?",
    confirm: "Confirmer la livraison",
    decline: "Pas encore"
  },
  detail: {
    doneWhen: "Fini quand",
    milestones: "Jalons",
    work: "Travaux liés",
    conversation: "Ouvrir la conversation"
  },
  finished: {
    more: "{count, plural, one {Afficher # autre} other {Afficher les # autres}}",
    less: "Réduire la liste"
  },
  loading: "Chargement…",
  retry: "Réessayer",
  unreachable: "Timon ne répond pas."
};

// locales/it.json
var it_default = {
  widget: {
    title: "Filoni di lavoro",
    description: "I tuoi obiettivi in corso in tutti i progetti: avanzamento, prossimo passo e ciò che ti attende."
  },
  section: {
    turn: "Tocca a te",
    active: "In corso",
    queued: "Prossimi",
    blocked: "Bloccati fuori dai filoni di lavoro",
    working: "In corso fuori dai filoni di lavoro",
    finished: "Conclusi questa settimana"
  },
  empty: {
    turn: "Nessuna decisione da prendere",
    active: "Nessun filone di lavoro attivo. Un agente può aprirne uno se glielo chiedi."
  },
  filter: {
    label: "Filtra per progetto",
    all: "Tutti i progetti"
  },
  turn: {
    delivery: "Consegna da confermare",
    decision: "Decisione",
    person: "Azione tua",
    step: "Passo da approvare",
    publish: "Pubblicazione da approvare",
    question: "Domanda",
    series_plan: "Piano da approvare"
  },
  next: {
    blocked: "Bloccato: {reason}",
    waitingOn: "In attesa di: {what}"
  },
  progress: {
    milestones: "{validated}/{total, plural, one {# traguardo} other {# traguardi}}",
    none: "Nessun traguardo"
  },
  missions: {
    active: "{count, plural, one {# missione attiva} other {# missioni attive}}",
    waiting: "In attesa"
  },
  milestone: {
    validated: "convalidato",
    ready: "lavoro fatto, da convalidare"
  },
  state: {
    waiting: "Tocca a te",
    blocked: "Bloccato",
    working: "In corso",
    done: "Fatto"
  },
  link: {
    task: "Attività",
    mission: "Missione",
    series: "Serie",
    todo: "TO DO",
    pull_request: "Richiesta di modifica"
  },
  delivery: {
    question: "Questo filone di lavoro è consegnato?",
    confirm: "Conferma la consegna",
    decline: "Non ancora"
  },
  detail: {
    doneWhen: "Concluso quando",
    milestones: "Traguardi",
    work: "Lavoro collegato",
    conversation: "Apri la conversazione"
  },
  finished: {
    more: "{count, plural, one {Mostra un altro} other {Mostra altri #}}",
    less: "Mostra meno"
  },
  loading: "Caricamento…",
  retry: "Riprova",
  unreachable: "Timon non risponde."
};

// locales/ja.json
var ja_default = {
  widget: {
    title: "ワークストリーム",
    description: "全プロジェクトで進行中の目標：進捗、次のステップ、あなたの対応待ちの項目。"
  },
  section: {
    turn: "あなたの番",
    active: "進行中",
    queued: "次に",
    blocked: "ワークストリーム外でブロック中",
    working: "ワークストリーム外で進行中",
    finished: "今週完了"
  },
  empty: {
    turn: "決めることはありません",
    active: "進行中のワークストリームはありません。頼めばエージェントが開きます。"
  },
  filter: {
    label: "プロジェクトで絞り込む",
    all: "すべてのプロジェクト"
  },
  turn: {
    delivery: "確認待ちの納品",
    decision: "決定",
    person: "あなたの操作",
    step: "承認待ちのステップ",
    publish: "承認待ちの公開",
    question: "質問",
    series_plan: "承認待ちの計画"
  },
  next: {
    blocked: "ブロック中: {reason}",
    waitingOn: "待機中: {what}"
  },
  progress: {
    milestones: "{validated}/{total, plural, other {# 件のマイルストーン}}",
    none: "マイルストーンなし"
  },
  missions: {
    active: "{count, plural, other {進行中のミッション # 件}}",
    waiting: "待機中"
  },
  milestone: {
    validated: "承認済み",
    ready: "作業完了、承認待ち"
  },
  state: {
    waiting: "あなたの番",
    blocked: "ブロック中",
    working: "進行中",
    done: "完了"
  },
  link: {
    task: "タスク",
    mission: "ミッション",
    series: "シリーズ",
    todo: "TO DO",
    pull_request: "プルリクエスト"
  },
  delivery: {
    question: "このワークストリームは納品されましたか？",
    confirm: "納品を確認",
    decline: "まだ"
  },
  detail: {
    doneWhen: "完了の条件",
    milestones: "マイルストーン",
    work: "関連する作業",
    conversation: "会話を開く"
  },
  finished: {
    more: "他 {count} 件を表示",
    less: "折りたたむ"
  },
  loading: "読み込み中…",
  retry: "再試行",
  unreachable: "Timon が応答しません。"
};

// locales/ko.json
var ko_default = {
  widget: {
    title: "워크스트림",
    description: "모든 프로젝트의 진행 중인 목표: 진행률, 다음 단계, 내 처리를 기다리는 항목."
  },
  section: {
    turn: "내 차례",
    active: "진행 중",
    queued: "다음",
    blocked: "워크스트림 밖에서 차단됨",
    working: "워크스트림 밖에서 진행 중",
    finished: "이번 주 완료"
  },
  empty: {
    turn: "내릴 결정이 없습니다",
    active: "진행 중인 워크스트림이 없습니다. 요청하면 에이전트가 하나를 엽니다."
  },
  filter: {
    label: "프로젝트로 필터",
    all: "모든 프로젝트"
  },
  turn: {
    delivery: "확인할 납품",
    decision: "결정",
    person: "내 작업",
    step: "승인할 단계",
    publish: "승인할 게시",
    question: "질문",
    series_plan: "승인할 계획"
  },
  next: {
    blocked: "차단됨: {reason}",
    waitingOn: "대기 중: {what}"
  },
  progress: {
    milestones: "{validated}/{total, plural, other {마일스톤 #개}}",
    none: "마일스톤 없음"
  },
  missions: {
    active: "{count, plural, other {진행 중인 미션 #개}}",
    waiting: "대기 중"
  },
  milestone: {
    validated: "승인됨",
    ready: "작업 완료, 승인 필요"
  },
  state: {
    waiting: "내 차례",
    blocked: "차단됨",
    working: "진행 중",
    done: "완료"
  },
  link: {
    task: "작업",
    mission: "미션",
    series: "시리즈",
    todo: "TO DO",
    pull_request: "풀 리퀘스트"
  },
  delivery: {
    question: "이 워크스트림이 납품되었나요?",
    confirm: "납품 확인",
    decline: "아직 아님"
  },
  detail: {
    doneWhen: "완료 조건",
    milestones: "마일스톤",
    work: "연결된 작업",
    conversation: "대화 열기"
  },
  finished: {
    more: "{count}개 더 보기",
    less: "접기"
  },
  loading: "불러오는 중…",
  retry: "다시 시도",
  unreachable: "Timon이 응답하지 않습니다."
};

// locales/nl.json
var nl_default = {
  widget: {
    title: "Werkstromen",
    description: "Je lopende doelen in alle projecten: voortgang, volgende stap en wat op jou wacht."
  },
  section: {
    turn: "Jouw beurt",
    active: "Bezig",
    queued: "Hierna",
    blocked: "Geblokkeerd buiten de werkstromen",
    working: "Bezig buiten de werkstromen",
    finished: "Deze week afgerond"
  },
  empty: {
    turn: "Geen beslissing te nemen",
    active: "Geen actieve werkstroom. Een agent kan er een openen als je het vraagt."
  },
  filter: {
    label: "Filteren op project",
    all: "Alle projecten"
  },
  turn: {
    delivery: "Oplevering te bevestigen",
    decision: "Beslissing",
    person: "Jouw actie",
    step: "Stap goed te keuren",
    publish: "Publicatie goed te keuren",
    question: "Vraag",
    series_plan: "Plan goed te keuren"
  },
  next: {
    blocked: "Geblokkeerd: {reason}",
    waitingOn: "Wacht op: {what}"
  },
  progress: {
    milestones: "{validated}/{total, plural, one {# mijlpaal} other {# mijlpalen}}",
    none: "Geen mijlpalen"
  },
  missions: {
    active: "{count, plural, one {# actieve missie} other {# actieve missies}}",
    waiting: "Wacht"
  },
  milestone: {
    validated: "bevestigd",
    ready: "werk gedaan, te bevestigen"
  },
  state: {
    waiting: "Jouw beurt",
    blocked: "Geblokkeerd",
    working: "Bezig",
    done: "Klaar"
  },
  link: {
    task: "Taak",
    mission: "Missie",
    series: "Reeks",
    todo: "TO DO",
    pull_request: "Pull-request"
  },
  delivery: {
    question: "Is deze werkstroom opgeleverd?",
    confirm: "Oplevering bevestigen",
    decline: "Nog niet"
  },
  detail: {
    doneWhen: "Klaar wanneer",
    milestones: "Mijlpalen",
    work: "Gekoppeld werk",
    conversation: "Gesprek openen"
  },
  finished: {
    more: "Nog {count} tonen",
    less: "Minder tonen"
  },
  loading: "Laden…",
  retry: "Opnieuw proberen",
  unreachable: "Timon antwoordt niet."
};

// locales/pl.json
var pl_default = {
  widget: {
    title: "Strumienie pracy",
    description: "Twoje bieżące cele we wszystkich projektach: postęp, następny krok i to, co czeka na Ciebie."
  },
  section: {
    turn: "Twoja kolej",
    active: "W toku",
    queued: "Następne",
    blocked: "Zablokowane poza strumieniami pracy",
    working: "W toku poza strumieniami pracy",
    finished: "Zakończone w tym tygodniu"
  },
  empty: {
    turn: "Brak decyzji do podjęcia",
    active: "Brak aktywnego strumienia pracy. Agent może go otworzyć na prośbę."
  },
  filter: {
    label: "Filtruj według projektu",
    all: "Wszystkie projekty"
  },
  turn: {
    delivery: "Dostawa do potwierdzenia",
    decision: "Decyzja",
    person: "Twoje działanie",
    step: "Krok do zatwierdzenia",
    publish: "Publikacja do zatwierdzenia",
    question: "Pytanie",
    series_plan: "Plan do zatwierdzenia"
  },
  next: {
    blocked: "Zablokowane: {reason}",
    waitingOn: "Czeka na: {what}"
  },
  progress: {
    milestones: "{validated}/{total, plural, one {# kamień milowy} few {# kamienie milowe} many {# kamieni milowych} other {# kamienia milowego}}",
    none: "Brak kamieni milowych"
  },
  missions: {
    active: "{count, plural, one {# aktywna misja} few {# aktywne misje} many {# aktywnych misji} other {# aktywnej misji}}",
    waiting: "Oczekuje"
  },
  milestone: {
    validated: "zatwierdzony",
    ready: "praca wykonana, do zatwierdzenia"
  },
  state: {
    waiting: "Twoja kolej",
    blocked: "Zablokowane",
    working: "W toku",
    done: "Gotowe"
  },
  link: {
    task: "Zadanie",
    mission: "Misja",
    series: "Seria",
    todo: "TO DO",
    pull_request: "Prośba o scalenie"
  },
  delivery: {
    question: "Czy ten strumień pracy został dostarczony?",
    confirm: "Potwierdź dostawę",
    decline: "Jeszcze nie"
  },
  detail: {
    doneWhen: "Zakończone, gdy",
    milestones: "Kamienie milowe",
    work: "Powiązana praca",
    conversation: "Otwórz rozmowę"
  },
  finished: {
    more: "Pokaż jeszcze {count}",
    less: "Pokaż mniej"
  },
  loading: "Wczytywanie…",
  retry: "Spróbuj ponownie",
  unreachable: "Timon nie odpowiada."
};

// locales/pt-BR.json
var pt_BR_default = {
  widget: {
    title: "Frentes de trabalho",
    description: "Seus objetivos em andamento em todos os projetos: progresso, próximo passo e o que espera por você."
  },
  section: {
    turn: "Sua vez",
    active: "Em andamento",
    queued: "A seguir",
    blocked: "Bloqueados fora das frentes de trabalho",
    working: "Em andamento fora das frentes de trabalho",
    finished: "Concluídos nesta semana"
  },
  empty: {
    turn: "Nenhuma decisão a tomar",
    active: "Nenhuma frente de trabalho ativa. Um agente pode abrir uma quando você pedir."
  },
  filter: {
    label: "Filtrar por projeto",
    all: "Todos os projetos"
  },
  turn: {
    delivery: "Entrega a confirmar",
    decision: "Decisão",
    person: "Sua ação",
    step: "Etapa a aprovar",
    publish: "Publicação a aprovar",
    question: "Pergunta",
    series_plan: "Plano a aprovar"
  },
  next: {
    blocked: "Bloqueado: {reason}",
    waitingOn: "Aguardando: {what}"
  },
  progress: {
    milestones: "{validated}/{total, plural, one {# marco} other {# marcos}}",
    none: "Nenhum marco"
  },
  missions: {
    active: "{count, plural, one {# missão ativa} other {# missões ativas}}",
    waiting: "Em espera"
  },
  milestone: {
    validated: "validado",
    ready: "trabalho feito, a validar"
  },
  state: {
    waiting: "Sua vez",
    blocked: "Bloqueado",
    working: "Em andamento",
    done: "Concluído"
  },
  link: {
    task: "Tarefa",
    mission: "Missão",
    series: "Série",
    todo: "TO DO",
    pull_request: "Solicitação de alteração"
  },
  delivery: {
    question: "Esta frente de trabalho foi entregue?",
    confirm: "Confirmar a entrega",
    decline: "Ainda não"
  },
  detail: {
    doneWhen: "Concluída quando",
    milestones: "Marcos",
    work: "Trabalho vinculado",
    conversation: "Abrir a conversa"
  },
  finished: {
    more: "Mostrar mais {count}",
    less: "Mostrar menos"
  },
  loading: "Carregando…",
  retry: "Tentar de novo",
  unreachable: "O Timon não responde."
};

// locales/zh-CN.json
var zh_CN_default = {
  widget: {
    title: "工作流线",
    description: "所有项目中正在推进的目标：进度、下一步以及等待你处理的事项。"
  },
  section: {
    turn: "轮到你了",
    active: "进行中",
    queued: "接下来",
    blocked: "工作流线之外受阻",
    working: "工作流线之外进行中",
    finished: "本周完成"
  },
  empty: {
    turn: "没有需要做的决定",
    active: "没有进行中的工作流线。需要时可让智能体新建一个。"
  },
  filter: {
    label: "按项目筛选",
    all: "所有项目"
  },
  turn: {
    delivery: "待确认的交付",
    decision: "决定",
    person: "你的操作",
    step: "待批准的步骤",
    publish: "待批准的发布",
    question: "问题",
    series_plan: "待批准的计划"
  },
  next: {
    blocked: "受阻：{reason}",
    waitingOn: "等待：{what}"
  },
  progress: {
    milestones: "{validated}/{total, plural, other {# 个里程碑}}",
    none: "没有里程碑"
  },
  missions: {
    active: "{count, plural, other {# 个进行中的任务会话}}",
    waiting: "等待中"
  },
  milestone: {
    validated: "已确认",
    ready: "工作已完成，待确认"
  },
  state: {
    waiting: "轮到你了",
    blocked: "受阻",
    working: "进行中",
    done: "已完成"
  },
  link: {
    task: "任务",
    mission: "任务会话",
    series: "系列",
    todo: "TO DO",
    pull_request: "拉取请求"
  },
  delivery: {
    question: "这个工作流线已交付吗？",
    confirm: "确认交付",
    decline: "还没有"
  },
  detail: {
    doneWhen: "完成条件",
    milestones: "里程碑",
    work: "关联的工作",
    conversation: "打开对话"
  },
  finished: {
    more: "显示其余 {count} 项",
    less: "收起"
  },
  loading: "加载中…",
  retry: "重试",
  unreachable: "Timon 没有响应。"
};

// src/strings.ts
var t = createTranslator({ de: de_default, en: en_default, es: es_default, fr: fr_default, it: it_default, ja: ja_default, ko: ko_default, nl: nl_default, pl: pl_default, "pt-BR": pt_BR_default, "zh-CN": zh_CN_default });

// src/workstreams/widget.tsx
import { createElement as createElement5, Fragment as Fragment3, useCallback as useCallback2, useEffect as useEffect3, useMemo, useRef as useRef2, useState as useState3 } from "react";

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

// ../../app/node_modules/lucide-react/dist/esm/icons/chevron-down.js
var ChevronDown = createLucideIcon("ChevronDown", [
  ["path", { d: "m6 9 6 6 6-6", key: "qrunsl" }]
]);

// ../../app/node_modules/lucide-react/dist/esm/icons/chevron-right.js
var ChevronRight = createLucideIcon("ChevronRight", [
  ["path", { d: "m9 18 6-6-6-6", key: "mthhwq" }]
]);

// ../../app/node_modules/lucide-react/dist/esm/icons/circle-alert.js
var CircleAlert = createLucideIcon("CircleAlert", [
  ["circle", { cx: "12", cy: "12", r: "10", key: "1mglay" }],
  ["line", { x1: "12", x2: "12", y1: "8", y2: "12", key: "1pkeuh" }],
  ["line", { x1: "12", x2: "12.01", y1: "16", y2: "16", key: "4dfq90" }]
]);

// ../../app/node_modules/lucide-react/dist/esm/icons/circle-check.js
var CircleCheck = createLucideIcon("CircleCheck", [
  ["circle", { cx: "12", cy: "12", r: "10", key: "1mglay" }],
  ["path", { d: "m9 12 2 2 4-4", key: "dzmm74" }]
]);

// ../../app/node_modules/lucide-react/dist/esm/icons/circle-dashed.js
var CircleDashed = createLucideIcon("CircleDashed", [
  ["path", { d: "M10.1 2.182a10 10 0 0 1 3.8 0", key: "5ilxe3" }],
  ["path", { d: "M13.9 21.818a10 10 0 0 1-3.8 0", key: "11zvb9" }],
  ["path", { d: "M17.609 3.721a10 10 0 0 1 2.69 2.7", key: "1iw5b2" }],
  ["path", { d: "M2.182 13.9a10 10 0 0 1 0-3.8", key: "c0bmvh" }],
  ["path", { d: "M20.279 17.609a10 10 0 0 1-2.7 2.69", key: "1ruxm7" }],
  ["path", { d: "M21.818 10.1a10 10 0 0 1 0 3.8", key: "qkgqxc" }],
  ["path", { d: "M3.721 6.391a10 10 0 0 1 2.7-2.69", key: "1mcia2" }],
  ["path", { d: "M6.391 20.279a10 10 0 0 1-2.69-2.7", key: "1fvljs" }]
]);

// ../../app/node_modules/lucide-react/dist/esm/icons/circle-dot.js
var CircleDot = createLucideIcon("CircleDot", [
  ["circle", { cx: "12", cy: "12", r: "10", key: "1mglay" }],
  ["circle", { cx: "12", cy: "12", r: "1", key: "41hilf" }]
]);

// ../../app/node_modules/lucide-react/dist/esm/icons/circle-minus.js
var CircleMinus = createLucideIcon("CircleMinus", [
  ["circle", { cx: "12", cy: "12", r: "10", key: "1mglay" }],
  ["path", { d: "M8 12h8", key: "1wcyev" }]
]);

// ../../app/node_modules/lucide-react/dist/esm/icons/circle.js
var Circle = createLucideIcon("Circle", [
  ["circle", { cx: "12", cy: "12", r: "10", key: "1mglay" }]
]);

// ../../app/node_modules/lucide-react/dist/esm/icons/flag.js
var Flag = createLucideIcon("Flag", [
  ["path", { d: "M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z", key: "i9b6wo" }],
  ["line", { x1: "4", x2: "4", y1: "22", y2: "15", key: "1cm3nv" }]
]);

// ../../app/node_modules/lucide-react/dist/esm/icons/hourglass.js
var Hourglass = createLucideIcon("Hourglass", [
  ["path", { d: "M5 22h14", key: "ehvnwv" }],
  ["path", { d: "M5 2h14", key: "pdyrp9" }],
  [
    "path",
    {
      d: "M17 22v-4.172a2 2 0 0 0-.586-1.414L12 12l-4.414 4.414A2 2 0 0 0 7 17.828V22",
      key: "1d314k"
    }
  ],
  [
    "path",
    { d: "M7 2v4.172a2 2 0 0 0 .586 1.414L12 12l4.414-4.414A2 2 0 0 0 17 6.172V2", key: "1vvvr6" }
  ]
]);

// ../../app/node_modules/lucide-react/dist/esm/icons/message-square.js
var MessageSquare = createLucideIcon("MessageSquare", [
  ["path", { d: "M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z", key: "1lielz" }]
]);

// src/workstreams/widget.tsx
import { ChatLink as ChatLink3, useProjects } from "@timon/system";
import { apiErrorMessage as apiErrorMessage2, Button as Button3, cn as cn3, formatDate, KitSelect, Tile, useTodoOpener, useWidgetAttention } from "@timon/ui";

// src/workstreams/types.ts
var WORKSTREAM_CHANGED = "workstream.changed";

// src/workstreams/widget-detail.tsx
import { createElement as createElement3, Fragment, useCallback, useEffect, useState } from "react";
import { chatHref, ChatLink, chatMissionHref } from "@timon/system";
import { apiErrorMessage, Button, cn } from "@timon/ui";
var STATE_TEXT = {
  waiting: "text-primary",
  blocked: "text-destructive",
  working: "text-foreground",
  done: "text-muted-foreground",
  unknown: "text-muted-foreground"
};
var LINE = "flex w-full min-w-0 items-baseline gap-3 rounded-md px-2 py-1 text-left text-xs [@media_(pointer:coarse)]:py-2.5";
var LINK = cn(LINE, "outline-none transition-colors hover:bg-foreground/[0.06] focus-visible:ring-2 focus-visible:ring-ring");
function conversationHref({ pilotAgent, lastMissionId }) {
  if (pilotAgent) return chatHref(pilotAgent, lastMissionId);
  return lastMissionId ? chatMissionHref(lastMissionId) : null;
}
function Part({ title, children }) {
  return /* @__PURE__ */ createElement3("div", { className: "min-w-0 space-y-1" }, /* @__PURE__ */ createElement3("h4", { className: "px-2 text-[11px] font-medium text-muted-foreground" }, title), children);
}
function MilestoneLine({ milestone, ready }) {
  const validated = milestone.validatedAt !== null;
  const Icon2 = validated ? CircleCheck : ready ? CircleDot : Circle;
  return /* @__PURE__ */ createElement3("li", { className: "flex min-w-0 gap-2 px-2 py-1 text-xs" }, /* @__PURE__ */ createElement3(Icon2, { className: cn("mt-0.5 size-3.5 shrink-0", validated || ready ? "text-primary" : "text-muted-foreground"), "aria-hidden": true }), /* @__PURE__ */ createElement3("span", { className: "min-w-0 flex-1 [overflow-wrap:anywhere]" }, /* @__PURE__ */ createElement3("span", { className: cn(validated && "text-muted-foreground") }, milestone.title), validated && /* @__PURE__ */ createElement3("span", { className: "sr-only" }, " · ", t("milestone.validated")), ready && !validated && /* @__PURE__ */ createElement3("span", { className: "text-muted-foreground" }, " · ", t("milestone.ready")), milestone.proof && /* @__PURE__ */ createElement3("span", { className: "line-clamp-2 text-[11px] text-muted-foreground", title: milestone.proof }, milestone.proof)));
}
function WorkLine({ work, onOpenTodo }) {
  const { kind, ref } = work.link;
  const content = /* @__PURE__ */ createElement3(Fragment, null, /* @__PURE__ */ createElement3("span", { className: "min-w-0 flex-1 truncate", title: work.title }, work.title), /* @__PURE__ */ createElement3("span", { className: cn("shrink-0 text-[11px]", STATE_TEXT[work.state]) }, work.state === "unknown" ? t(`link.${kind}`) : t(`state.${work.state}`)));
  if (kind === "todo") return /* @__PURE__ */ createElement3("button", { type: "button", className: LINK, onClick: () => onOpenTodo(Number(ref)) }, content);
  if (kind === "pull_request") return /* @__PURE__ */ createElement3("a", { href: ref, target: "_blank", rel: "noopener noreferrer", className: LINK }, content);
  return /* @__PURE__ */ createElement3(ChatLink, { href: kind === "task" ? `/chat?task=${encodeURIComponent(ref)}` : chatMissionHref(ref), className: LINK }, content);
}
function Detail({ ctx, id, revision, onChanged, onOpenTodo }) {
  const [detail, setDetail] = useState(null);
  const [error, setError] = useState(null);
  const [deciding, setDeciding] = useState(false);
  const path = `workstreams/${encodeURIComponent(id)}`;
  useEffect(() => {
    let current = true;
    void (async () => {
      try {
        const response = await ctx.api(path);
        const body = await response.json().catch(() => null);
        if (!current) return;
        if (response.ok) {
          setDetail(body);
          setError(null);
        } else setError(apiErrorMessage(body, { status: response.status }));
      } catch {
        if (current) setError(t("unreachable"));
      }
    })();
    return () => {
      current = false;
    };
  }, [ctx, path, revision]);
  const decide = useCallback(async (confirm) => {
    setDeciding(true);
    try {
      const response = await ctx.api(`${path}/delivery`, {
        // portability: a URL
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ confirm })
      });
      const body = await response.json().catch(() => null);
      if (response.ok) {
        setDetail(body);
        setError(null);
        onChanged();
      } else setError(apiErrorMessage(body, { status: response.status }));
    } catch {
      setError(t("unreachable"));
    } finally {
      setDeciding(false);
    }
  }, [ctx, path, onChanged]);
  if (!detail) return /* @__PURE__ */ createElement3("p", { role: error ? "alert" : "status", className: "px-3 pb-3 text-xs text-muted-foreground" }, error ?? t("loading"));
  const conversation = conversationHref(detail);
  const proposed = detail.deliveryProposedAt !== null && (detail.state === "active" || detail.state === "queued");
  return /* @__PURE__ */ createElement3("div", { className: "space-y-4 px-1 pb-3 pt-1" }, error && /* @__PURE__ */ createElement3("p", { role: "alert", className: "px-2 text-xs text-destructive" }, error), proposed && /* @__PURE__ */ createElement3("div", { className: "mx-2 space-y-2 rounded-md bg-primary/10 p-3 text-xs" }, /* @__PURE__ */ createElement3("p", { className: "font-medium" }, t("delivery.question")), detail.deliveryNote && /* @__PURE__ */ createElement3("p", { className: "whitespace-pre-wrap [overflow-wrap:anywhere]" }, detail.deliveryNote), /* @__PURE__ */ createElement3("div", { className: "flex flex-wrap gap-2" }, /* @__PURE__ */ createElement3(Button, { size: "sm", disabled: deciding, onClick: () => {
    void decide(true);
  } }, t("delivery.confirm")), /* @__PURE__ */ createElement3(Button, { size: "sm", variant: "flat", disabled: deciding, onClick: () => {
    void decide(false);
  } }, t("delivery.decline")))), /* @__PURE__ */ createElement3(Part, { title: t("detail.doneWhen") }, /* @__PURE__ */ createElement3("p", { className: "whitespace-pre-wrap px-2 text-xs [overflow-wrap:anywhere]" }, detail.doneWhen)), /* @__PURE__ */ createElement3("div", { className: "grid gap-x-6 gap-y-4 [grid-template-columns:repeat(auto-fit,minmax(min(100%,16rem),1fr))]" }, detail.milestones.length > 0 && /* @__PURE__ */ createElement3(Part, { title: t("detail.milestones") }, /* @__PURE__ */ createElement3("ul", null, detail.milestones.map((milestone) => /* @__PURE__ */ createElement3(MilestoneLine, { key: milestone.id, milestone, ready: detail.progress.readyMilestoneIds.includes(milestone.id) })))), detail.work.length > 0 && /* @__PURE__ */ createElement3(Part, { title: t("detail.work") }, /* @__PURE__ */ createElement3("ul", null, detail.work.map((work) => /* @__PURE__ */ createElement3("li", { key: work.link.id }, /* @__PURE__ */ createElement3(WorkLine, { work, onOpenTodo })))))), conversation && /* @__PURE__ */ createElement3(Button, { asChild: true, size: "sm", variant: "flat", className: "ml-2" }, /* @__PURE__ */ createElement3(ChatLink, { href: conversation }, /* @__PURE__ */ createElement3(MessageSquare, { "aria-hidden": true }), t("detail.conversation"))));
}

// src/workstreams/widget-model.ts
function projectsOf({ workstreams, unlinked }) {
  const slugs = new Set(unlinked.flatMap((work) => work.projects));
  for (const { project } of workstreams) if (project) slugs.add(project);
  return [...slugs].sort();
}
function byAge(a, b) {
  return (a.at ?? Number.MAX_SAFE_INTEGER) - (b.at ?? Number.MAX_SAFE_INTEGER);
}
function sectionsOf(overview, project) {
  const workstreams = overview.workstreams.filter((item) => !project || item.project === project);
  const unlinked = overview.unlinked.filter((item) => !project || item.projects.includes(project));
  const open = workstreams.filter((item) => item.state === "active" || item.state === "queued");
  const turns = /* @__PURE__ */ new Map();
  const add = (turn) => {
    if (!turns.has(turn.key)) turns.set(turn.key, turn);
  };
  for (const item of open) {
    if (item.deliveryProposedAt !== null) {
      add({ key: `delivery:${item.id}`, title: item.title, kind: "delivery", workstream: null, target: { workstreamId: item.id }, at: item.deliveryProposedAt });
    }
    for (const waiting of item.activity.waitingFor) {
      add({
        key: `${waiting.source}:${waiting.kind}:${waiting.id ?? ""}`,
        title: waiting.title,
        kind: waiting.kind,
        workstream: item.title,
        target: { source: waiting.source },
        at: waiting.at
      });
    }
  }
  for (const work of unlinked) {
    if (work.state === "waiting") add({ key: work.id, title: work.title, kind: "decision", workstream: null, target: { source: work.id }, at: null });
  }
  return {
    turns: [...turns.values()].sort(byAge),
    active: workstreams.filter((item) => item.state === "active"),
    queued: workstreams.filter((item) => item.state === "queued"),
    blocked: unlinked.filter((work) => work.state === "blocked"),
    working: unlinked.filter((work) => work.state === "working"),
    finished: workstreams.filter((item) => item.state === "delivered")
  };
}
var FINISHED_SHOWN = 4;
function finishedShown(finished, all) {
  return { shown: all ? finished : finished.slice(0, FINISHED_SHOWN), more: Math.max(0, finished.length - FINISHED_SHOWN) };
}
function touchesRunning(overview, event) {
  const id = event && typeof event === "object" && "missionId" in event ? event.missionId : null;
  return typeof id === "string" && !!overview?.workstreams.some((item) => item.activity.runningWork.some((work) => work.missionId === id));
}
function sourceHref(source) {
  const separator = source.indexOf(":");
  const param = source.slice(0, separator) === "task" ? "task" : "mission";
  return `/chat?${param}=${encodeURIComponent(source.slice(separator + 1))}`;
}

// src/workstreams/widget-parts.tsx
import { createElement as createElement4, useEffect as useEffect2, useId, useRef, useState as useState2 } from "react";
import { ChatLink as ChatLink2 } from "@timon/system";
import { Button as Button2, cn as cn2, formatPercent, KitCount } from "@timon/ui";
var LINE2 = "flex w-full min-w-0 items-center gap-2.5 rounded-md px-3 py-1.5 text-left text-[13px] outline-none transition-colors hover:bg-foreground/[0.06] focus-visible:ring-2 focus-visible:ring-ring [@media_(pointer:coarse)]:min-h-11";
function Section({ title, count, aside, children }) {
  return /* @__PURE__ */ createElement4("section", { className: "min-w-0 space-y-1.5" }, /* @__PURE__ */ createElement4("div", { className: "flex min-h-7 min-w-0 items-center gap-2 px-3" }, /* @__PURE__ */ createElement4("h3", { className: "min-w-0 text-[15px] font-semibold tracking-[-0.01em]" }, title), !!count && /* @__PURE__ */ createElement4(KitCount, { value: count }), aside && /* @__PURE__ */ createElement4("div", { className: "ml-auto min-w-0" }, aside)), children);
}
function LiveMark({ live }) {
  return /* @__PURE__ */ createElement4("span", { className: "relative inline-flex size-2 shrink-0", "data-live": live || void 0, "aria-hidden": true }, live && /* @__PURE__ */ createElement4("span", { className: "absolute -inset-1 rounded-full bg-success opacity-60 motion-safe:animate-[ping_1.8s_ease-out_infinite] motion-reduce:hidden" }), /* @__PURE__ */ createElement4("span", { className: cn2("relative size-2 rounded-full", live ? "bg-success" : "bg-muted-foreground/50") }));
}
var RADIUS = 34;
function ProgressRing({ progress, live, className }) {
  const { percent, total } = progress;
  const circle = { cx: 38, cy: 38, r: RADIUS, fill: "none", strokeWidth: 6, pathLength: 100 };
  return /* @__PURE__ */ createElement4("span", { className: cn2("relative grid size-[--ring] shrink-0 place-items-center", className) }, live && /* @__PURE__ */ createElement4("span", { "aria-hidden": true, "data-live": true, className: "absolute inset-[14%] rounded-full bg-primary/15 motion-safe:animate-pulse" }), /* @__PURE__ */ createElement4("svg", { viewBox: "0 0 76 76", className: "absolute inset-0 size-full -rotate-90", "aria-hidden": true }, /* @__PURE__ */ createElement4("circle", { ...circle, className: "stroke-foreground/[0.12]" }), percent > 0 && /* @__PURE__ */ createElement4("circle", { ...circle, className: "stroke-primary", strokeDasharray: `${percent} 100` })), /* @__PURE__ */ createElement4("span", { className: "relative text-[13px] font-semibold tabular-nums tracking-[-0.02em] [@container_(min-width:500px)]:!text-[15px]" }, total ? formatPercent(percent / 100) : /* @__PURE__ */ createElement4("span", { "aria-hidden": true }, "–")));
}
function MilestoneCount({ progress: { validated, total }, className }) {
  return /* @__PURE__ */ createElement4("span", { className: cn2("flex shrink-0 items-center gap-1.5 text-xs tabular-nums", total ? "text-foreground/90" : "text-muted-foreground", className) }, /* @__PURE__ */ createElement4(Flag, { className: cn2("size-3.5 shrink-0", total ? "text-primary" : "text-muted-foreground"), "aria-hidden": true }), total ? t("progress.milestones", { validated, total }) : t("progress.none"));
}
function RunningMissions({ work, workstream }) {
  const [open, setOpen] = useState2(false);
  const list = useId();
  if (work.length === 0) return null;
  const label = t("missions.active", { count: work.length });
  return /* @__PURE__ */ createElement4("div", { className: "space-y-2 px-3 pb-2 [@container_(min-width:420px)]:!pl-[calc(var(--ring)+1.75rem)] [@container_(min-width:640px)]:!pl-[calc(var(--ring)+2rem)]" }, /* @__PURE__ */ createElement4(
    Button2,
    {
      size: "sm",
      variant: "flat",
      className: "max-w-full gap-2.5 [@media_(pointer:coarse)]:min-h-11",
      "aria-expanded": open,
      "aria-controls": open ? list : void 0,
      "aria-label": `${label} · ${workstream}`,
      onClick: () => setOpen(!open)
    },
    /* @__PURE__ */ createElement4(LiveMark, { live: work.some((item) => item.live) }),
    /* @__PURE__ */ createElement4("span", { className: "min-w-0 truncate tabular-nums" }, label),
    /* @__PURE__ */ createElement4(ChevronDown, { className: cn2("text-muted-foreground motion-safe:transition-transform", open && "rotate-180"), "aria-hidden": true })
  ), open && /* @__PURE__ */ createElement4("ul", { id: list, className: "rounded-lg bg-foreground/[0.04] p-1.5" }, work.map((item) => /* @__PURE__ */ createElement4("li", { key: item.source }, /* @__PURE__ */ createElement4(ChatLink2, { href: sourceHref(item.source), title: item.agent, className: cn2(LINE2, "items-start py-2") }, /* @__PURE__ */ createElement4("span", { className: "flex h-5 items-center" }, /* @__PURE__ */ createElement4(LiveMark, { live: item.live })), /* @__PURE__ */ createElement4("span", { className: "min-w-0 flex-1 space-y-0.5" }, /* @__PURE__ */ createElement4("span", { className: "line-clamp-2 font-medium leading-5 [overflow-wrap:anywhere]" }, item.title), /* @__PURE__ */ createElement4("span", { className: "line-clamp-2 text-xs leading-[1.125rem] text-muted-foreground [overflow-wrap:anywhere]" }, item.detail ?? item.agent)), !item.live && /* @__PURE__ */ createElement4("span", { className: "shrink-0 text-[11px] leading-5 text-muted-foreground" }, t("missions.waiting")))))));
}
function Foldable({ open, onToggle, detail, below, className, children }) {
  const line = useRef(null);
  useEffect2(() => {
    if (open) line.current?.scrollIntoView({ block: "nearest" });
  }, [open]);
  return /* @__PURE__ */ createElement4("li", { ref: line, className: cn2("rounded-lg", open && "bg-foreground/[0.04]") }, /* @__PURE__ */ createElement4("button", { type: "button", "aria-expanded": open, onClick: onToggle, className: cn2(LINE2, className) }, children), below, open && detail);
}

// src/workstreams/widget.tsx
var REFRESH_MS = 6e4;
var BURST_MS = 3e3;
var WORK_EVENTS = ["task_done", "task_blocked", "notifications_changed", "mission_started"];
var END_EVENTS = ["turn_complete", "mission_complete"];
function useOverview(ctx) {
  const [overview, setOverview] = useState3(null);
  const [error, setError] = useState3(null);
  const [revision, setRevision] = useState3(0);
  const latest = useRef2(0);
  const shown = useRef2(null);
  const reload = useCallback2(async () => {
    const read = ++latest.current;
    let failure;
    try {
      const response = await ctx.api("workstreams");
      const body = await response.json().catch(() => null);
      if (read !== latest.current) return;
      if (response.ok && body) {
        shown.current = body;
        setOverview(shown.current);
        setError(null);
        setRevision(read);
        return;
      }
      failure = apiErrorMessage2(body, { status: response.status });
    } catch {
      failure = t("unreachable");
    }
    if (read === latest.current) setError(failure);
  }, [ctx]);
  useEffect3(() => {
    let timer;
    const refresh = () => {
      if (!document.hidden) void reload();
    };
    const soon = () => {
      if (timer !== void 0) return;
      timer = window.setTimeout(() => {
        timer = void 0;
        refresh();
      }, BURST_MS);
    };
    void reload();
    const stops = [
      ctx.realtime.subscribe(WORKSTREAM_CHANGED, refresh),
      ...WORK_EVENTS.map((kind) => ctx.events.subscribe(kind, soon)),
      ...END_EVENTS.map((kind) => ctx.events.subscribe(kind, (event) => {
        if (touchesRunning(shown.current, event)) soon();
      }))
    ];
    const interval = window.setInterval(refresh, REFRESH_MS);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      latest.current++;
      for (const stop of stops) stop();
      window.clearTimeout(timer);
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [ctx, reload]);
  return { overview, error, revision, reload };
}
function TurnLine({ turn, onOpen }) {
  const { target } = turn;
  const content = /* @__PURE__ */ createElement5(Fragment3, null, /* @__PURE__ */ createElement5("span", { className: "min-w-0 flex-1" }, /* @__PURE__ */ createElement5("span", { className: "line-clamp-2 font-medium [overflow-wrap:anywhere]" }, turn.title), /* @__PURE__ */ createElement5("span", { className: "block truncate text-xs text-muted-foreground" }, t(`turn.${turn.kind}`), turn.workstream && ` · ${turn.workstream}`)), /* @__PURE__ */ createElement5(ChevronRight, { className: "size-4 shrink-0 text-muted-foreground", "aria-hidden": true }));
  const className = cn3(LINE2, "bg-primary/10 py-2 hover:bg-primary/15");
  if ("source" in target) return /* @__PURE__ */ createElement5(ChatLink3, { href: sourceHref(target.source), className }, content);
  return /* @__PURE__ */ createElement5("button", { type: "button", className, onClick: () => onOpen(target.workstreamId) }, content);
}
function NextStep({ item }) {
  const blocker = item.activity.blockers[0];
  if (blocker) {
    return /* @__PURE__ */ createElement5("span", { className: "flex min-w-0 items-start gap-1.5 text-destructive" }, /* @__PURE__ */ createElement5(CircleAlert, { className: "mt-[0.1875rem] size-3.5 shrink-0", "aria-hidden": true }), /* @__PURE__ */ createElement5("span", { className: "line-clamp-2 min-w-0 [overflow-wrap:anywhere]" }, t("next.blocked", { reason: blocker.reason || blocker.title })));
  }
  if (item.waitingOn) {
    return /* @__PURE__ */ createElement5("span", { className: "flex min-w-0 items-start gap-1.5 text-muted-foreground" }, /* @__PURE__ */ createElement5(Hourglass, { className: "mt-[0.1875rem] size-3.5 shrink-0", "aria-hidden": true }), /* @__PURE__ */ createElement5("span", { className: "line-clamp-2 min-w-0 [overflow-wrap:anywhere]" }, t("next.waitingOn", { what: item.waitingOn })));
  }
  return item.nextAction && /* @__PURE__ */ createElement5("span", { className: "line-clamp-3 text-muted-foreground [overflow-wrap:anywhere]" }, item.nextAction);
}
var ACTIVE_GRID = "grid grid-cols-[var(--ring)_minmax(0,1fr)] gap-x-4 gap-y-1.5 py-2.5 [@container_(min-width:640px)]:!grid-cols-[var(--ring)_minmax(0,1fr)_auto] [@container_(min-width:640px)]:!gap-x-5";
function ActiveLine({ item, project }) {
  return /* @__PURE__ */ createElement5(Fragment3, null, /* @__PURE__ */ createElement5(
    ProgressRing,
    {
      progress: item.progress,
      live: item.activity.runningWork.some((work) => work.live),
      className: "row-span-2 self-start [@container_(min-width:640px)]:!row-span-1 [@container_(min-width:640px)]:!self-center"
    }
  ), /* @__PURE__ */ createElement5("span", { className: "min-w-0 space-y-1 leading-5" }, /* @__PURE__ */ createElement5("span", { className: "line-clamp-3 text-sm font-semibold tracking-[-0.01em] [overflow-wrap:anywhere]", title: item.title }, item.title, project && /* @__PURE__ */ createElement5("span", { className: "ml-2 text-xs font-normal tracking-normal text-muted-foreground" }, project)), /* @__PURE__ */ createElement5(NextStep, { item })), /* @__PURE__ */ createElement5(MilestoneCount, { progress: item.progress, className: "col-start-2 [@container_(min-width:640px)]:!col-start-3" }));
}
function UnlinkedLine({ work }) {
  const blocked = work.state === "blocked";
  const Icon2 = blocked ? CircleMinus : CircleDot;
  return /* @__PURE__ */ createElement5("li", null, /* @__PURE__ */ createElement5(ChatLink3, { href: sourceHref(work.id), className: LINE2 }, /* @__PURE__ */ createElement5(Icon2, { className: cn3("size-4 shrink-0", blocked ? "text-destructive" : "text-muted-foreground"), "aria-hidden": true }), /* @__PURE__ */ createElement5("span", { className: "line-clamp-2 min-w-0 flex-1 [overflow-wrap:anywhere]", title: work.title }, work.title)));
}
var DONE = /* @__PURE__ */ createElement5(CircleCheck, { className: "size-4 shrink-0 fill-success text-card", "aria-hidden": true });
function workstreamsWidget(ctx) {
  return function WorkstreamsWidget({ handle, className }) {
    const { overview, error, revision, reload } = useOverview(ctx);
    const [project, setProject] = useState3(null);
    const [openId, setOpenId] = useState3(null);
    const [allFinished, setAllFinished] = useState3(false);
    const known = useProjects();
    const { openTodo, todoModal } = useTodoOpener();
    const projectName = (slug) => known.find((item) => item.slug === slug)?.name || slug;
    const projectOf = (item) => item.project && !project ? projectName(item.project) : null;
    const projects = useMemo(() => {
      const slugs = overview ? projectsOf(overview) : [];
      return project && !slugs.includes(project) ? [...slugs, project] : slugs;
    }, [overview, project]);
    const sections = useMemo(() => overview && sectionsOf(overview, project), [overview, project]);
    useWidgetAttention(sections?.turns.length ? t("section.turn") : null);
    const changed = useCallback2(() => {
      void reload();
    }, [reload]);
    const foldable = (item) => ({
      open: openId === item.id,
      onToggle: () => setOpenId(openId === item.id ? null : item.id),
      detail: /* @__PURE__ */ createElement5(Detail, { ctx, id: item.id, revision, onChanged: changed, onOpenTodo: openTodo })
    });
    const short = (item, icon, aside) => /* @__PURE__ */ createElement5(Foldable, { key: item.id, ...foldable(item) }, icon, /* @__PURE__ */ createElement5("span", { className: "line-clamp-2 min-w-0 flex-1 [overflow-wrap:anywhere]", title: item.title }, item.title), aside && /* @__PURE__ */ createElement5("span", { className: "max-w-[40%] shrink-0 truncate text-xs tabular-nums text-muted-foreground" }, aside));
    const filter = projects.length > 0 && /* @__PURE__ */ createElement5(
      KitSelect,
      {
        size: "sm",
        value: project ?? "",
        "aria-label": t("filter.label"),
        title: t("filter.label"),
        className: "max-w-[11rem] [--kit-fill:hsl(var(--foreground)/0.08)]",
        onValueChange: (value) => setProject(value || null),
        options: [{ value: "", label: t("filter.all") }, ...projects.map((slug) => ({ value: slug, label: projectName(slug) }))]
      }
    );
    const finished = sections && finishedShown(sections.finished, allFinished);
    return /* @__PURE__ */ createElement5(Tile, { title: t("widget.title"), actions: handle, className: cn3(className, "border-0"), bodyClassName: "px-2 pb-4 pt-2" }, /* @__PURE__ */ createElement5("div", { className: "flex flex-col gap-6 [container-type:inline-size]" }, error && /* @__PURE__ */ createElement5("div", { role: "alert", className: "flex flex-wrap items-center gap-3 px-3 text-xs text-muted-foreground" }, /* @__PURE__ */ createElement5("span", { className: "min-w-0 flex-1" }, error), /* @__PURE__ */ createElement5(Button3, { size: "sm", variant: "flat", onClick: changed }, t("retry"))), !overview && !error && /* @__PURE__ */ createElement5("p", { role: "status", className: "px-3 text-xs text-muted-foreground" }, t("loading")), sections && finished && /* @__PURE__ */ createElement5(Fragment3, null, sections.turns.length > 0 ? /* @__PURE__ */ createElement5(Section, { title: t("section.turn"), count: sections.turns.length, aside: filter }, /* @__PURE__ */ createElement5("ul", { className: "space-y-1" }, sections.turns.map((turn) => /* @__PURE__ */ createElement5("li", { key: turn.key }, /* @__PURE__ */ createElement5(TurnLine, { turn, onOpen: setOpenId }))))) : /* @__PURE__ */ createElement5("div", { className: "flex min-h-7 flex-wrap items-center justify-between gap-x-2 gap-y-2 px-3" }, /* @__PURE__ */ createElement5("p", { className: "flex items-center gap-2.5 text-[13px] text-muted-foreground" }, DONE, t("empty.turn")), filter), /* @__PURE__ */ createElement5(Section, { title: t("section.active"), count: sections.active.length }, sections.active.length > 0 ? /* @__PURE__ */ createElement5("ul", { className: "space-y-2 [--ring:3.25rem] [@container_(min-width:500px)]:[--ring:4.5rem]" }, sections.active.map((item) => /* @__PURE__ */ createElement5(
      Foldable,
      {
        key: item.id,
        ...foldable(item),
        className: ACTIVE_GRID,
        below: /* @__PURE__ */ createElement5(RunningMissions, { work: item.activity.runningWork, workstream: item.title })
      },
      /* @__PURE__ */ createElement5(ActiveLine, { item, project: projectOf(item) })
    ))) : /* @__PURE__ */ createElement5("p", { className: "px-3 text-[13px] text-muted-foreground" }, t("empty.active"))), /* @__PURE__ */ createElement5("div", { className: "grid items-start gap-6 empty:hidden [@container_(min-width:640px)]:grid-cols-2 [@container_(min-width:640px)]:[&>:last-child:nth-child(odd)]:col-span-2" }, sections.queued.length > 0 && /* @__PURE__ */ createElement5(Section, { title: t("section.queued"), count: sections.queued.length }, /* @__PURE__ */ createElement5("ul", null, sections.queued.map((item) => short(item, /* @__PURE__ */ createElement5(CircleDashed, { className: "size-4 shrink-0 text-muted-foreground", "aria-hidden": true }), projectOf(item))))), sections.blocked.length > 0 && /* @__PURE__ */ createElement5(Section, { title: t("section.blocked"), count: sections.blocked.length }, /* @__PURE__ */ createElement5("ul", null, sections.blocked.map((work) => /* @__PURE__ */ createElement5(UnlinkedLine, { key: work.id, work })))), sections.working.length > 0 && /* @__PURE__ */ createElement5(Section, { title: t("section.working"), count: sections.working.length }, /* @__PURE__ */ createElement5("ul", null, sections.working.map((work) => /* @__PURE__ */ createElement5(UnlinkedLine, { key: work.id, work }))))), sections.finished.length > 0 && /* @__PURE__ */ createElement5(Section, { title: t("section.finished"), count: sections.finished.length }, /* @__PURE__ */ createElement5("ul", null, finished.shown.map((item) => short(item, DONE, item.closedAt ? formatDate(item.closedAt, { day: "numeric", month: "short" }) : null))), finished.more > 0 && /* @__PURE__ */ createElement5("button", { type: "button", "aria-expanded": allFinished, onClick: () => setAllFinished(!allFinished), className: cn3(LINE2, "w-auto text-muted-foreground hover:text-foreground") }, /* @__PURE__ */ createElement5(ChevronDown, { className: cn3("size-4 shrink-0 motion-safe:transition-transform", allFinished && "rotate-180"), "aria-hidden": true }), allFinished ? t("finished.less") : t("finished.more", { count: finished.more }))))), todoModal);
  };
}

// src/client.tsx
var PLUGIN = "jobs";
var PICTO = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6.5h9M4 12h13M4 17.5h6"/><path d="m16.5 17 1.8 1.8 3.2-3.6"/></svg>';
function apply(ctx) {
  ctx.effect(() => installPackageStyles(PLUGIN, styles_default));
  ctx.slots.register({
    slot: "cockpit.widget",
    key: "workstreams",
    // Its header carries the project filter, so it paints its own frame.
    widget: { title: t("widget.title"), description: t("widget.description"), icon: PICTO, frame: "none", height: 420, heightMode: "fill", minHeight: 200 }
  }, scopedToPackage(PLUGIN, workstreamsWidget(ctx)));
}
export {
  apply
};
/*! Bundled license information:

lucide-react/dist/esm/shared/src/utils.js:
lucide-react/dist/esm/defaultAttributes.js:
lucide-react/dist/esm/Icon.js:
lucide-react/dist/esm/createLucideIcon.js:
lucide-react/dist/esm/icons/chevron-down.js:
lucide-react/dist/esm/icons/chevron-right.js:
lucide-react/dist/esm/icons/circle-alert.js:
lucide-react/dist/esm/icons/circle-check.js:
lucide-react/dist/esm/icons/circle-dashed.js:
lucide-react/dist/esm/icons/circle-dot.js:
lucide-react/dist/esm/icons/circle-minus.js:
lucide-react/dist/esm/icons/circle.js:
lucide-react/dist/esm/icons/flag.js:
lucide-react/dist/esm/icons/hourglass.js:
lucide-react/dist/esm/icons/message-square.js:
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
