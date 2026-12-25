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

// ../../app/node_modules/lucide-react/dist/esm/icons/archive.js
var Archive = createLucideIcon("Archive", [
  ["rect", { width: "20", height: "5", x: "2", y: "3", rx: "1", key: "1wp1u1" }],
  ["path", { d: "M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8", key: "1s80jp" }],
  ["path", { d: "M10 12h4", key: "a56b0p" }]
]);

// ../../app/node_modules/lucide-react/dist/esm/icons/eye-off.js
var EyeOff = createLucideIcon("EyeOff", [
  [
    "path",
    {
      d: "M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49",
      key: "ct8e1f"
    }
  ],
  ["path", { d: "M14.084 14.158a3 3 0 0 1-4.242-4.242", key: "151rxh" }],
  [
    "path",
    {
      d: "M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143",
      key: "13bj9a"
    }
  ],
  ["path", { d: "m2 2 20 20", key: "1ooewy" }]
]);

// ../../app/node_modules/lucide-react/dist/esm/icons/folder-kanban.js
var FolderKanban = createLucideIcon("FolderKanban", [
  [
    "path",
    {
      d: "M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.93a2 2 0 0 1-1.66-.9l-.82-1.2A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13c0 1.1.9 2 2 2Z",
      key: "1fr9dc"
    }
  ],
  ["path", { d: "M8 10v4", key: "tgpxqk" }],
  ["path", { d: "M12 10v2", key: "hh53o1" }],
  ["path", { d: "M16 10v6", key: "1d6xys" }]
]);

// ../../app/node_modules/lucide-react/dist/esm/icons/search.js
var Search = createLucideIcon("Search", [
  ["circle", { cx: "11", cy: "11", r: "8", key: "4ej97u" }],
  ["path", { d: "m21 21-4.3-4.3", key: "1qie3q" }]
]);

// ../../app/node_modules/lucide-react/dist/esm/icons/activity.js
var Activity = createLucideIcon("Activity", [
  [
    "path",
    {
      d: "M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2",
      key: "169zse"
    }
  ]
]);

// ../../app/node_modules/lucide-react/dist/esm/icons/check.js
var Check = createLucideIcon("Check", [["path", { d: "M20 6 9 17l-5-5", key: "1gmf2c" }]]);

// ../../app/node_modules/lucide-react/dist/esm/icons/chevron-down.js
var ChevronDown = createLucideIcon("ChevronDown", [
  ["path", { d: "m6 9 6 6 6-6", key: "qrunsl" }]
]);

// ../../app/node_modules/lucide-react/dist/esm/icons/chevron-up.js
var ChevronUp = createLucideIcon("ChevronUp", [["path", { d: "m18 15-6-6-6 6", key: "153udz" }]]);

// ../../app/node_modules/lucide-react/dist/esm/icons/circle-alert.js
var CircleAlert = createLucideIcon("CircleAlert", [
  ["circle", { cx: "12", cy: "12", r: "10", key: "1mglay" }],
  ["line", { x1: "12", x2: "12", y1: "8", y2: "12", key: "1pkeuh" }],
  ["line", { x1: "12", x2: "12.01", y1: "16", y2: "16", key: "4dfq90" }]
]);

// ../../app/node_modules/lucide-react/dist/esm/icons/ellipsis.js
var Ellipsis = createLucideIcon("Ellipsis", [
  ["circle", { cx: "12", cy: "12", r: "1", key: "41hilf" }],
  ["circle", { cx: "19", cy: "12", r: "1", key: "1wjl8i" }],
  ["circle", { cx: "5", cy: "12", r: "1", key: "1pcz8c" }]
]);

// ../../app/node_modules/lucide-react/dist/esm/icons/eye.js
var Eye = createLucideIcon("Eye", [
  [
    "path",
    {
      d: "M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0",
      key: "1nclc0"
    }
  ],
  ["circle", { cx: "12", cy: "12", r: "3", key: "1v7zrd" }]
]);

// ../../app/node_modules/lucide-react/dist/esm/icons/layers.js
var Layers = createLucideIcon("Layers", [
  [
    "path",
    {
      d: "m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z",
      key: "8b97xw"
    }
  ],
  ["path", { d: "m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65", key: "dd6zsq" }],
  ["path", { d: "m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65", key: "ep9fru" }]
]);

// ../../app/node_modules/lucide-react/dist/esm/icons/layout-grid.js
var LayoutGrid = createLucideIcon("LayoutGrid", [
  ["rect", { width: "7", height: "7", x: "3", y: "3", rx: "1", key: "1g98yp" }],
  ["rect", { width: "7", height: "7", x: "14", y: "3", rx: "1", key: "6d4xhi" }],
  ["rect", { width: "7", height: "7", x: "14", y: "14", rx: "1", key: "nxv5o0" }],
  ["rect", { width: "7", height: "7", x: "3", y: "14", rx: "1", key: "1bb6yr" }]
]);

// ../../app/node_modules/lucide-react/dist/esm/icons/list-filter.js
var ListFilter = createLucideIcon("ListFilter", [
  ["path", { d: "M3 6h18", key: "d0wm0j" }],
  ["path", { d: "M7 12h10", key: "b7w52i" }],
  ["path", { d: "M10 18h4", key: "1ulq68" }]
]);

// ../../app/node_modules/lucide-react/dist/esm/icons/list.js
var List = createLucideIcon("List", [
  ["path", { d: "M3 12h.01", key: "nlz23k" }],
  ["path", { d: "M3 18h.01", key: "1tta3j" }],
  ["path", { d: "M3 6h.01", key: "1rqtza" }],
  ["path", { d: "M8 12h13", key: "1za7za" }],
  ["path", { d: "M8 18h13", key: "1lx6n3" }],
  ["path", { d: "M8 6h13", key: "ik3vkj" }]
]);

