// src/client.tsx
import { installPackageStyles, scopedToPackage } from "@timon/system";

// timon:styles
var styles_default = ":where([data-timon-in-jobs]) .sr-only, :where([data-timon-in-jobs]).sr-only {\nposition: absolute;\nwidth: 1px;\nheight: 1px;\npadding: 0;\nmargin: -1px;\noverflow: hidden;\nclip: rect(0, 0, 0, 0);\nwhite-space: nowrap;\nborder-width: 0\n}\n:where([data-timon-in-jobs]) .visible, :where([data-timon-in-jobs]).visible {\nvisibility: visible\n}\n:where([data-timon-in-jobs]) .mx-2, :where([data-timon-in-jobs]).mx-2 {\nmargin-left: 0.5rem;\nmargin-right: 0.5rem\n}\n:where([data-timon-in-jobs]) .ml-2, :where([data-timon-in-jobs]).ml-2 {\nmargin-left: 0.5rem\n}\n:where([data-timon-in-jobs]) .mt-0\\.5, :where([data-timon-in-jobs]).mt-0\\.5 {\nmargin-top: 0.125rem\n}\n:where([data-timon-in-jobs]) .line-clamp-2, :where([data-timon-in-jobs]).line-clamp-2 {\noverflow: hidden;\ndisplay: -webkit-box;\n-webkit-box-orient: vertical;\n-webkit-line-clamp: 2\n}\n:where([data-timon-in-jobs]) .block, :where([data-timon-in-jobs]).block {\ndisplay: block\n}\n:where([data-timon-in-jobs]) .flex, :where([data-timon-in-jobs]).flex {\ndisplay: flex\n}\n:where([data-timon-in-jobs]) .grid, :where([data-timon-in-jobs]).grid {\ndisplay: grid\n}\n:where([data-timon-in-jobs]) .hidden, :where([data-timon-in-jobs]).hidden {\ndisplay: none\n}\n:where([data-timon-in-jobs]) .size-3\\.5, :where([data-timon-in-jobs]).size-3\\.5 {\nwidth: 0.875rem;\nheight: 0.875rem\n}\n:where([data-timon-in-jobs]) .size-4, :where([data-timon-in-jobs]).size-4 {\nwidth: 1rem;\nheight: 1rem\n}\n:where([data-timon-in-jobs]) .h-1\\.5, :where([data-timon-in-jobs]).h-1\\.5 {\nheight: 0.375rem\n}\n:where([data-timon-in-jobs]) .h-full, :where([data-timon-in-jobs]).h-full {\nheight: 100%\n}\n:where([data-timon-in-jobs]) .w-full, :where([data-timon-in-jobs]).w-full {\nwidth: 100%\n}\n:where([data-timon-in-jobs]) .min-w-0, :where([data-timon-in-jobs]).min-w-0 {\nmin-width: 0px\n}\n:where([data-timon-in-jobs]) .max-w-\\[10rem\\], :where([data-timon-in-jobs]).max-w-\\[10rem\\] {\nmax-width: 10rem\n}\n:where([data-timon-in-jobs]) .max-w-\\[40\\%\\], :where([data-timon-in-jobs]).max-w-\\[40\\%\\] {\nmax-width: 40%\n}\n:where([data-timon-in-jobs]) .flex-1, :where([data-timon-in-jobs]).flex-1 {\nflex: 1 1 0%\n}\n:where([data-timon-in-jobs]) .shrink-0, :where([data-timon-in-jobs]).shrink-0 {\nflex-shrink: 0\n}\n:where([data-timon-in-jobs]) .grow, :where([data-timon-in-jobs]).grow {\nflex-grow: 1\n}\n:where([data-timon-in-jobs]) .grow-\\[3\\], :where([data-timon-in-jobs]).grow-\\[3\\] {\nflex-grow: 3\n}\n:where([data-timon-in-jobs]) .basis-52, :where([data-timon-in-jobs]).basis-52 {\nflex-basis: 13rem\n}\n:where([data-timon-in-jobs]) .basis-60, :where([data-timon-in-jobs]).basis-60 {\nflex-basis: 15rem\n}\n:where([data-timon-in-jobs]) .flex-wrap, :where([data-timon-in-jobs]).flex-wrap {\nflex-wrap: wrap\n}\n:where([data-timon-in-jobs]) .items-start, :where([data-timon-in-jobs]).items-start {\nalign-items: flex-start\n}\n:where([data-timon-in-jobs]) .items-center, :where([data-timon-in-jobs]).items-center {\nalign-items: center\n}\n:where([data-timon-in-jobs]) .items-baseline, :where([data-timon-in-jobs]).items-baseline {\nalign-items: baseline\n}\n:where([data-timon-in-jobs]) .justify-between, :where([data-timon-in-jobs]).justify-between {\njustify-content: space-between\n}\n:where([data-timon-in-jobs]) .gap-1\\.5, :where([data-timon-in-jobs]).gap-1\\.5 {\ngap: 0.375rem\n}\n:where([data-timon-in-jobs]) .gap-2, :where([data-timon-in-jobs]).gap-2 {\ngap: 0.5rem\n}\n:where([data-timon-in-jobs]) .gap-3, :where([data-timon-in-jobs]).gap-3 {\ngap: 0.75rem\n}\n:where([data-timon-in-jobs]) .gap-6, :where([data-timon-in-jobs]).gap-6 {\ngap: 1.5rem\n}\n:where([data-timon-in-jobs]) .gap-x-6, :where([data-timon-in-jobs]).gap-x-6 {\ncolumn-gap: 1.5rem\n}\n:where([data-timon-in-jobs]) .gap-y-2, :where([data-timon-in-jobs]).gap-y-2 {\nrow-gap: 0.5rem\n}\n:where([data-timon-in-jobs]) .gap-y-4, :where([data-timon-in-jobs]).gap-y-4 {\nrow-gap: 1rem\n}\n:where([data-timon-in-jobs]) :is(.space-y-0\\.5 > :not([hidden]) ~ :not([hidden])), :where([data-timon-in-jobs]):is(.space-y-0\\.5 > :not([hidden]) ~ :not([hidden])) {\n--tw-space-y-reverse: 0;\nmargin-top: calc(0.125rem * calc(1 - var(--tw-space-y-reverse)));\nmargin-bottom: calc(0.125rem * var(--tw-space-y-reverse))\n}\n:where([data-timon-in-jobs]) :is(.space-y-1 > :not([hidden]) ~ :not([hidden])), :where([data-timon-in-jobs]):is(.space-y-1 > :not([hidden]) ~ :not([hidden])) {\n--tw-space-y-reverse: 0;\nmargin-top: calc(0.25rem * calc(1 - var(--tw-space-y-reverse)));\nmargin-bottom: calc(0.25rem * var(--tw-space-y-reverse))\n}\n:where([data-timon-in-jobs]) :is(.space-y-1\\.5 > :not([hidden]) ~ :not([hidden])), :where([data-timon-in-jobs]):is(.space-y-1\\.5 > :not([hidden]) ~ :not([hidden])) {\n--tw-space-y-reverse: 0;\nmargin-top: calc(0.375rem * calc(1 - var(--tw-space-y-reverse)));\nmargin-bottom: calc(0.375rem * var(--tw-space-y-reverse))\n}\n:where([data-timon-in-jobs]) :is(.space-y-2 > :not([hidden]) ~ :not([hidden])), :where([data-timon-in-jobs]):is(.space-y-2 > :not([hidden]) ~ :not([hidden])) {\n--tw-space-y-reverse: 0;\nmargin-top: calc(0.5rem * calc(1 - var(--tw-space-y-reverse)));\nmargin-bottom: calc(0.5rem * var(--tw-space-y-reverse))\n}\n:where([data-timon-in-jobs]) :is(.space-y-4 > :not([hidden]) ~ :not([hidden])), :where([data-timon-in-jobs]):is(.space-y-4 > :not([hidden]) ~ :not([hidden])) {\n--tw-space-y-reverse: 0;\nmargin-top: calc(1rem * calc(1 - var(--tw-space-y-reverse)));\nmargin-bottom: calc(1rem * var(--tw-space-y-reverse))\n}\n:where([data-timon-in-jobs]) .overflow-hidden, :where([data-timon-in-jobs]).overflow-hidden {\noverflow: hidden\n}\n:where([data-timon-in-jobs]) .truncate, :where([data-timon-in-jobs]).truncate {\noverflow: hidden;\ntext-overflow: ellipsis;\nwhite-space: nowrap\n}\n:where([data-timon-in-jobs]) .whitespace-pre-wrap, :where([data-timon-in-jobs]).whitespace-pre-wrap {\nwhite-space: pre-wrap\n}\n:where([data-timon-in-jobs]) .rounded, :where([data-timon-in-jobs]).rounded {\nborder-radius: calc(var(--radius) * 0.4)\n}\n:where([data-timon-in-jobs]) .rounded-full, :where([data-timon-in-jobs]).rounded-full {\nborder-radius: 9999px\n}\n:where([data-timon-in-jobs]) .rounded-md, :where([data-timon-in-jobs]).rounded-md {\nborder-radius: calc(var(--radius) * 0.8)\n}\n:where([data-timon-in-jobs]) .border-0, :where([data-timon-in-jobs]).border-0 {\nborder-width: 0px\n}\n:where([data-timon-in-jobs]) .bg-foreground\\/\\[0\\.04\\], :where([data-timon-in-jobs]).bg-foreground\\/\\[0\\.04\\] {\nbackground-color: hsl(var(--foreground) / 0.04)\n}\n:where([data-timon-in-jobs]) .bg-foreground\\/\\[0\\.08\\], :where([data-timon-in-jobs]).bg-foreground\\/\\[0\\.08\\] {\nbackground-color: hsl(var(--foreground) / 0.08)\n}\n:where([data-timon-in-jobs]) .bg-primary, :where([data-timon-in-jobs]).bg-primary {\nbackground-color: hsl(var(--primary))\n}\n:where([data-timon-in-jobs]) .bg-primary\\/10, :where([data-timon-in-jobs]).bg-primary\\/10 {\nbackground-color: hsl(var(--primary) / 0.1)\n}\n:where([data-timon-in-jobs]) .p-3, :where([data-timon-in-jobs]).p-3 {\npadding: 0.75rem\n}\n:where([data-timon-in-jobs]) .px-1, :where([data-timon-in-jobs]).px-1 {\npadding-left: 0.25rem;\npadding-right: 0.25rem\n}\n:where([data-timon-in-jobs]) .px-2, :where([data-timon-in-jobs]).px-2 {\npadding-left: 0.5rem;\npadding-right: 0.5rem\n}\n:where([data-timon-in-jobs]) .px-3, :where([data-timon-in-jobs]).px-3 {\npadding-left: 0.75rem;\npadding-right: 0.75rem\n}\n:where([data-timon-in-jobs]) .py-1, :where([data-timon-in-jobs]).py-1 {\npadding-top: 0.25rem;\npadding-bottom: 0.25rem\n}\n:where([data-timon-in-jobs]) .py-2, :where([data-timon-in-jobs]).py-2 {\npadding-top: 0.5rem;\npadding-bottom: 0.5rem\n}\n:where([data-timon-in-jobs]) .py-2\\.5, :where([data-timon-in-jobs]).py-2\\.5 {\npadding-top: 0.625rem;\npadding-bottom: 0.625rem\n}\n:where([data-timon-in-jobs]) .pb-3, :where([data-timon-in-jobs]).pb-3 {\npadding-bottom: 0.75rem\n}\n:where([data-timon-in-jobs]) .pb-4, :where([data-timon-in-jobs]).pb-4 {\npadding-bottom: 1rem\n}\n:where([data-timon-in-jobs]) .pt-1, :where([data-timon-in-jobs]).pt-1 {\npadding-top: 0.25rem\n}\n:where([data-timon-in-jobs]) .pt-2, :where([data-timon-in-jobs]).pt-2 {\npadding-top: 0.5rem\n}\n:where([data-timon-in-jobs]) .text-left, :where([data-timon-in-jobs]).text-left {\ntext-align: left\n}\n:where([data-timon-in-jobs]) .text-\\[11px\\], :where([data-timon-in-jobs]).text-\\[11px\\] {\nfont-size: 11px\n}\n:where([data-timon-in-jobs]) .text-\\[13px\\], :where([data-timon-in-jobs]).text-\\[13px\\] {\nfont-size: 13px\n}\n:where([data-timon-in-jobs]) .text-xs, :where([data-timon-in-jobs]).text-xs {\nfont-size: 0.75rem;\nline-height: 1rem\n}\n:where([data-timon-in-jobs]) .font-medium, :where([data-timon-in-jobs]).font-medium {\nfont-weight: 500\n}\n:where([data-timon-in-jobs]) .tabular-nums, :where([data-timon-in-jobs]).tabular-nums {\n--tw-numeric-spacing: tabular-nums;\nfont-variant-numeric: var(--tw-ordinal) var(--tw-slashed-zero) var(--tw-numeric-figure) var(--tw-numeric-spacing) var(--tw-numeric-fraction)\n}\n:where([data-timon-in-jobs]) .text-destructive, :where([data-timon-in-jobs]).text-destructive {\ncolor: hsl(var(--destructive))\n}\n:where([data-timon-in-jobs]) .text-foreground, :where([data-timon-in-jobs]).text-foreground {\ncolor: hsl(var(--foreground))\n}\n:where([data-timon-in-jobs]) .text-muted-foreground, :where([data-timon-in-jobs]).text-muted-foreground {\ncolor: hsl(var(--muted-foreground))\n}\n:where([data-timon-in-jobs]) .text-primary, :where([data-timon-in-jobs]).text-primary {\ncolor: hsl(var(--primary))\n}\n:where([data-timon-in-jobs]) .outline-none, :where([data-timon-in-jobs]).outline-none {\noutline: 2px solid transparent;\noutline-offset: 2px\n}\n:where([data-timon-in-jobs]) .filter, :where([data-timon-in-jobs]).filter {\nfilter: var(--tw-blur) var(--tw-brightness) var(--tw-contrast) var(--tw-grayscale) var(--tw-hue-rotate) var(--tw-invert) var(--tw-saturate) var(--tw-sepia) var(--tw-drop-shadow)\n}\n:where([data-timon-in-jobs]) .transition-\\[width\\], :where([data-timon-in-jobs]).transition-\\[width\\] {\ntransition-property: width;\ntransition-timing-function: cubic-bezier(0.4, 0, 0.2, 1);\ntransition-duration: 150ms\n}\n:where([data-timon-in-jobs]) .transition-colors, :where([data-timon-in-jobs]).transition-colors {\ntransition-property: color, background-color, border-color, text-decoration-color, fill, stroke;\ntransition-timing-function: cubic-bezier(0.4, 0, 0.2, 1);\ntransition-duration: 150ms\n}\n@keyframes enter {\nfrom {\nopacity: var(--tw-enter-opacity, 1);\ntransform: translate3d(var(--tw-enter-translate-x, 0), var(--tw-enter-translate-y, 0), 0) scale3d(var(--tw-enter-scale, 1), var(--tw-enter-scale, 1), var(--tw-enter-scale, 1)) rotate(var(--tw-enter-rotate, 0))\n}\n}\n@keyframes exit {\nto {\nopacity: var(--tw-exit-opacity, 1);\ntransform: translate3d(var(--tw-exit-translate-x, 0), var(--tw-exit-translate-y, 0), 0) scale3d(var(--tw-exit-scale, 1), var(--tw-exit-scale, 1), var(--tw-exit-scale, 1)) rotate(var(--tw-exit-rotate, 0))\n}\n}\n:where([data-timon-in-jobs]) .running, :where([data-timon-in-jobs]).running {\nanimation-play-state: running\n}\n:where([data-timon-in-jobs]) .\\[grid-template-columns\\:repeat\\(auto-fit\\2c minmax\\(min\\(100\\%\\2c 16rem\\)\\2c 1fr\\)\\)\\], :where([data-timon-in-jobs]).\\[grid-template-columns\\:repeat\\(auto-fit\\2c minmax\\(min\\(100\\%\\2c 16rem\\)\\2c 1fr\\)\\)\\] {\ngrid-template-columns: repeat(auto-fit,minmax(min(100%, 16rem),1fr))\n}\n:where([data-timon-in-jobs]) .\\[grid-template-columns\\:repeat\\(auto-fit\\2c minmax\\(min\\(100\\%\\2c 17rem\\)\\2c 1fr\\)\\)\\], :where([data-timon-in-jobs]).\\[grid-template-columns\\:repeat\\(auto-fit\\2c minmax\\(min\\(100\\%\\2c 17rem\\)\\2c 1fr\\)\\)\\] {\ngrid-template-columns: repeat(auto-fit,minmax(min(100%, 17rem),1fr))\n}\n:where([data-timon-in-jobs]) .\\[overflow-wrap\\:anywhere\\], :where([data-timon-in-jobs]).\\[overflow-wrap\\:anywhere\\] {\noverflow-wrap: anywhere\n}\n:where([data-timon-in-jobs]) .empty\\:hidden:empty, :where([data-timon-in-jobs]).empty\\:hidden:empty {\ndisplay: none\n}\n:where([data-timon-in-jobs]) .hover\\:bg-foreground\\/\\[0\\.06\\]:hover, :where([data-timon-in-jobs]).hover\\:bg-foreground\\/\\[0\\.06\\]:hover {\nbackground-color: hsl(var(--foreground) / 0.06)\n}\n:where([data-timon-in-jobs]) .hover\\:bg-primary\\/15:hover, :where([data-timon-in-jobs]).hover\\:bg-primary\\/15:hover {\nbackground-color: hsl(var(--primary) / 0.15)\n}\n:where([data-timon-in-jobs]) .focus-visible\\:ring-2:focus-visible, :where([data-timon-in-jobs]).focus-visible\\:ring-2:focus-visible {\n--tw-ring-offset-shadow: var(--tw-ring-inset) 0 0 0 var(--tw-ring-offset-width) var(--tw-ring-offset-color);\n--tw-ring-shadow: var(--tw-ring-inset) 0 0 0 calc(2px + var(--tw-ring-offset-width)) var(--tw-ring-color);\nbox-shadow: var(--tw-ring-offset-shadow), var(--tw-ring-shadow), var(--tw-shadow, 0 0 #0000)\n}\n:where([data-timon-in-jobs]) .focus-visible\\:ring-ring:focus-visible, :where([data-timon-in-jobs]).focus-visible\\:ring-ring:focus-visible {\n--tw-ring-color: hsl(var(--ring))\n}\n@media (pointer:coarse) {\n:is([data-timon-in-jobs]) .\\[\\@media_\\(pointer\\:coarse\\)\\]\\:min-h-11, :is([data-timon-in-jobs]).\\[\\@media_\\(pointer\\:coarse\\)\\]\\:min-h-11 {\nmin-height: 2.75rem\n}\n:is([data-timon-in-jobs]) .\\[\\@media_\\(pointer\\:coarse\\)\\]\\:py-2\\.5, :is([data-timon-in-jobs]).\\[\\@media_\\(pointer\\:coarse\\)\\]\\:py-2\\.5 {\npadding-top: 0.625rem;\npadding-bottom: 0.625rem\n}\n}";

