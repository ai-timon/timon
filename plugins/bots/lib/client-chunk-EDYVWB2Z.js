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

// ../../app/node_modules/lucide-react/dist/esm/icons/bot.js
var Bot = createLucideIcon("Bot", [
  ["path", { d: "M12 8V4H8", key: "hb8ula" }],
  ["rect", { width: "16", height: "12", x: "4", y: "8", rx: "2", key: "enze0r" }],
  ["path", { d: "M2 14h2", key: "vft8re" }],
  ["path", { d: "M20 14h2", key: "4cs60a" }],
  ["path", { d: "M15 13v2", key: "1xurst" }],
  ["path", { d: "M9 13v2", key: "rq6x2g" }]
]);

// ../../app/node_modules/lucide-react/dist/esm/icons/panel-left.js
var PanelLeft = createLucideIcon("PanelLeft", [
  ["rect", { width: "18", height: "18", x: "3", y: "3", rx: "2", key: "afitv7" }],
  ["path", { d: "M9 3v18", key: "fh3hqa" }]
]);

// ../../app/node_modules/lucide-react/dist/esm/icons/plus.js
var Plus = createLucideIcon("Plus", [
  ["path", { d: "M5 12h14", key: "1ays0h" }],
  ["path", { d: "M12 5v14", key: "s699le" }]
]);

// ../../app/node_modules/lucide-react/dist/esm/icons/arrow-down.js
var ArrowDown = createLucideIcon("ArrowDown", [
  ["path", { d: "M12 5v14", key: "s699le" }],
  ["path", { d: "m19 12-7 7-7-7", key: "1idqje" }]
]);

// ../../app/node_modules/lucide-react/dist/esm/icons/arrow-up.js
var ArrowUp = createLucideIcon("ArrowUp", [
  ["path", { d: "m5 12 7-7 7 7", key: "hav0vg" }],
  ["path", { d: "M12 19V5", key: "x0mq9r" }]
]);

// ../../app/node_modules/lucide-react/dist/esm/icons/check.js
var Check = createLucideIcon("Check", [["path", { d: "M20 6 9 17l-5-5", key: "1gmf2c" }]]);

// ../../app/node_modules/lucide-react/dist/esm/icons/chevron-down.js
var ChevronDown = createLucideIcon("ChevronDown", [
  ["path", { d: "m6 9 6 6 6-6", key: "qrunsl" }]
]);

// ../../app/node_modules/lucide-react/dist/esm/icons/chevron-left.js
var ChevronLeft = createLucideIcon("ChevronLeft", [
  ["path", { d: "m15 18-6-6 6-6", key: "1wnfg3" }]
]);

// ../../app/node_modules/lucide-react/dist/esm/icons/chevron-right.js
var ChevronRight = createLucideIcon("ChevronRight", [
  ["path", { d: "m9 18 6-6-6-6", key: "mthhwq" }]
]);