// ../../app/node_modules/lucide-react/dist/esm/icons/loader-circle.js
var LoaderCircle = createLucideIcon("LoaderCircle", [
  ["path", { d: "M21 12a9 9 0 1 1-6.219-8.56", key: "13zald" }]
]);

// ../../app/node_modules/lucide-react/dist/esm/icons/message-square.js
var MessageSquare = createLucideIcon("MessageSquare", [
  ["path", { d: "M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z", key: "1lielz" }]
]);

// ../../app/node_modules/lucide-react/dist/esm/icons/pencil.js
var Pencil = createLucideIcon("Pencil", [
  [
    "path",
    {
      d: "M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z",
      key: "1a8usu"
    }
  ],
  ["path", { d: "m15 5 4 4", key: "1mk7zo" }]
]);

// ../../app/node_modules/lucide-react/dist/esm/icons/square-terminal.js
var SquareTerminal = createLucideIcon("SquareTerminal", [
  ["path", { d: "m7 11 2-2-2-2", key: "1lz0vl" }],
  ["path", { d: "M11 13h4", key: "1p7l4v" }],
  ["rect", { width: "18", height: "18", x: "3", y: "3", rx: "2", ry: "2", key: "1m3agn" }]
]);

// ../../app/node_modules/lucide-react/dist/esm/icons/trash-2.js
var Trash2 = createLucideIcon("Trash2", [
  ["path", { d: "M3 6h18", key: "d0wm0j" }],
  ["path", { d: "M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6", key: "4alrt4" }],
  ["path", { d: "M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2", key: "v07s0e" }],
  ["line", { x1: "10", x2: "10", y1: "11", y2: "17", key: "1uufr5" }],
  ["line", { x1: "14", x2: "14", y1: "11", y2: "17", key: "xtxkd" }]
]);

// ../../app/node_modules/lucide-react/dist/esm/icons/x.js
var X = createLucideIcon("X", [
  ["path", { d: "M18 6 6 18", key: "1bl5f8" }],
  ["path", { d: "m6 6 12 12", key: "d8bk6v" }]
]);

// src/strings.ts
import { createTranslator } from "@timon/ui";

// locales/de.json
var de_default = {
  agentsGrid: {
    archivedProjects: "archived · {count}",
    band: {
      bulk: {
        done: "{count, plural, one {# project done} other {# projects done}}",
        doneWithFailures: "{done} done · {failed} failed",
        oneByOne: "Confirmed on each project",
        running: "{done}/{total}…"
      },
      filter: "Show only: {label}",
      filterBar: "Active filter",
      layout: {
        cards: "Cards",
        label: "Layout",
        list: "List"
      },
      showAll: "Show all",
      showing: "{count, plural, one {# project shown} other {# projects shown}}",
      signals: {
        hide: "Hide the indications (git, containers…)",
        label: "Indications",
        show: "Show the indications (git, containers…)"
      },
      sort: {
        activity: "Activity",
        current: "Sort: {mode}",
        label: "Sort",
        name: "Name",
        urgency: "Urgency"
      },
      title: "To do"
    },
    card: {
      actions: "Actions for {name}",
      agentTip: "{name} · {role}",
      archived: "Archived",
      atWork: "{count, plural, one {# agent at work} other {# agents at work}}",
      decideCommands: "Decide the waiting commands with {name}",
      decideCommandsHere: "Open the project to see the waiting commands",
      edit: "Edit the project",
      hidden: "Hidden from the grid",
      moreAgents: "{count, plural, one {# more agent} other {# more agents}}",
      open: "Open {name}",
      openTerminal: "Open a terminal in its folder",
      terminalRefused: "No terminal can open on this page."
    },
    filterProject: "Projekt filtern…",
    hiddenProjects: "ausgeblendet · {count}",
    hideArchivedProjects: "Hide archived projects again",
    hideHiddenProjects: "Zurückgestellte Projekte wieder ausblenden",
    hideProject: "Dieses Projekt im Raster ausblenden",
    loading: "Wird geladen…",
    noMatchingProject: "Kein Projekt entspricht dem Filter.",
    openAgent: "{name} öffnen",
    showArchivedProjects: "Show archived projects",
    showHiddenProjects: "Ausgeblendete Projekte anzeigen",
    showProject: "Dieses Projekt anzeigen",
    workspaceBar: {
      all: "All",
      label: "Workspaces"
    }
  },
  agentsPage: {
    actionFailed: "Die Änderung konnte nicht angewendet werden: {error}",
    confirmApply: "Confirm",
    confirmNoPole: "kein Arbeitsbereich",
    removedProject: "Projekt {project} ist in keinem Arbeitsbereich mehr",
    undo: "Rückgängig",
    undone: "Änderung rückgängig gemacht"
  },
  agentsViews: {
    projects: "Projekte",
    workspaceActions: "Actions for {name}"
  },
  confirmDialog: {
    delete: "Löschen"
  },
  nav: {
    projects: "Projekte"
  },
  projectSections: {
    asleepSince: "No activity for more than 30 days",
    collapse: "Collapse",
    counts: "{projects, plural, one {# project} other {# projects}} · {agents, plural, one {# agent} other {# agents}}",
    curve: "{count, plural, one {# mission} other {# missions}} over the last 7 days",
    edit: "Edit",
    empty: "No project yet.",
    emptyDrop: "No project yet. Drop a project card here to move it into this workspace.",
    expand: "Expand",
    fold: "Fold {count, plural, one {# sleeping project} other {# sleeping projects}}",
    lead: "Lead: {name}",
    show: "Show {count, plural, one {# sleeping project} other {# sleeping projects}}",
    unsorted: "To sort",
    working: "{count, number} at work"
  }
};