// src/strings.ts
import { createTranslator } from "@timon/ui";

// locales/de.json
var de_default = {
  widget: {
    title: "Vorhaben",
    description: "Ihre laufenden Ziele in allen Projekten: Fortschritt, nächster Schritt und was auf Sie wartet."
  }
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
    unlinked: "Outside workstreams",
    finished: "Finished this week"
  },
  empty: {
    turn: "No decision to make.",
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
    mission: "Conversation",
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
  loading: "Loading…",
  retry: "Try again",
  unreachable: "Timon does not answer."
};

// locales/es.json
var es_default = {
  widget: {
    title: "Líneas de trabajo",
    description: "Tus objetivos en curso en todos los proyectos: progreso, próximo paso y lo que te espera."
  }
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
    unlinked: "Hors chantier",
    finished: "Fini cette semaine"
  },
  empty: {
    turn: "Aucune décision à prendre.",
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
    mission: "Conversation",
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
  loading: "Chargement…",
  retry: "Réessayer",
  unreachable: "Timon ne répond pas."
};

// locales/it.json
var it_default = {
  widget: {
    title: "Filoni di lavoro",
    description: "I tuoi obiettivi in corso in tutti i progetti: avanzamento, prossimo passo e ciò che ti attende."
  }
};

// locales/ja.json
var ja_default = {
  widget: {
    title: "ワークストリーム",
    description: "全プロジェクトで進行中の目標：進捗、次のステップ、あなたの対応待ちの項目。"
  }
};