// ../../app/node_modules/lucide-react/dist/esm/icons/ellipsis.js
var Ellipsis = createLucideIcon("Ellipsis", [
  ["circle", { cx: "12", cy: "12", r: "1", key: "41hilf" }],
  ["circle", { cx: "19", cy: "12", r: "1", key: "1wjl8i" }],
  ["circle", { cx: "5", cy: "12", r: "1", key: "1pcz8c" }]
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

// ../../app/node_modules/lucide-react/dist/esm/icons/folder.js
var Folder = createLucideIcon("Folder", [
  [
    "path",
    {
      d: "M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z",
      key: "1kt360"
    }
  ]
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

// ../../app/node_modules/lucide-react/dist/esm/icons/search.js
var Search = createLucideIcon("Search", [
  ["circle", { cx: "11", cy: "11", r: "8", key: "4ej97u" }],
  ["path", { d: "m21 21-4.3-4.3", key: "1qie3q" }]
]);

// ../../app/node_modules/lucide-react/dist/esm/icons/trash-2.js
var Trash2 = createLucideIcon("Trash2", [
  ["path", { d: "M3 6h18", key: "d0wm0j" }],
  ["path", { d: "M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6", key: "4alrt4" }],
  ["path", { d: "M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2", key: "v07s0e" }],
  ["line", { x1: "10", x2: "10", y1: "11", y2: "17", key: "1uufr5" }],
  ["line", { x1: "14", x2: "14", y1: "11", y2: "17", key: "xtxkd" }]
]);

// ../../app/node_modules/lucide-react/dist/esm/icons/user-minus.js
var UserMinus = createLucideIcon("UserMinus", [
  ["path", { d: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2", key: "1yyitq" }],
  ["circle", { cx: "9", cy: "7", r: "4", key: "nufk8" }],
  ["line", { x1: "22", x2: "16", y1: "11", y2: "11", key: "1shjgl" }]
]);

// ../../app/node_modules/lucide-react/dist/esm/icons/users-round.js
var UsersRound = createLucideIcon("UsersRound", [
  ["path", { d: "M18 21a8 8 0 0 0-16 0", key: "3ypg7q" }],
  ["circle", { cx: "10", cy: "8", r: "5", key: "o932ke" }],
  ["path", { d: "M22 20c0-3.37-2-6.5-4-8a5 5 0 0 0-.45-8.3", key: "10s06x" }]
]);

// ../../app/node_modules/lucide-react/dist/esm/icons/users.js
var Users = createLucideIcon("Users", [
  ["path", { d: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2", key: "1yyitq" }],
  ["circle", { cx: "9", cy: "7", r: "4", key: "nufk8" }],
  ["path", { d: "M22 21v-2a4 4 0 0 0-3-3.87", key: "kshegd" }],
  ["path", { d: "M16 3.13a4 4 0 0 1 0 7.75", key: "1da9ce" }]
]);

// ../../app/node_modules/lucide-react/dist/esm/icons/x.js
var X = createLucideIcon("X", [
  ["path", { d: "M18 6 6 18", key: "1bl5f8" }],
  ["path", { d: "m6 6 12 12", key: "d8bk6v" }]
]);

// src/bots-islands.ts
import { CHAT_ISLAND_TYPE, HOST_ROUTE, newIslandId } from "@timon/system";
var PLUGIN = "bots";
var BOTS_ROUTE = "/bots";
var BOTS_RAIL_KEY = "rail";
var BOTS_RAIL_WIDGET = `plugin:${PLUGIN}:${BOTS_RAIL_KEY}`;
var FORMER_BOTS_RAIL_WIDGET = `plugin:@timon/bots:${BOTS_RAIL_KEY}`;
var WIDGET_CARD_TYPE = "@timon/ui-layout:widget-card";
var BOTS_RAIL_RATIO = 0.22;
function botsRailContent() {
  return { type: WIDGET_CARD_TYPE, params: { widget: BOTS_RAIL_WIDGET } };
}
function isBotsRailTab(content) {
  const { widget } = content.params;
  return content.type === WIDGET_CARD_TYPE && (widget === BOTS_RAIL_WIDGET || widget === FORMER_BOTS_RAIL_WIDGET);
}
function leafOf(content) {
  const tab = { id: newIslandId(), content };
  return { id: newIslandId(), kind: "leaf", tabs: [tab], active: tab.id };
}
function botsSeedTree() {
  const rail = leafOf(botsRailContent());
  const chat = leafOf({ type: HOST_ROUTE, params: {} });
  return {
    v: 1,
    root: { id: newIslandId(), kind: "split", dir: "row", children: [rail, chat], ratios: [BOTS_RAIL_RATIO, 1 - BOTS_RAIL_RATIO] },
    focus: chat.id
  };
}
function botsHref(agent) {
  return `${BOTS_ROUTE}?agent=${encodeURIComponent(agent)}`;
}
function routeBotPick(input) {
  const href = botsHref(input.agent);
  if (input.pathname === BOTS_ROUTE || !input.workspace) return { kind: "route", href };
  const isChat = (tab) => tab.content.type === CHAT_ISLAND_TYPE;
  const open = input.tabs.find((tab) => isChat(tab) && tab.content.params.agent === input.agent);
  if (open) return { kind: "activate", tabId: open.id };
  const params = { agent: input.agent, missionId: null, fresh: false };
  const driven = input.driven ? input.tabs.find((tab) => tab.id === input.driven && isChat(tab)) : void 0;
  if (driven) return { kind: "retarget", tabId: driven.id, params };
  return {
    kind: "open",
    content: { type: CHAT_ISLAND_TYPE, params },
    // In an island, the active one is the rail's own: a tab there would hide the rail.
    edge: input.inIsland ? "right" : "center"
  };
}

// src/scope.tsx
import { createElement as createElement3, Fragment } from "react";
import { scopedToPackage } from "@timon/system";
var PLUGIN2 = "bots";
var Scope = scopedToPackage(PLUGIN2, ({ children }) => /* @__PURE__ */ createElement3(Fragment, null, children));

// src/strings.ts
import { createTranslator } from "@timon/ui";

// locales/de.json
var de_default = {
  bots: {
    back: "Zurück",
    botMenu: "Menü von {name}",
    teamMenu: "Menü des Teams {team}",
    moveUp: "Nach oben",
    moveDown: "Nach unten",
    removeFromList: "Aus dieser Liste entfernen",
    removedFromList: "{name} steht nicht mehr in der Liste und funktioniert wie bisher.",
    removedTims: "Aus der Liste entfernt",
    addBack: "Wieder hinzufügen",
    addBackNamed: "{name} wieder zur Liste hinzufügen",
    listSaveFailed: "Deine Liste wurde nicht gespeichert. Versuche es erneut.",
    teamEmpty: "Noch kein TIM: Verschiebe einen über sein Menü hierher.",
    noMatch: "Kein passender TIM.",
    search: "Suchen",
    clearSearch: "Suche löschen",
    noTeam: "Kein Team",
    newTeam: "Neues Team",
    renameTeam: "Team umbenennen",
    deleteTeam: "Team löschen",
    teamName: "Name",
    create: "Erstellen",
    save: "Speichern",
    teamCreated: "Team erstellt",
    teamRenamed: "Team gespeichert",
    teamDeleted: "Team „{team}“ gelöscht — seine TIMs bleiben, jetzt ohne Team",
    teamsExplain: "TIMs desselben Teams dürfen miteinander sprechen; TIMs verschiedener Teams nicht.",
    moveToTeam: "In ein Team verschieben",
    leaveTeam: "Team verlassen",
    forbidden: "Dein Konto darf Teams nicht ändern.",
    daemonUnreachable: "Timon ist nicht erreichbar.",
    writeFailed: "Die Änderung wurde abgelehnt.",
    newBot: "Neuer TIM",
    emptyNoBots: "Noch kein TIM. Erstelle einen und sprich dann hier mit ihm.",
    talksWithTeam: "{bot} ist im Team {team}: Er spricht nur mit TIMs dieses Teams.",
    talksWithAll: "{bot} ist in keinem Team: Er kann mit allen TIMs sprechen.",
    crossTeamRefused: "Abgelehnt: {from} und {to} sind nicht im selben Team.",
    emptyTitle: "Wähle links einen TIM, um mit ihm zu sprechen.",
    showRail: "TIM-Liste anzeigen",
    expandProject: "Agenten von {project} anzeigen",
    collapseProject: "Agenten von {project} einklappen"
  },
  nav: {
    bots: "TIMs"
  },
  widgetCatalog: {
    botsRail: {
      title: "TIMs",
      description: "Deine TIMs und Projektagenten, nach Team und Projekt gruppiert: Wähle einen, um seinen Chat zu öffnen."
    }
  }
};

// locales/en.json
var en_default = {
  bots: {
    back: "Back",
    botMenu: "Menu of {name}",
    teamMenu: "Menu of the team {team}",
    moveUp: "Move up",
    moveDown: "Move down",
    removeFromList: "Remove from this list",
    removedFromList: "{name} is off the list, and still works as before.",
    removedTims: "Removed from the list",
    addBack: "Add back",
    addBackNamed: "Add {name} back to the list",
    listSaveFailed: "Your list was not saved. Try again.",
    teamEmpty: "No TIM yet: move one here from its menu.",
    noMatch: "No TIM matches.",
    search: "Search",
    clearSearch: "Clear the search",
    noTeam: "No team",
    newTeam: "New team",
    renameTeam: "Rename team",
    deleteTeam: "Delete team",
    teamName: "Name",
    create: "Create",
    save: "Save",
    teamCreated: "Team created",
    teamRenamed: "Team saved",
    teamDeleted: "Team “{team}” deleted — its TIMs kept, now without a team",
    teamsExplain: "TIMs of the same team may talk to each other; TIMs of different teams may not.",
    moveToTeam: "Move to a team",
    leaveTeam: "Leave its team",
    forbidden: "Your account may not change teams.",
    daemonUnreachable: "Timon is unreachable.",
    writeFailed: "The change was refused.",
    newBot: "New TIM",
    emptyNoBots: "No TIM yet. Create one, then talk to it here.",
    talksWithTeam: "{bot} is in team {team}: it only talks with TIMs of that team.",
    talksWithAll: "{bot} is in no team: it can talk with every TIM.",
    crossTeamRefused: "Refused: {from} and {to} are not in the same team.",
    emptyTitle: "Pick a TIM on the left to talk to it.",
    showRail: "Show the TIMs list",
    expandProject: "Show the agents of {project}",
    collapseProject: "Fold the agents of {project}"
  },
  nav: {
    bots: "TIMs"
  },
  widgetCatalog: {
    botsRail: {
      title: "TIMs",
      description: "Your TIMs and project agents, grouped by team and by project: pick one to open its chat."
    }
  }
};

// locales/es.json
var es_default = {
  bots: {
    back: "Atrás",
    botMenu: "Menú de {name}",
    teamMenu: "Menú del equipo {team}",
    moveUp: "Subir",
    moveDown: "Bajar",
    removeFromList: "Quitar de esta lista",
    removedFromList: "{name} ya no está en la lista y sigue funcionando como antes.",
    removedTims: "Quitados de la lista",
    addBack: "Volver a añadir",
    addBackNamed: "Volver a añadir {name} a la lista",
    listSaveFailed: "No se guardó tu lista. Inténtalo de nuevo.",
    teamEmpty: "Aún no hay TIMs: mueve uno aquí desde su menú.",
    noMatch: "Ningún TIM coincide.",
    search: "Buscar",
    clearSearch: "Borrar la búsqueda",
    noTeam: "Sin equipo",
    newTeam: "Nuevo equipo",
    renameTeam: "Renombrar equipo",
    deleteTeam: "Eliminar equipo",
    teamName: "Nombre",
    create: "Crear",
    save: "Guardar",
    teamCreated: "Equipo creado",
    teamRenamed: "Equipo guardado",
    teamDeleted: "Equipo “{team}” eliminado: sus TIMs se conservan, ahora sin equipo",
    teamsExplain: "Los TIMs del mismo equipo pueden hablar entre sí; los de equipos distintos, no.",
    moveToTeam: "Mover a un equipo",
    leaveTeam: "Salir de su equipo",
    forbidden: "Tu cuenta no puede cambiar los equipos.",
    daemonUnreachable: "No se puede acceder a Timon.",
    writeFailed: "Se rechazó el cambio.",
    newBot: "Nuevo TIM",
    emptyNoBots: "Aún no hay TIMs. Crea uno y habla con él aquí.",
    talksWithTeam: "{bot} está en el equipo {team}: solo habla con los TIMs de ese equipo.",
    talksWithAll: "{bot} no está en ningún equipo: puede hablar con todos los TIMs.",
    crossTeamRefused: "Rechazado: {from} y {to} no están en el mismo equipo.",
    emptyTitle: "Elige un TIM a la izquierda para hablar con él.",
    showRail: "Mostrar la lista de TIMs",
    expandProject: "Mostrar los agentes de {project}",
    collapseProject: "Contraer los agentes de {project}"
  },
  nav: {
    bots: "TIMs"
  },
  widgetCatalog: {
    botsRail: {
      title: "TIMs",
      description: "Tus TIMs y agentes de proyecto, agrupados por equipo y por proyecto: elige uno para abrir su chat."
    }
  }
};

// locales/fr.json
var fr_default = {
  bots: {
    back: "Retour",
    botMenu: "Menu de {name}",
    teamMenu: "Menu de la team {team}",
    moveUp: "Monter",
    moveDown: "Descendre",
    removeFromList: "Retirer de cette liste",
    removedFromList: "{name} n'est plus dans la liste, et fonctionne comme avant.",
    removedTims: "Retirés de la liste",
    addBack: "Remettre",
    addBackNamed: "Remettre {name} dans la liste",
    listSaveFailed: "Ta liste n'a pas été enregistrée. Réessaie.",
    teamEmpty: "Aucun TIM pour l'instant : déplaces-en un ici depuis son menu.",
    noMatch: "Aucun TIM ne correspond.",
    search: "Rechercher",
    clearSearch: "Effacer la recherche",
    noTeam: "Sans team",
    newTeam: "Nouvelle team",
    renameTeam: "Renommer la team",
    deleteTeam: "Supprimer la team",
    teamName: "Nom",
    create: "Créer",
    save: "Enregistrer",
    teamCreated: "Team créée",
    teamRenamed: "Team enregistrée",
    teamDeleted: "Team « {team} » supprimée — ses TIMs sont conservés, désormais sans team",
    teamsExplain: "Les TIMs d'une même team peuvent se parler ; ceux de teams différentes, non.",
    moveToTeam: "Déplacer vers une team",
    leaveTeam: "Retirer de sa team",
    forbidden: "Ton compte n'a pas le droit de modifier les teams.",
    daemonUnreachable: "Timon est injoignable.",
    writeFailed: "La modification a été refusée.",
    newBot: "Nouveau TIM",
    emptyNoBots: "Aucun TIM pour l'instant. Crées-en un, puis parle-lui ici.",
    talksWithTeam: "{bot} est dans la team {team} : il ne parle qu'aux TIMs de cette team.",
    talksWithAll: "{bot} n'est dans aucune team : il peut parler à tous les TIMs.",
    crossTeamRefused: "Refusé : {from} et {to} ne sont pas dans la même team.",
    emptyTitle: "Choisis un TIM à gauche pour lui parler.",
    showRail: "Afficher la liste des TIMs",
    expandProject: "Afficher les agents de {project}",
    collapseProject: "Replier les agents de {project}"
  },
  nav: {
    bots: "TIMs"
  },
  widgetCatalog: {
    botsRail: {
      title: "TIMs",
      description: "Vos TIMs et agents de projet, regroupés par équipe et par projet : choisissez-en un pour ouvrir son chat."
    }
  }
};

// locales/it.json
var it_default = {
  bots: {
    back: "Indietro",
    botMenu: "Menu di {name}",
    teamMenu: "Menu del team {team}",
    moveUp: "Sposta su",
    moveDown: "Sposta giù",
    removeFromList: "Rimuovi da questo elenco",
    removedFromList: "{name} non è più nell’elenco e funziona come prima.",
    removedTims: "Rimossi dall’elenco",
    addBack: "Rimetti",
    addBackNamed: "Rimetti {name} nell’elenco",
    listSaveFailed: "Il tuo elenco non è stato salvato. Riprova.",
    teamEmpty: "Ancora nessun TIM: sposta qui un TIM dal suo menu.",
    noMatch: "Nessun TIM corrisponde.",
    search: "Cerca",
    clearSearch: "Cancella la ricerca",
    noTeam: "Nessun team",
    newTeam: "Nuovo team",
    renameTeam: "Rinomina il team",
    deleteTeam: "Elimina il team",
    teamName: "Nome",
    create: "Crea",
    save: "Salva",
    teamCreated: "Team creato",
    teamRenamed: "Team salvato",
    teamDeleted: "Team “{team}” eliminato — i suoi TIM sono conservati, ora senza team",
    teamsExplain: "I TIM dello stesso team possono parlarsi; quelli di team diversi no.",
    moveToTeam: "Sposta in un team",
    leaveTeam: "Lascia il suo team",
    forbidden: "Il tuo account non può modificare i team.",
    daemonUnreachable: "Timon non è raggiungibile.",
    writeFailed: "La modifica è stata rifiutata.",
    newBot: "Nuovo TIM",
    emptyNoBots: "Ancora nessun TIM. Creane uno, poi parlaci da qui.",
    talksWithTeam: "{bot} è nel team {team}: parla solo con i TIM di quel team.",
    talksWithAll: "{bot} non è in nessun team: può parlare con tutti i TIM.",
    crossTeamRefused: "Rifiutato: {from} e {to} non sono nello stesso team.",
    emptyTitle: "Scegli un TIM a sinistra per parlarci.",
    showRail: "Mostra l’elenco dei TIM",
    expandProject: "Mostra gli agenti di {project}",
    collapseProject: "Comprimi gli agenti di {project}"
  },
  nav: {
    bots: "TIMs"
  },
  widgetCatalog: {
    botsRail: {
      title: "TIMs",
      description: "I tuoi TIM e agenti di progetto, raggruppati per team e per progetto: sceglierne uno apre la sua chat."
    }
  }
};

// locales/ja.json
var ja_default = {
  bots: {
    back: "戻る",
    botMenu: "{name} のメニュー",
    teamMenu: "チーム {team} のメニュー",
    moveUp: "上へ移動",
    moveDown: "下へ移動",
    removeFromList: "このリストから外す",
    removedFromList: "{name}をリストから外しました。これまでどおり動作します。",
    removedTims: "リストから外したTIM",
    addBack: "リストに戻す",
    addBackNamed: "{name}をリストに戻す",
    listSaveFailed: "リストを保存できませんでした。もう一度お試しください。",
    teamEmpty: "TIMはまだいません。TIMのメニューからここに移動してください。",
    noMatch: "一致するTIMはありません。",
    search: "検索",
    clearSearch: "検索をクリア",
    noTeam: "チームなし",
    newTeam: "新しいチーム",
    renameTeam: "チーム名を変更",
    deleteTeam: "チームを削除",
    teamName: "名前",
    create: "作成",
    save: "保存",
    teamCreated: "チームを作成しました",
    teamRenamed: "チームを保存しました",
    teamDeleted: "チーム「{team}」を削除しました — TIMは残り、チームなしになりました",
    teamsExplain: "同じチームのTIM同士は会話できますが、異なるチームのTIM同士は会話できません。",
    moveToTeam: "チームに移動",
    leaveTeam: "チームから外す",
    forbidden: "あなたのアカウントではチームを変更できません。",
    daemonUnreachable: "Timon に接続できません。",
    writeFailed: "変更が拒否されました。",
    newBot: "新しいTIM",
    emptyNoBots: "TIMはまだいません。作成してから、ここで会話してください。",
    talksWithTeam: "{bot} はチーム {team} に属しています。そのチームのTIMとだけ会話します。",
    talksWithAll: "{bot} はどのチームにも属していません。すべてのTIMと会話できます。",
    crossTeamRefused: "拒否: {from} と {to} は同じチームではありません。",
    emptyTitle: "会話するTIMを左から選んでください。",
    showRail: "TIM一覧を表示",
    expandProject: "{project}のエージェントを表示",
    collapseProject: "{project}のエージェントを折りたたむ"
  },
  nav: {
    bots: "TIMs"
  },
  widgetCatalog: {
    botsRail: {
      title: "TIMs",
      description: "チーム別・プロジェクト別にまとめたTIMとプロジェクトのエージェント。選ぶとチャットが開きます。"
    }
  }
};

// locales/ko.json
var ko_default = {
  bots: {
    back: "뒤로",
    botMenu: "{name} 메뉴",
    teamMenu: "{team} 팀 메뉴",
    moveUp: "위로 이동",
    moveDown: "아래로 이동",
    removeFromList: "이 목록에서 제거",
    removedFromList: "{name}을(를) 목록에서 제거했습니다. 이전과 똑같이 작동합니다.",
    removedTims: "목록에서 제거됨",
    addBack: "다시 추가",
    addBackNamed: "{name}을(를) 목록에 다시 추가",
    listSaveFailed: "목록이 저장되지 않았습니다. 다시 시도하세요.",
    teamEmpty: "아직 TIM이 없습니다. TIM 메뉴에서 여기로 옮기세요.",
    noMatch: "일치하는 TIM이 없습니다.",
    search: "검색",
    clearSearch: "검색 지우기",
    noTeam: "팀 없음",
    newTeam: "새 팀",
    renameTeam: "팀 이름 바꾸기",
    deleteTeam: "팀 삭제",
    teamName: "이름",
    create: "만들기",
    save: "저장",
    teamCreated: "팀이 만들어졌습니다",
    teamRenamed: "팀이 저장되었습니다",
    teamDeleted: "“{team}” 팀이 삭제되었습니다 — TIM은 남아 있으며 이제 팀이 없습니다",
    teamsExplain: "같은 팀의 TIM끼리는 대화할 수 있지만, 다른 팀의 TIM끼리는 대화할 수 없습니다.",
    moveToTeam: "팀으로 이동",
    leaveTeam: "팀에서 나가기",
    forbidden: "계정으로 팀을 변경할 수 없습니다.",
    daemonUnreachable: "Timon에 연결할 수 없습니다.",
    writeFailed: "변경이 거부되었습니다.",
    newBot: "새 TIM",
    emptyNoBots: "아직 TIM이 없습니다. 하나 만든 뒤 여기서 대화하세요.",
    talksWithTeam: "{bot}은(는) {team} 팀에 있어 그 팀의 TIM과만 대화합니다.",
    talksWithAll: "{bot}은(는) 팀이 없어 모든 TIM과 대화할 수 있습니다.",
    crossTeamRefused: "거부됨: {from}와(과) {to}은(는) 같은 팀이 아닙니다.",
    emptyTitle: "왼쪽에서 대화할 TIM을 선택하세요.",
    showRail: "TIM 목록 표시",
    expandProject: "{project}의 에이전트 표시",
    collapseProject: "{project}의 에이전트 접기"
  },
  nav: {
    bots: "TIMs"
  },
  widgetCatalog: {
    botsRail: {
      title: "TIMs",
      description: "팀별, 프로젝트별로 묶은 TIM과 프로젝트 에이전트입니다. 하나를 고르면 채팅이 열립니다."
    }
  }
};

// locales/nl.json
var nl_default = {
  bots: {
    back: "Terug",
    botMenu: "Menu van {name}",
    teamMenu: "Menu van het team {team}",
    moveUp: "Omhoog",
    moveDown: "Omlaag",
    removeFromList: "Uit deze lijst verwijderen",
    removedFromList: "{name} staat niet meer in de lijst en werkt zoals voorheen.",
    removedTims: "Uit de lijst verwijderd",
    addBack: "Terugzetten",
    addBackNamed: "{name} terugzetten in de lijst",
    listSaveFailed: "Je lijst is niet opgeslagen. Probeer het opnieuw.",
    teamEmpty: "Nog geen TIM: verplaats er een hierheen via zijn menu.",
    noMatch: "Geen TIM gevonden.",
    search: "Zoeken",
    clearSearch: "Zoekopdracht wissen",
    noTeam: "Geen team",
    newTeam: "Nieuw team",
    renameTeam: "Team hernoemen",
    deleteTeam: "Team verwijderen",
    teamName: "Naam",
    create: "Aanmaken",
    save: "Opslaan",
    teamCreated: "Team aangemaakt",
    teamRenamed: "Team opgeslagen",
    teamDeleted: "Team ‘{team}’ verwijderd — de TIMs blijven, nu zonder team",
    teamsExplain: "TIMs van hetzelfde team mogen met elkaar praten; TIMs van verschillende teams niet.",
    moveToTeam: "Naar een team verplaatsen",
    leaveTeam: "Team verlaten",
    forbidden: "Je account mag teams niet wijzigen.",
    daemonUnreachable: "Timon is niet bereikbaar.",
    writeFailed: "De wijziging is geweigerd.",
    newBot: "Nieuwe TIM",
    emptyNoBots: "Nog geen TIM. Maak er een en praat er hier mee.",
    talksWithTeam: "{bot} zit in team {team}: hij praat alleen met TIMs van dat team.",
    talksWithAll: "{bot} zit in geen team: hij kan met elke TIM praten.",
    crossTeamRefused: "Geweigerd: {from} en {to} zitten niet in hetzelfde team.",
    emptyTitle: "Kies links een TIM om ermee te praten.",
    showRail: "TIM-lijst tonen",
    expandProject: "De agents van {project} tonen",
    collapseProject: "De agents van {project} inklappen"
  },
  nav: {
    bots: "TIMs"
  },
  widgetCatalog: {
    botsRail: {
      title: "TIMs",
      description: "Je TIMs en projectagents, gegroepeerd per team en per project: kies er een om zijn chat te openen."
    }
  }
};

// locales/pl.json
var pl_default = {
  bots: {
    back: "Wstecz",
    botMenu: "Menu {name}",
    teamMenu: "Menu zespołu {team}",
    moveUp: "Przenieś w górę",
    moveDown: "Przenieś w dół",
    removeFromList: "Usuń z tej listy",
    removedFromList: "{name} nie jest już na liście i działa jak dotąd.",
    removedTims: "Usunięte z listy",
    addBack: "Przywróć",
    addBackNamed: "Przywróć na listę: {name}",
    listSaveFailed: "Lista nie została zapisana. Spróbuj ponownie.",
    teamEmpty: "Brak TIM-ów: przenieś tu TIM-a z jego menu.",
    noMatch: "Żaden TIM nie pasuje.",
    search: "Szukaj",
    clearSearch: "Wyczyść wyszukiwanie",
    noTeam: "Bez zespołu",
    newTeam: "Nowy zespół",
    renameTeam: "Zmień nazwę zespołu",
    deleteTeam: "Usuń zespół",
    teamName: "Nazwa",
    create: "Utwórz",
    save: "Zapisz",
    teamCreated: "Utworzono zespół",
    teamRenamed: "Zapisano zespół",
    teamDeleted: "Usunięto zespół „{team}” — jego TIM-y pozostały, teraz bez zespołu",
    teamsExplain: "TIM-y z tego samego zespołu mogą ze sobą rozmawiać; TIM-y z różnych zespołów — nie.",
    moveToTeam: "Przenieś do zespołu",
    leaveTeam: "Opuść zespół",
    forbidden: "Twoje konto nie może zmieniać zespołów.",
    daemonUnreachable: "Timon jest nieosiągalny.",
    writeFailed: "Zmiana została odrzucona.",
    newBot: "Nowy TIM",
    emptyNoBots: "Brak TIM-ów. Utwórz TIM-a, a potem rozmawiaj z nim tutaj.",
    talksWithTeam: "{bot} jest w zespole {team}: rozmawia tylko z TIM-ami tego zespołu.",
    talksWithAll: "{bot} nie należy do zespołu: może rozmawiać z każdym TIM-em.",
    crossTeamRefused: "Odmówiono: {from} i {to} nie są w tym samym zespole.",
    emptyTitle: "Wybierz TIM-a po lewej, aby z nim rozmawiać.",
    showRail: "Pokaż listę TIM-ów",
    expandProject: "Pokaż agentów projektu {project}",
    collapseProject: "Zwiń agentów projektu {project}"
  },
  nav: {
    bots: "TIMs"
  },
  widgetCatalog: {
    botsRail: {
      title: "TIMs",
      description: "Twoje TIM-y i agenci projektów pogrupowani według zespołów i projektów: wybierz jednego, aby otworzyć jego czat."
    }
  }
};

// locales/pt-BR.json
var pt_BR_default = {
  bots: {
    back: "Voltar",
    botMenu: "Menu de {name}",
    teamMenu: "Menu da equipe {team}",
    moveUp: "Mover para cima",
    moveDown: "Mover para baixo",
    removeFromList: "Remover desta lista",
    removedFromList: "{name} saiu da lista e continua funcionando como antes.",
    removedTims: "Removidos da lista",
    addBack: "Adicionar de volta",
    addBackNamed: "Adicionar {name} de volta à lista",
    listSaveFailed: "Sua lista não foi salva. Tente novamente.",
    teamEmpty: "Nenhum TIM ainda: mova um para cá pelo menu dele.",
    noMatch: "Nenhum TIM corresponde.",
    search: "Buscar",
    clearSearch: "Limpar a busca",
    noTeam: "Sem equipe",
    newTeam: "Nova equipe",
    renameTeam: "Renomear a equipe",
    deleteTeam: "Excluir a equipe",
    teamName: "Nome",
    create: "Criar",
    save: "Salvar",
    teamCreated: "Equipe criada",
    teamRenamed: "Equipe salva",
    teamDeleted: "Equipe “{team}” excluída — seus TIMs foram mantidos, agora sem equipe",
    teamsExplain: "TIMs da mesma equipe podem conversar entre si; TIMs de equipes diferentes não.",
    moveToTeam: "Mover para uma equipe",
    leaveTeam: "Sair da equipe",
    forbidden: "Sua conta não pode alterar equipes.",
    daemonUnreachable: "O Timon está inacessível.",
    writeFailed: "A alteração foi recusada.",
    newBot: "Novo TIM",
    emptyNoBots: "Nenhum TIM ainda. Crie um e converse com ele aqui.",
    talksWithTeam: "{bot} está na equipe {team}: ele só conversa com TIMs dessa equipe.",
    talksWithAll: "{bot} não está em nenhuma equipe: ele pode conversar com todos os TIMs.",
    crossTeamRefused: "Recusado: {from} e {to} não estão na mesma equipe.",
    emptyTitle: "Escolha um TIM à esquerda para conversar com ele.",
    showRail: "Mostrar a lista de TIMs",
    expandProject: "Mostrar os agentes de {project}",
    collapseProject: "Recolher os agentes de {project}"
  },
  nav: {
    bots: "TIMs"
  },
  widgetCatalog: {
    botsRail: {
      title: "TIMs",
      description: "Seus TIMs e agentes de projeto, agrupados por equipe e por projeto: escolha um para abrir o chat dele."
    }
  }
};

// locales/zh-CN.json
var zh_CN_default = {
  bots: {
    back: "返回",
    botMenu: "{name} 的菜单",
    teamMenu: "团队 {team} 的菜单",
    moveUp: "上移",
    moveDown: "下移",
    removeFromList: "从此列表中移除",
    removedFromList: "{name} 已从列表中移除，仍照常工作。",
    removedTims: "已从列表中移除",
    addBack: "重新添加",
    addBackNamed: "将 {name} 重新添加到列表",
    listSaveFailed: "列表未保存，请重试。",
    teamEmpty: "此团队暂无 TIM。可通过 TIM 的菜单将其移入此团队。",
    noMatch: "没有符合条件的 TIM。",
    search: "搜索",
    clearSearch: "清除搜索",
    noTeam: "无团队",
    newTeam: "新建团队",
    renameTeam: "重命名团队",
    deleteTeam: "删除团队",
    teamName: "名称",
    create: "创建",
    save: "保存",
    teamCreated: "团队已创建",
    teamRenamed: "团队名称已保存",
    teamDeleted: "已删除团队「{team}」。原有的 TIM 将保留，但不再属于任何团队。",
    teamsExplain: "同一团队的 TIM 可以互相对话，不同团队的 TIM 不能互相对话。",
    moveToTeam: "移入团队",
    leaveTeam: "退出团队",
    forbidden: "你的账号无权修改团队。",
    daemonUnreachable: "无法连接 Timon。",
    writeFailed: "更改请求被拒绝。",
    newBot: "新建 TIM",
    emptyNoBots: "暂无 TIM。创建一个后，即可在这里与它对话。",
    talksWithTeam: "{bot} 属于团队 {team}，只能与该团队的 TIM 对话。",
    talksWithAll: "{bot} 不属于任何团队，可以与所有 TIM 对话。",
    crossTeamRefused: "请求被拒绝：{from} 和 {to} 不在同一团队。",
    emptyTitle: "从左侧选择一个 TIM 开始对话。",
    showRail: "显示 TIM 列表",
    expandProject: "显示 {project} 的智能体",
    collapseProject: "收起 {project} 的智能体"
  },
  nav: {
    bots: "TIM 列表"
  },
  widgetCatalog: {
    botsRail: {
      title: "TIMs",
      description: "按团队和项目分组显示你的 TIM 与项目智能体；选择一个即可打开聊天。"
    }
  }
};

// src/strings.ts
var t = createTranslator({ de: de_default, en: en_default, es: es_default, fr: fr_default, it: it_default, ja: ja_default, ko: ko_default, nl: nl_default, pl: pl_default, "pt-BR": pt_BR_default, "zh-CN": zh_CN_default });

export {
  ArrowDown,
  ArrowUp,
  Bot,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Ellipsis,
  EyeOff,
  Eye,
  Folder,
  PanelLeft,
  Pencil,
  Plus,
  Search,
  Trash2,
  UserMinus,
  UsersRound,
  Users,
  X,
  BOTS_ROUTE,
  BOTS_RAIL_KEY,
  FORMER_BOTS_RAIL_WIDGET,
  botsRailContent,
  isBotsRailTab,
  botsSeedTree,
  botsHref,
  routeBotPick,
  PLUGIN2 as PLUGIN,
  Scope,
  t
};
/*! Bundled license information:

lucide-react/dist/esm/shared/src/utils.js:
lucide-react/dist/esm/defaultAttributes.js:
lucide-react/dist/esm/Icon.js:
lucide-react/dist/esm/createLucideIcon.js:
lucide-react/dist/esm/icons/bot.js:
lucide-react/dist/esm/icons/panel-left.js:
lucide-react/dist/esm/icons/plus.js:
lucide-react/dist/esm/icons/arrow-down.js:
lucide-react/dist/esm/icons/arrow-up.js:
lucide-react/dist/esm/icons/check.js:
lucide-react/dist/esm/icons/chevron-down.js:
lucide-react/dist/esm/icons/chevron-left.js:
lucide-react/dist/esm/icons/chevron-right.js:
lucide-react/dist/esm/icons/ellipsis.js:
lucide-react/dist/esm/icons/eye-off.js:
lucide-react/dist/esm/icons/eye.js:
lucide-react/dist/esm/icons/folder.js:
lucide-react/dist/esm/icons/pencil.js:
lucide-react/dist/esm/icons/search.js:
lucide-react/dist/esm/icons/trash-2.js:
lucide-react/dist/esm/icons/user-minus.js:
lucide-react/dist/esm/icons/users-round.js:
lucide-react/dist/esm/icons/users.js:
lucide-react/dist/esm/icons/x.js:
lucide-react/dist/esm/lucide-react.js:
  (**
   * @license lucide-react v0.460.0 - ISC
   *
   * This source code is licensed under the ISC license.
   * See the LICENSE file in the root directory of this source tree.
   *)
*/