// locales/en.json
var en_default = {
  agentsGrid: {
    archivedProjects: "archived · {count}",
    band: {
      bulk: {
        done: "{count, plural, one {# project done} other {# projects done}}",
        doneWithFailures: "{done} done · {failed} failed",
        oneByOne: "Confirmed on each project",
        running: "{done}/{total}…"
      },
      filter: "Show only: {label}",
      filterBar: "Active filter",
      layout: {
        cards: "Cards",
        label: "Layout",
        list: "List"
      },
      showAll: "Show all",
      showing: "{count, plural, one {# project shown} other {# projects shown}}",
      signals: {
        hide: "Hide the indications (git, containers…)",
        label: "Indications",
        show: "Show the indications (git, containers…)"
      },
      sort: {
        activity: "Activity",
        current: "Sort: {mode}",
        label: "Sort",
        name: "Name",
        urgency: "Urgency"
      },
      title: "To do"
    },
    card: {
      actions: "Actions for {name}",
      agentTip: "{name} · {role}",
      archived: "Archived",
      atWork: "{count, plural, one {# agent at work} other {# agents at work}}",
      decideCommands: "Decide the waiting commands with {name}",
      decideCommandsHere: "Open the project to see the waiting commands",
      edit: "Edit the project",
      hidden: "Hidden from the grid",
      moreAgents: "{count, plural, one {# more agent} other {# more agents}}",
      open: "Open {name}",
      openTerminal: "Open a terminal in its folder",
      terminalRefused: "No terminal can open on this page."
    },
    filterProject: "Filter a project…",
    hiddenProjects: "hidden · {count}",
    hideArchivedProjects: "Hide archived projects again",
    hideHiddenProjects: "Hide the set-aside projects again",
    hideProject: "Hide this project from the grid",
    loading: "Loading…",
    noMatchingProject: "No project matches the filter.",
    openAgent: "Open {name}",
    showArchivedProjects: "Show archived projects",
    showHiddenProjects: "Show hidden projects",
    showProject: "Show this project",
    workspaceBar: {
      all: "All",
      label: "Workspaces"
    }
  },
  agentsPage: {
    actionFailed: "Could not apply the change: {error}",
    confirmApply: "Confirm",
    confirmNoPole: "no workspace",
    removedProject: "Project {project} is no longer in a workspace",
    undo: "Undo",
    undone: "Change undone"
  },
  agentsViews: {
    projects: "Projects",
    workspaceActions: "Actions for {name}"
  },
  confirmDialog: {
    delete: "Delete"
  },
  nav: {
    projects: "Projects"
  },
  projectSections: {
    asleepSince: "No activity for more than 30 days",
    collapse: "Collapse",
    counts: "{projects, plural, one {# project} other {# projects}} · {agents, plural, one {# agent} other {# agents}}",
    curve: "{count, plural, one {# mission} other {# missions}} over the last 7 days",
    edit: "Edit",
    empty: "No project yet.",
    emptyDrop: "No project yet. Drop a project card here to move it into this workspace.",
    expand: "Expand",
    fold: "Fold {count, plural, one {# sleeping project} other {# sleeping projects}}",
    lead: "Lead: {name}",
    show: "Show {count, plural, one {# sleeping project} other {# sleeping projects}}",
    unsorted: "To sort",
    working: "{count, number} at work"
  }
};

// locales/es.json
var es_default = {
  agentsGrid: {
    archivedProjects: "archived · {count}",
    band: {
      bulk: {
        done: "{count, plural, one {# project done} other {# projects done}}",
        doneWithFailures: "{done} done · {failed} failed",
        oneByOne: "Confirmed on each project",
        running: "{done}/{total}…"
      },
      filter: "Show only: {label}",
      filterBar: "Active filter",
      layout: {
        cards: "Cards",
        label: "Layout",
        list: "List"
      },
      showAll: "Show all",
      showing: "{count, plural, one {# project shown} other {# projects shown}}",
      signals: {
        hide: "Hide the indications (git, containers…)",
        label: "Indications",
        show: "Show the indications (git, containers…)"
      },
      sort: {
        activity: "Activity",
        current: "Sort: {mode}",
        label: "Sort",
        name: "Name",
        urgency: "Urgency"
      },
      title: "To do"
    },
    card: {
      actions: "Actions for {name}",
      agentTip: "{name} · {role}",
      archived: "Archived",
      atWork: "{count, plural, one {# agent at work} other {# agents at work}}",
      decideCommands: "Decide the waiting commands with {name}",
      decideCommandsHere: "Open the project to see the waiting commands",
      edit: "Edit the project",
      hidden: "Hidden from the grid",
      moreAgents: "{count, plural, one {# more agent} other {# more agents}}",
      open: "Open {name}",
      openTerminal: "Open a terminal in its folder",
      terminalRefused: "No terminal can open on this page."
    },
    filterProject: "Filtrar un proyecto…",
    hiddenProjects: "ocultos · {count}",
    hideArchivedProjects: "Hide archived projects again",
    hideHiddenProjects: "Volver a ocultar los proyectos apartados",
    hideProject: "Ocultar este proyecto de la cuadrícula",
    loading: "Cargando…",
    noMatchingProject: "Ningún proyecto coincide con el filtro.",
    openAgent: "Abrir {name}",
    showArchivedProjects: "Show archived projects",
    showHiddenProjects: "Mostrar proyectos ocultos",
    showProject: "Mostrar este proyecto",
    workspaceBar: {
      all: "All",
      label: "Workspaces"
    }
  },
  agentsPage: {
    actionFailed: "No se pudo aplicar el cambio: {error}",
    confirmApply: "Confirm",
    confirmNoPole: "sin espacio de trabajo",
    removedProject: "El proyecto {project} ya no está en ningún espacio de trabajo",
    undo: "Deshacer",
    undone: "Cambio deshecho"
  },
  agentsViews: {
    projects: "Proyectos",
    workspaceActions: "Actions for {name}"
  },
  confirmDialog: {
    delete: "Eliminar"
  },
  nav: {
    projects: "Proyectos"
  },
  projectSections: {
    asleepSince: "No activity for more than 30 days",
    collapse: "Collapse",
    counts: "{projects, plural, one {# project} other {# projects}} · {agents, plural, one {# agent} other {# agents}}",
    curve: "{count, plural, one {# mission} other {# missions}} over the last 7 days",
    edit: "Edit",
    empty: "No project yet.",
    emptyDrop: "No project yet. Drop a project card here to move it into this workspace.",
    expand: "Expand",
    fold: "Fold {count, plural, one {# sleeping project} other {# sleeping projects}}",
    lead: "Lead: {name}",
    show: "Show {count, plural, one {# sleeping project} other {# sleeping projects}}",
    unsorted: "To sort",
    working: "{count, number} at work"
  }
};