// locales/ko.json
var ko_default = {
  widget: {
    title: "워크스트림",
    description: "모든 프로젝트의 진행 중인 목표: 진행률, 다음 단계, 내 처리를 기다리는 항목."
  }
};

// locales/nl.json
var nl_default = {
  widget: {
    title: "Werkstromen",
    description: "Je lopende doelen in alle projecten: voortgang, volgende stap en wat op jou wacht."
  }
};

// locales/pl.json
var pl_default = {
  widget: {
    title: "Strumienie pracy",
    description: "Twoje bieżące cele we wszystkich projektach: postęp, następny krok i to, co czeka na Ciebie."
  }
};

// locales/pt-BR.json
var pt_BR_default = {
  widget: {
    title: "Frentes de trabalho",
    description: "Seus objetivos em andamento em todos os projetos: progresso, próximo passo e o que espera por você."
  }
};

// locales/zh-CN.json
var zh_CN_default = {
  widget: {
    title: "工作流线",
    description: "所有项目中正在推进的目标：进度、下一步以及等待你处理的事项。"
  }
};

// src/strings.ts
var t = createTranslator({ de: de_default, en: en_default, es: es_default, fr: fr_default, it: it_default, ja: ja_default, ko: ko_default, nl: nl_default, pl: pl_default, "pt-BR": pt_BR_default, "zh-CN": zh_CN_default });