// locales/fr.json
var fr_default = {
  agentsGrid: {
    archivedProjects: "archivés · {count}",
    band: {
      bulk: {
        done: "{count, plural, one {# projet traité} other {# projets traités}}",
        doneWithFailures: "{done} traités · {failed} en échec",
        oneByOne: "À confirmer projet par projet",
        running: "{done}/{total}…"
      },
      filter: "N'afficher que : {label}",
      filterBar: "Filtre actif",
      layout: {
        cards: "Cartes",
        label: "Affichage",
        list: "Liste"
      },
      showAll: "Tout afficher",
      showing: "{count, plural, one {# projet affiché} other {# projets affichés}}",
      signals: {
        hide: "Masquer les indications (git, conteneurs…)",
        label: "Indications",
        show: "Afficher les indications (git, conteneurs…)"
      },
      sort: {
        activity: "Activité",
        current: "Tri : {mode}",
        label: "Tri",
        name: "Nom",
        urgency: "Urgence"
      },
      title: "À traiter"
    },
    card: {
      actions: "Actions du projet {name}",
      agentTip: "{name} · {role}",
      archived: "Archivé",
      atWork: "{count, plural, one {# agent au travail} other {# agents au travail}}",
      decideCommands: "Trancher les commandes en attente avec {name}",
      decideCommandsHere: "Ouvrir le projet pour voir les commandes en attente",
      edit: "Modifier le projet",
      hidden: "Masqué de la grille",
      moreAgents: "{count, plural, one {# autre agent} other {# autres agents}}",
      open: "Ouvrir {name}",
      openTerminal: "Ouvrir un terminal dans son dossier",
      terminalRefused: "Aucun terminal ne peut s'ouvrir sur cette page."
    },
    filterProject: "Filtrer un projet…",
    hiddenProjects: "masqués · {count}",
    hideArchivedProjects: "Masquer à nouveau les projets archivés",
    hideHiddenProjects: "Masquer à nouveau les projets mis de côté",
    hideProject: "Masquer ce projet de la grille",
    loading: "Chargement…",
    noMatchingProject: "Aucun projet ne correspond au filtre.",
    openAgent: "Ouvrir {name}",
    showArchivedProjects: "Afficher les projets archivés",
    showHiddenProjects: "Afficher les projets masqués",
    showProject: "Réafficher ce projet",
    workspaceBar: {
      all: "Tous",
      label: "Workspaces"
    }
  },
  agentsPage: {
    actionFailed: "Modification impossible : {error}",
    confirmApply: "Valider",
    confirmNoPole: "sans workspace",
    removedProject: "Le projet {project} n'est plus dans un workspace",
    undo: "Annuler",
    undone: "Modification annulée"
  },
  agentsViews: {
    projects: "Projets",
    workspaceActions: "Actions pour {name}"
  },
  confirmDialog: {
    delete: "Supprimer"
  },
  nav: {
    projects: "Projets"
  },
  projectSections: {
    asleepSince: "Aucune activité depuis plus de 30 jours",
    collapse: "Replier",
    counts: "{projects, plural, one {# projet} other {# projets}} · {agents, plural, one {# agent} other {# agents}}",
    curve: "{count, plural, one {# mission} other {# missions}} sur les 7 derniers jours",
    edit: "Modifier",
    empty: "Aucun projet pour l’instant.",
    emptyDrop: "Aucun projet pour l’instant. Déposez ici la carte d’un projet pour le ranger dans ce workspace.",
    expand: "Déplier",
    fold: "Replier {count, plural, one {# projet endormi} other {# projets endormis}}",
    lead: "Agent principal : {name}",
    show: "Afficher {count, plural, one {# projet endormi} other {# projets endormis}}",
    unsorted: "À ranger",
    working: "{count, number} au travail"
  }
};