// src/workstreams/widget.tsx
import { createElement as createElement4, Fragment as Fragment2, useCallback as useCallback2, useEffect as useEffect2, useMemo, useRef, useState as useState2 } from "react";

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

// ../../app/node_modules/lucide-react/dist/esm/icons/circle-dot.js
var CircleDot = createLucideIcon("CircleDot", [
  ["circle", { cx: "12", cy: "12", r: "10", key: "1mglay" }],
  ["circle", { cx: "12", cy: "12", r: "1", key: "41hilf" }]
]);

// ../../app/node_modules/lucide-react/dist/esm/icons/circle.js
var Circle = createLucideIcon("Circle", [
  ["circle", { cx: "12", cy: "12", r: "10", key: "1mglay" }]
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
import { ChatLink as ChatLink2, useProjects, WIDGET_SELECT } from "@timon/system";
import { apiErrorMessage as apiErrorMessage2, Button as Button2, cn as cn2, formatDate, formatPercent, Tile, useTodoOpener, useWidgetAttention } from "@timon/ui";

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
    // What is over, or a conversation left there, asks for nothing here.
    unlinked: unlinked.filter((work) => work.state === "working" || work.state === "blocked"),
    finished: workstreams.filter((item) => item.state === "delivered")
  };
}
function sourceHref(source) {
  const separator = source.indexOf(":");
  const param = source.slice(0, separator) === "task" ? "task" : "mission";
  return `/chat?${param}=${encodeURIComponent(source.slice(separator + 1))}`;
}