// locales/it.json
var it_default = {
  agentsGrid: {
    archivedProjects: "archived · {count}",
    band: {
      bulk: {
        done: "{count, plural, one {# project done} other {# projects done}}",
        doneWithFailures: "{done} done · {failed} failed",
        oneByOne: "Confirmed on each project",
        running: "{done}/{total}…"
      },
      filter: "Show only: {label}",
      filterBar: "Active filter",
      layout: {
        cards: "Cards",
        label: "Layout",
        list: "List"
      },
      showAll: "Show all",
      showing: "{count, plural, one {# project shown} other {# projects shown}}",
      signals: {
        hide: "Hide the indications (git, containers…)",
        label: "Indications",
        show: "Show the indications (git, containers…)"
      },
      sort: {
        activity: "Activity",
        current: "Sort: {mode}",
        label: "Sort",
        name: "Name",
        urgency: "Urgency"
      },
      title: "To do"
    },
    card: {
      actions: "Actions for {name}",
      agentTip: "{name} · {role}",
      archived: "Archived",
      atWork: "{count, plural, one {# agent at work} other {# agents at work}}",
      decideCommands: "Decide the waiting commands with {name}",
      decideCommandsHere: "Open the project to see the waiting commands",
      edit: "Edit the project",
      hidden: "Hidden from the grid",
      moreAgents: "{count, plural, one {# more agent} other {# more agents}}",
      open: "Open {name}",
      openTerminal: "Open a terminal in its folder",
      terminalRefused: "No terminal can open on this page."
    },
    filterProject: "Filtra un progetto…",
    hiddenProjects: "nascosti · {count}",
    hideArchivedProjects: "Hide archived projects again",
    hideHiddenProjects: "Nascondi di nuovo i progetti messi da parte",
    hideProject: "Nascondi questo progetto dalla griglia",
    loading: "Caricamento…",
    noMatchingProject: "Nessun progetto corrisponde al filtro.",
    openAgent: "Apri {name}",
    showArchivedProjects: "Show archived projects",
    showHiddenProjects: "Mostra i progetti nascosti",
    showProject: "Mostra questo progetto",
    workspaceBar: {
      all: "All",
      label: "Workspaces"
    }
  },
  agentsPage: {
    actionFailed: "Impossibile applicare la modifica: {error}",
    confirmApply: "Confirm",
    confirmNoPole: "nessuna area di lavoro",
    removedProject: "Il progetto {project} non è più in un'area di lavoro",
    undo: "Annulla",
    undone: "Modifica annullata"
  },
  agentsViews: {
    projects: "Progetti",
    workspaceActions: "Actions for {name}"
  },
  confirmDialog: {
    delete: "Elimina"
  },
  nav: {
    projects: "Progetti"
  },
  projectSections: {
    asleepSince: "No activity for more than 30 days",
    collapse: "Collapse",
    counts: "{projects, plural, one {# project} other {# projects}} · {agents, plural, one {# agent} other {# agents}}",
    curve: "{count, plural, one {# mission} other {# missions}} over the last 7 days",
    edit: "Edit",
    empty: "No project yet.",
    emptyDrop: "No project yet. Drop a project card here to move it into this workspace.",
    expand: "Expand",
    fold: "Fold {count, plural, one {# sleeping project} other {# sleeping projects}}",
    lead: "Lead: {name}",
    show: "Show {count, plural, one {# sleeping project} other {# sleeping projects}}",
    unsorted: "To sort",
    working: "{count, number} at work"
  }
};

// locales/ja.json
var ja_default = {
  agentsGrid: {
    archivedProjects: "archived · {count}",
    band: {
      bulk: {
        done: "{count, plural, one {# project done} other {# projects done}}",
        doneWithFailures: "{done} done · {failed} failed",
        oneByOne: "Confirmed on each project",
        running: "{done}/{total}…"
      },
      filter: "Show only: {label}",
      filterBar: "Active filter",
      layout: {
        cards: "Cards",
        label: "Layout",
        list: "List"
      },
      showAll: "Show all",
      showing: "{count, plural, one {# project shown} other {# projects shown}}",
      signals: {
        hide: "Hide the indications (git, containers…)",
        label: "Indications",
        show: "Show the indications (git, containers…)"
      },
      sort: {
        activity: "Activity",
        current: "Sort: {mode}",
        label: "Sort",
        name: "Name",
        urgency: "Urgency"
      },
      title: "To do"
    },
    card: {
      actions: "Actions for {name}",
      agentTip: "{name} · {role}",
      archived: "Archived",
      atWork: "{count, plural, one {# agent at work} other {# agents at work}}",
      decideCommands: "Decide the waiting commands with {name}",
      decideCommandsHere: "Open the project to see the waiting commands",
      edit: "Edit the project",
      hidden: "Hidden from the grid",
      moreAgents: "{count, plural, one {# more agent} other {# more agents}}",
      open: "Open {name}",
      openTerminal: "Open a terminal in its folder",
      terminalRefused: "No terminal can open on this page."
    },
    filterProject: "プロジェクトを絞り込む…",
    hiddenProjects: "非表示 · {count}",
    hideArchivedProjects: "Hide archived projects again",
    hideHiddenProjects: "除外したプロジェクトを再び隠す",
    hideProject: "このプロジェクトをグリッドから隠す",
    loading: "読み込み中…",
    noMatchingProject: "条件に一致するプロジェクトはありません。",
    openAgent: "{name} を開く",
    showArchivedProjects: "Show archived projects",
    showHiddenProjects: "非表示のプロジェクトを表示",
    showProject: "このプロジェクトを表示",
    workspaceBar: {
      all: "All",
      label: "Workspaces"
    }
  },
  agentsPage: {
    actionFailed: "変更を適用できませんでした: {error}",
    confirmApply: "Confirm",
    confirmNoPole: "ワークスペースなし",
    removedProject: "プロジェクト {project} はワークスペースから外れました",
    undo: "元に戻す",
    undone: "変更を元に戻しました"
  },
  agentsViews: {
    projects: "プロジェクト",
    workspaceActions: "Actions for {name}"
  },
  confirmDialog: {
    delete: "削除"
  },
  nav: {
    projects: "プロジェクト"
  },
  projectSections: {
    asleepSince: "No activity for more than 30 days",
    collapse: "Collapse",
    counts: "{projects, plural, one {# project} other {# projects}} · {agents, plural, one {# agent} other {# agents}}",
    curve: "{count, plural, one {# mission} other {# missions}} over the last 7 days",
    edit: "Edit",
    empty: "No project yet.",
    emptyDrop: "No project yet. Drop a project card here to move it into this workspace.",
    expand: "Expand",
    fold: "Fold {count, plural, one {# sleeping project} other {# sleeping projects}}",
    lead: "Lead: {name}",
    show: "Show {count, plural, one {# sleeping project} other {# sleeping projects}}",
    unsorted: "To sort",
    working: "{count, number} at work"
  }
};

// locales/ko.json
var ko_default = {
  agentsGrid: {
    archivedProjects: "archived · {count}",
    band: {
      bulk: {
        done: "{count, plural, one {# project done} other {# projects done}}",
        doneWithFailures: "{done} done · {failed} failed",
        oneByOne: "Confirmed on each project",
        running: "{done}/{total}…"
      },
      filter: "Show only: {label}",
      filterBar: "Active filter",
      layout: {
        cards: "Cards",
        label: "Layout",
        list: "List"
      },
      showAll: "Show all",
      showing: "{count, plural, one {# project shown} other {# projects shown}}",
      signals: {
        hide: "Hide the indications (git, containers…)",
        label: "Indications",
        show: "Show the indications (git, containers…)"
      },
      sort: {
        activity: "Activity",
        current: "Sort: {mode}",
        label: "Sort",
        name: "Name",
        urgency: "Urgency"
      },
      title: "To do"
    },
    card: {
      actions: "Actions for {name}",
      agentTip: "{name} · {role}",
      archived: "Archived",
      atWork: "{count, plural, one {# agent at work} other {# agents at work}}",
      decideCommands: "Decide the waiting commands with {name}",
      decideCommandsHere: "Open the project to see the waiting commands",
      edit: "Edit the project",
      hidden: "Hidden from the grid",
      moreAgents: "{count, plural, one {# more agent} other {# more agents}}",
      open: "Open {name}",
      openTerminal: "Open a terminal in its folder",
      terminalRefused: "No terminal can open on this page."
    },
    filterProject: "프로젝트 필터…",
    hiddenProjects: "숨김 · {count}",
    hideArchivedProjects: "Hide archived projects again",
    hideHiddenProjects: "제외한 프로젝트 다시 숨기기",
    hideProject: "그리드에서 이 프로젝트 숨기기",
    loading: "불러오는 중…",
    noMatchingProject: "필터와 일치하는 프로젝트가 없습니다.",
    openAgent: "{name} 열기",
    showArchivedProjects: "Show archived projects",
    showHiddenProjects: "숨긴 프로젝트 표시",
    showProject: "이 프로젝트 표시",
    workspaceBar: {
      all: "All",
      label: "Workspaces"
    }
  },
  agentsPage: {
    actionFailed: "변경을 적용할 수 없습니다: {error}",
    confirmApply: "Confirm",
    confirmNoPole: "워크스페이스 없음",
    removedProject: "프로젝트 {project}은(는) 더 이상 워크스페이스에 속하지 않습니다",
    undo: "실행 취소",
    undone: "변경이 취소되었습니다"
  },
  agentsViews: {
    projects: "프로젝트",
    workspaceActions: "Actions for {name}"
  },
  confirmDialog: {
    delete: "삭제"
  },
  nav: {
    projects: "프로젝트"
  },
  projectSections: {
    asleepSince: "No activity for more than 30 days",
    collapse: "Collapse",
    counts: "{projects, plural, one {# project} other {# projects}} · {agents, plural, one {# agent} other {# agents}}",
    curve: "{count, plural, one {# mission} other {# missions}} over the last 7 days",
    edit: "Edit",
    empty: "No project yet.",
    emptyDrop: "No project yet. Drop a project card here to move it into this workspace.",
    expand: "Expand",
    fold: "Fold {count, plural, one {# sleeping project} other {# sleeping projects}}",
    lead: "Lead: {name}",
    show: "Show {count, plural, one {# sleeping project} other {# sleeping projects}}",
    unsorted: "To sort",
    working: "{count, number} at work"
  }
};

// locales/nl.json
var nl_default = {
  agentsGrid: {
    archivedProjects: "archived · {count}",
    band: {
      bulk: {
        done: "{count, plural, one {# project done} other {# projects done}}",
        doneWithFailures: "{done} done · {failed} failed",
        oneByOne: "Confirmed on each project",
        running: "{done}/{total}…"
      },
      filter: "Show only: {label}",
      filterBar: "Active filter",
      layout: {
        cards: "Cards",
        label: "Layout",
        list: "List"
      },
      showAll: "Show all",
      showing: "{count, plural, one {# project shown} other {# projects shown}}",
      signals: {
        hide: "Hide the indications (git, containers…)",
        label: "Indications",
        show: "Show the indications (git, containers…)"
      },
      sort: {
        activity: "Activity",
        current: "Sort: {mode}",
        label: "Sort",
        name: "Name",
        urgency: "Urgency"
      },
      title: "To do"
    },
    card: {
      actions: "Actions for {name}",
      agentTip: "{name} · {role}",
      archived: "Archived",
      atWork: "{count, plural, one {# agent at work} other {# agents at work}}",
      decideCommands: "Decide the waiting commands with {name}",
      decideCommandsHere: "Open the project to see the waiting commands",
      edit: "Edit the project",
      hidden: "Hidden from the grid",
      moreAgents: "{count, plural, one {# more agent} other {# more agents}}",
      open: "Open {name}",
      openTerminal: "Open a terminal in its folder",
      terminalRefused: "No terminal can open on this page."
    },
    filterProject: "Project filteren…",
    hiddenProjects: "verborgen · {count}",
    hideArchivedProjects: "Hide archived projects again",
    hideHiddenProjects: "Opzijgezette projecten weer verbergen",
    hideProject: "Dit project in het raster verbergen",
    loading: "Laden…",
    noMatchingProject: "Geen project komt overeen met het filter.",
    openAgent: "{name} openen",
    showArchivedProjects: "Show archived projects",
    showHiddenProjects: "Verborgen projecten tonen",
    showProject: "Dit project tonen",
    workspaceBar: {
      all: "All",
      label: "Workspaces"
    }
  },
  agentsPage: {
    actionFailed: "Kan de wijziging niet toepassen: {error}",
    confirmApply: "Confirm",
    confirmNoPole: "geen werkruimte",
    removedProject: "Project {project} zit niet meer in een werkruimte",
    undo: "Ongedaan maken",
    undone: "Wijziging ongedaan gemaakt"
  },
  agentsViews: {
    projects: "Projecten",
    workspaceActions: "Actions for {name}"
  },
  confirmDialog: {
    delete: "Verwijderen"
  },
  nav: {
    projects: "Projecten"
  },
  projectSections: {
    asleepSince: "No activity for more than 30 days",
    collapse: "Collapse",
    counts: "{projects, plural, one {# project} other {# projects}} · {agents, plural, one {# agent} other {# agents}}",
    curve: "{count, plural, one {# mission} other {# missions}} over the last 7 days",
    edit: "Edit",
    empty: "No project yet.",
    emptyDrop: "No project yet. Drop a project card here to move it into this workspace.",
    expand: "Expand",
    fold: "Fold {count, plural, one {# sleeping project} other {# sleeping projects}}",
    lead: "Lead: {name}",
    show: "Show {count, plural, one {# sleeping project} other {# sleeping projects}}",
    unsorted: "To sort",
    working: "{count, number} at work"
  }
};