// src/workstreams/widget.tsx
var REFRESH_MS = 6e4;
var BURST_MS = 3e3;
var WORK_EVENTS = ["task_done", "task_blocked", "notifications_changed"];
var LINE2 = "flex w-full min-w-0 items-center gap-3 rounded-md px-3 py-2 text-left outline-none transition-colors hover:bg-foreground/[0.06] focus-visible:ring-2 focus-visible:ring-ring [@media_(pointer:coarse)]:min-h-11";
function useOverview(ctx) {
  const [overview, setOverview] = useState2(null);
  const [error, setError] = useState2(null);
  const [revision, setRevision] = useState2(0);
  const latest = useRef(0);
  const reload = useCallback2(async () => {
    const read = ++latest.current;
    let failure;
    try {
      const response = await ctx.api("workstreams");
      const body = await response.json().catch(() => null);
      if (read !== latest.current) return;
      if (response.ok && body) {
        setOverview(body);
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
  useEffect2(() => {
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
      ...WORK_EVENTS.map((kind) => ctx.events.subscribe(kind, soon))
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
function Section({ title, children }) {
  return /* @__PURE__ */ createElement4("section", { className: "min-w-0 space-y-1" }, /* @__PURE__ */ createElement4("h3", { className: "px-3 text-xs font-medium text-muted-foreground" }, title), children);
}
function TurnLine({ turn, onOpen }) {
  const { target } = turn;
  const content = /* @__PURE__ */ createElement4(Fragment2, null, /* @__PURE__ */ createElement4("span", { className: "min-w-0 flex-1" }, /* @__PURE__ */ createElement4("span", { className: "line-clamp-2 text-[13px] font-medium [overflow-wrap:anywhere]" }, turn.title), /* @__PURE__ */ createElement4("span", { className: "block truncate text-xs text-muted-foreground" }, t(`turn.${turn.kind}`), turn.workstream && ` · ${turn.workstream}`)), /* @__PURE__ */ createElement4(ChevronRight, { className: "size-4 shrink-0 text-muted-foreground", "aria-hidden": true }));
  const className = cn2(LINE2, "bg-primary/10 hover:bg-primary/15");
  if ("source" in target) return /* @__PURE__ */ createElement4(ChatLink2, { href: sourceHref(target.source), className }, content);
  return /* @__PURE__ */ createElement4("button", { type: "button", className, onClick: () => onOpen(target.workstreamId) }, content);
}
function NextStep({ item }) {
  const blocker = item.activity.blockers[0];
  if (blocker) {
    return /* @__PURE__ */ createElement4("span", { className: "flex min-w-0 items-start gap-1.5 text-xs text-destructive" }, /* @__PURE__ */ createElement4(CircleAlert, { className: "mt-0.5 size-3.5 shrink-0", "aria-hidden": true }), /* @__PURE__ */ createElement4("span", { className: "line-clamp-2 min-w-0 [overflow-wrap:anywhere]" }, t("next.blocked", { reason: blocker.reason || blocker.title })));
  }
  if (item.waitingOn) {
    return /* @__PURE__ */ createElement4("span", { className: "flex min-w-0 items-start gap-1.5 text-xs text-muted-foreground" }, /* @__PURE__ */ createElement4(Hourglass, { className: "mt-0.5 size-3.5 shrink-0", "aria-hidden": true }), /* @__PURE__ */ createElement4("span", { className: "line-clamp-2 min-w-0 [overflow-wrap:anywhere]" }, t("next.waitingOn", { what: item.waitingOn })));
  }
  return item.nextAction && /* @__PURE__ */ createElement4("span", { className: "line-clamp-2 text-xs text-muted-foreground [overflow-wrap:anywhere]" }, item.nextAction);
}
function Progress({ item }) {
  const { percent, validated, total } = item.progress;
  if (total === 0) return /* @__PURE__ */ createElement4("span", { className: "min-w-0 grow basis-52 text-xs text-muted-foreground" }, t("progress.none"));
  return /* @__PURE__ */ createElement4("span", { className: "min-w-0 grow basis-52 space-y-1.5" }, /* @__PURE__ */ createElement4("span", { className: "flex items-baseline justify-between gap-3 text-xs tabular-nums" }, /* @__PURE__ */ createElement4("span", { className: "font-medium" }, formatPercent(percent / 100)), /* @__PURE__ */ createElement4("span", { className: "text-muted-foreground" }, t("progress.milestones", { validated, total }))), /* @__PURE__ */ createElement4("span", { className: "block h-1.5 overflow-hidden rounded-full bg-foreground/[0.08]", "aria-hidden": true }, /* @__PURE__ */ createElement4("span", { className: "block h-full rounded-full bg-primary transition-[width]", style: { width: `${percent}%` } })));
}
function Foldable({ open, onToggle, detail, className, children }) {
  const line = useRef(null);
  useEffect2(() => {
    if (open) line.current?.scrollIntoView({ block: "nearest" });
  }, [open]);
  return /* @__PURE__ */ createElement4("li", { ref: line, className: cn2("rounded-md", open && "bg-foreground/[0.04]") }, /* @__PURE__ */ createElement4("button", { type: "button", "aria-expanded": open, onClick: onToggle, className: cn2(LINE2, className) }, children), open && detail);
}
function UnlinkedLine({ work }) {
  const state = work.state === "blocked" ? "blocked" : "working";
  return /* @__PURE__ */ createElement4("li", null, /* @__PURE__ */ createElement4(ChatLink2, { href: sourceHref(work.id), className: LINE2 }, /* @__PURE__ */ createElement4("span", { className: "min-w-0 flex-1 truncate text-xs", title: work.title }, work.title), /* @__PURE__ */ createElement4("span", { className: cn2("shrink-0 text-[11px]", state === "blocked" ? STATE_TEXT.blocked : "text-muted-foreground") }, t(`state.${state}`))));
}
function workstreamsWidget(ctx) {
  return function WorkstreamsWidget({ handle, className }) {
    const { overview, error, revision, reload } = useOverview(ctx);
    const [project, setProject] = useState2(null);
    const [openId, setOpenId] = useState2(null);
    const known = useProjects();
    const { openTodo, todoModal } = useTodoOpener();
    const projectName = (slug) => known.find((item) => item.slug === slug)?.name || slug;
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
      detail: /* @__PURE__ */ createElement4(Detail, { ctx, id: item.id, revision, onChanged: changed, onOpenTodo: openTodo })
    });
    const short = (item, aside) => /* @__PURE__ */ createElement4(Foldable, { key: item.id, ...foldable(item) }, /* @__PURE__ */ createElement4("span", { className: "min-w-0 flex-1 truncate text-xs", title: item.title }, item.title), aside && /* @__PURE__ */ createElement4("span", { className: "max-w-[40%] shrink-0 truncate text-[11px] tabular-nums text-muted-foreground" }, aside));
    const filter = projects.length > 1 || project ? /* @__PURE__ */ createElement4(
      "select",
      {
        value: project ?? "",
        "aria-label": t("filter.label"),
        title: t("filter.label"),
        onChange: (event) => setProject(event.target.value || null),
        className: cn2(WIDGET_SELECT, "max-w-[10rem]")
      },
      /* @__PURE__ */ createElement4("option", { value: "" }, t("filter.all")),
      projects.map((slug) => /* @__PURE__ */ createElement4("option", { key: slug, value: slug }, projectName(slug)))
    ) : null;
    return /* @__PURE__ */ createElement4(Tile, { title: t("widget.title"), actions: /* @__PURE__ */ createElement4(Fragment2, null, filter, handle), className: cn2(className, "border-0"), bodyClassName: "gap-6 px-2 pb-4 pt-2" }, error && /* @__PURE__ */ createElement4("div", { role: "alert", className: "flex flex-wrap items-center gap-3 px-3 text-xs text-muted-foreground" }, /* @__PURE__ */ createElement4("span", { className: "min-w-0 flex-1" }, error), /* @__PURE__ */ createElement4(Button2, { size: "sm", variant: "flat", onClick: changed }, t("retry"))), !overview && !error && /* @__PURE__ */ createElement4("p", { role: "status", className: "px-3 text-xs text-muted-foreground" }, t("loading")), sections && /* @__PURE__ */ createElement4(Fragment2, null, /* @__PURE__ */ createElement4(Section, { title: t("section.turn") }, sections.turns.length > 0 ? /* @__PURE__ */ createElement4("ul", { className: "space-y-1" }, sections.turns.map((turn) => /* @__PURE__ */ createElement4("li", { key: turn.key }, /* @__PURE__ */ createElement4(TurnLine, { turn, onOpen: setOpenId })))) : /* @__PURE__ */ createElement4("p", { className: "px-3 text-xs text-muted-foreground" }, t("empty.turn"))), /* @__PURE__ */ createElement4(Section, { title: t("section.active") }, sections.active.length > 0 ? /* @__PURE__ */ createElement4("ul", { className: "space-y-1" }, sections.active.map((item) => /* @__PURE__ */ createElement4(Foldable, { key: item.id, ...foldable(item), className: "flex-wrap gap-x-6 gap-y-2 py-2.5" }, /* @__PURE__ */ createElement4("span", { className: "min-w-0 grow-[3] basis-60 space-y-0.5" }, /* @__PURE__ */ createElement4("span", { className: "flex min-w-0 items-baseline gap-2" }, /* @__PURE__ */ createElement4("span", { className: "line-clamp-2 min-w-0 text-[13px] font-medium [overflow-wrap:anywhere]", title: item.title }, item.title), item.project && !project && /* @__PURE__ */ createElement4("span", { className: "max-w-[40%] shrink-0 truncate text-[11px] text-muted-foreground" }, projectName(item.project))), /* @__PURE__ */ createElement4(NextStep, { item })), /* @__PURE__ */ createElement4(Progress, { item })))) : /* @__PURE__ */ createElement4("p", { className: "px-3 text-xs text-muted-foreground" }, t("empty.active"))), /* @__PURE__ */ createElement4("div", { className: "grid items-start gap-6 empty:hidden [grid-template-columns:repeat(auto-fit,minmax(min(100%,17rem),1fr))]" }, sections.queued.length > 0 && /* @__PURE__ */ createElement4(Section, { title: t("section.queued") }, /* @__PURE__ */ createElement4("ul", null, sections.queued.map((item) => short(item, item.project && !project ? projectName(item.project) : null)))), sections.unlinked.length > 0 && /* @__PURE__ */ createElement4(Section, { title: t("section.unlinked") }, /* @__PURE__ */ createElement4("ul", null, sections.unlinked.map((work) => /* @__PURE__ */ createElement4(UnlinkedLine, { key: work.id, work })))), sections.finished.length > 0 && /* @__PURE__ */ createElement4(Section, { title: t("section.finished") }, /* @__PURE__ */ createElement4("ul", null, sections.finished.map((item) => short(item, item.closedAt ? formatDate(item.closedAt, { day: "numeric", month: "short" }) : null)))))), todoModal);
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