// locales/pl.json
var pl_default = {
  agentsGrid: {
    archivedProjects: "archived · {count}",
    band: {
      bulk: {
        done: "{count, plural, one {# project done} other {# projects done}}",
        doneWithFailures: "{done} done · {failed} failed",
        oneByOne: "Confirmed on each project",
        running: "{done}/{total}…"
      },
      filter: "Show only: {label}",
      filterBar: "Active filter",
      layout: {
        cards: "Cards",
        label: "Layout",
        list: "List"
      },
      showAll: "Show all",
      showing: "{count, plural, one {# project shown} other {# projects shown}}",
      signals: {
        hide: "Hide the indications (git, containers…)",
        label: "Indications",
        show: "Show the indications (git, containers…)"
      },
      sort: {
        activity: "Activity",
        current: "Sort: {mode}",
        label: "Sort",
        name: "Name",
        urgency: "Urgency"
      },
      title: "To do"
    },
    card: {
      actions: "Actions for {name}",
      agentTip: "{name} · {role}",
      archived: "Archived",
      atWork: "{count, plural, one {# agent at work} other {# agents at work}}",
      decideCommands: "Decide the waiting commands with {name}",
      decideCommandsHere: "Open the project to see the waiting commands",
      edit: "Edit the project",
      hidden: "Hidden from the grid",
      moreAgents: "{count, plural, one {# more agent} other {# more agents}}",
      open: "Open {name}",
      openTerminal: "Open a terminal in its folder",
      terminalRefused: "No terminal can open on this page."
    },
    filterProject: "Filtruj projekty…",
    hiddenProjects: "ukryte · {count}",
    hideArchivedProjects: "Hide archived projects again",
    hideHiddenProjects: "Ponownie ukryj odłożone projekty",
    hideProject: "Ukryj ten projekt w siatce",
    loading: "Wczytywanie…",
    noMatchingProject: "Żaden projekt nie pasuje do filtra.",
    openAgent: "Otwórz {name}",
    showArchivedProjects: "Show archived projects",
    showHiddenProjects: "Pokaż ukryte projekty",
    showProject: "Pokaż ten projekt",
    workspaceBar: {
      all: "All",
      label: "Workspaces"
    }
  },
  agentsPage: {
    actionFailed: "Nie udało się zastosować zmiany: {error}",
    confirmApply: "Confirm",
    confirmNoPole: "bez obszaru roboczego",
    removedProject: "Projekt {project} nie należy już do żadnego obszaru roboczego",
    undo: "Cofnij",
    undone: "Zmianę cofnięto"
  },
  agentsViews: {
    projects: "Projekty",
    workspaceActions: "Actions for {name}"
  },
  confirmDialog: {
    delete: "Usuń"
  },
  nav: {
    projects: "Projekty"
  },
  projectSections: {
    asleepSince: "No activity for more than 30 days",
    collapse: "Collapse",
    counts: "{projects, plural, one {# project} other {# projects}} · {agents, plural, one {# agent} other {# agents}}",
    curve: "{count, plural, one {# mission} other {# missions}} over the last 7 days",
    edit: "Edit",
    empty: "No project yet.",
    emptyDrop: "No project yet. Drop a project card here to move it into this workspace.",
    expand: "Expand",
    fold: "Fold {count, plural, one {# sleeping project} other {# sleeping projects}}",
    lead: "Lead: {name}",
    show: "Show {count, plural, one {# sleeping project} other {# sleeping projects}}",
    unsorted: "To sort",
    working: "{count, number} at work"
  }
};

// locales/pt-BR.json
var pt_BR_default = {
  agentsGrid: {
    archivedProjects: "archived · {count}",
    band: {
      bulk: {
        done: "{count, plural, one {# project done} other {# projects done}}",
        doneWithFailures: "{done} done · {failed} failed",
        oneByOne: "Confirmed on each project",
        running: "{done}/{total}…"
      },
      filter: "Show only: {label}",
      filterBar: "Active filter",
      layout: {
        cards: "Cards",
        label: "Layout",
        list: "List"
      },
      showAll: "Show all",
      showing: "{count, plural, one {# project shown} other {# projects shown}}",
      signals: {
        hide: "Hide the indications (git, containers…)",
        label: "Indications",
        show: "Show the indications (git, containers…)"
      },
      sort: {
        activity: "Activity",
        current: "Sort: {mode}",
        label: "Sort",
        name: "Name",
        urgency: "Urgency"
      },
      title: "To do"
    },
    card: {
      actions: "Actions for {name}",
      agentTip: "{name} · {role}",
      archived: "Archived",
      atWork: "{count, plural, one {# agent at work} other {# agents at work}}",
      decideCommands: "Decide the waiting commands with {name}",
      decideCommandsHere: "Open the project to see the waiting commands",
      edit: "Edit the project",
      hidden: "Hidden from the grid",
      moreAgents: "{count, plural, one {# more agent} other {# more agents}}",
      open: "Open {name}",
      openTerminal: "Open a terminal in its folder",
      terminalRefused: "No terminal can open on this page."
    },
    filterProject: "Filtrar um projeto…",
    hiddenProjects: "ocultos · {count}",
    hideArchivedProjects: "Hide archived projects again",
    hideHiddenProjects: "Ocultar de novo os projetos deixados de lado",
    hideProject: "Ocultar este projeto da grade",
    loading: "Carregando…",
    noMatchingProject: "Nenhum projeto corresponde ao filtro.",
    openAgent: "Abrir {name}",
    showArchivedProjects: "Show archived projects",
    showHiddenProjects: "Mostrar projetos ocultos",
    showProject: "Mostrar este projeto",
    workspaceBar: {
      all: "All",
      label: "Workspaces"
    }
  },
  agentsPage: {
    actionFailed: "Não foi possível aplicar a alteração: {error}",
    confirmApply: "Confirm",
    confirmNoPole: "sem espaço de trabalho",
    removedProject: "O projeto {project} não está mais em um espaço de trabalho",
    undo: "Desfazer",
    undone: "Alteração desfeita"
  },
  agentsViews: {
    projects: "Projetos",
    workspaceActions: "Actions for {name}"
  },
  confirmDialog: {
    delete: "Excluir"
  },
  nav: {
    projects: "Projetos"
  },
  projectSections: {
    asleepSince: "No activity for more than 30 days",
    collapse: "Collapse",
    counts: "{projects, plural, one {# project} other {# projects}} · {agents, plural, one {# agent} other {# agents}}",
    curve: "{count, plural, one {# mission} other {# missions}} over the last 7 days",
    edit: "Edit",
    empty: "No project yet.",
    emptyDrop: "No project yet. Drop a project card here to move it into this workspace.",
    expand: "Expand",
    fold: "Fold {count, plural, one {# sleeping project} other {# sleeping projects}}",
    lead: "Lead: {name}",
    show: "Show {count, plural, one {# sleeping project} other {# sleeping projects}}",
    unsorted: "To sort",
    working: "{count, number} at work"
  }
};

// locales/zh-CN.json
var zh_CN_default = {
  agentsGrid: {
    archivedProjects: "archived · {count}",
    band: {
      bulk: {
        done: "{count, plural, one {# project done} other {# projects done}}",
        doneWithFailures: "{done} done · {failed} failed",
        oneByOne: "Confirmed on each project",
        running: "{done}/{total}…"
      },
      filter: "Show only: {label}",
      filterBar: "Active filter",
      layout: {
        cards: "Cards",
        label: "Layout",
        list: "List"
      },
      showAll: "Show all",
      showing: "{count, plural, one {# project shown} other {# projects shown}}",
      signals: {
        hide: "Hide the indications (git, containers…)",
        label: "Indications",
        show: "Show the indications (git, containers…)"
      },
      sort: {
        activity: "Activity",
        current: "Sort: {mode}",
        label: "Sort",
        name: "Name",
        urgency: "Urgency"
      },
      title: "To do"
    },
    card: {
      actions: "Actions for {name}",
      agentTip: "{name} · {role}",
      archived: "Archived",
      atWork: "{count, plural, one {# agent at work} other {# agents at work}}",
      decideCommands: "Decide the waiting commands with {name}",
      decideCommandsHere: "Open the project to see the waiting commands",
      edit: "Edit the project",
      hidden: "Hidden from the grid",
      moreAgents: "{count, plural, one {# more agent} other {# more agents}}",
      open: "Open {name}",
      openTerminal: "Open a terminal in its folder",
      terminalRefused: "No terminal can open on this page."
    },
    filterProject: "筛选项目…",
    hiddenProjects: "已隐藏 · {count} 个项目",
    hideArchivedProjects: "Hide archived projects again",
    hideHiddenProjects: "再次隐藏已隐藏的项目",
    hideProject: "在网格中隐藏此项目",
    loading: "正在加载…",
    noMatchingProject: "没有符合筛选条件的项目。",
    openAgent: "打开 {name}",
    showArchivedProjects: "Show archived projects",
    showHiddenProjects: "显示隐藏的项目",
    showProject: "显示此项目",
    workspaceBar: {
      all: "All",
      label: "Workspaces"
    }
  },
  agentsPage: {
    actionFailed: "无法应用更改：{error}",
    confirmApply: "Confirm",
    confirmNoPole: "无工作区",
    removedProject: "项目 {project} 已移出工作区",
    undo: "撤销",
    undone: "已撤销更改"
  },
  agentsViews: {
    projects: "项目",
    workspaceActions: "Actions for {name}"
  },
  confirmDialog: {
    delete: "删除"
  },
  nav: {
    projects: "项目"
  },
  projectSections: {
    asleepSince: "No activity for more than 30 days",
    collapse: "Collapse",
    counts: "{projects, plural, one {# project} other {# projects}} · {agents, plural, one {# agent} other {# agents}}",
    curve: "{count, plural, one {# mission} other {# missions}} over the last 7 days",
    edit: "Edit",
    empty: "No project yet.",
    emptyDrop: "No project yet. Drop a project card here to move it into this workspace.",
    expand: "Expand",
    fold: "Fold {count, plural, one {# sleeping project} other {# sleeping projects}}",
    lead: "Lead: {name}",
    show: "Show {count, plural, one {# sleeping project} other {# sleeping projects}}",
    unsorted: "To sort",
    working: "{count, number} at work"
  }
};

// src/strings.ts
var t = createTranslator({ de: de_default, en: en_default, es: es_default, fr: fr_default, it: it_default, ja: ja_default, ko: ko_default, nl: nl_default, pl: pl_default, "pt-BR": pt_BR_default, "zh-CN": zh_CN_default });

export {
  Activity,
  Archive,
  Check,
  ChevronDown,
  ChevronUp,
  CircleAlert,
  Ellipsis,
  EyeOff,
  Eye,
  FolderKanban,
  Layers,
  LayoutGrid,
  ListFilter,
  List,
  LoaderCircle,
  MessageSquare,
  Pencil,
  Search,
  SquareTerminal,
  Trash2,
  X,
  t
};
