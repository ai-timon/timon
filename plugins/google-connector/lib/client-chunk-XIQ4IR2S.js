import {
  GOOGLE_CONNECTOR_ROUTE,
  levelKey,
  serviceLevels,
  shownLevel
} from "/api/ui/plugin-bundles/google-connector/client-chunk-HRLPETO7.js";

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

// ../../app/node_modules/lucide-react/dist/esm/icons/calendar-days.js
var CalendarDays = createLucideIcon("CalendarDays", [
  ["path", { d: "M8 2v4", key: "1cmpym" }],
  ["path", { d: "M16 2v4", key: "4m81vk" }],
  ["rect", { width: "18", height: "18", x: "3", y: "4", rx: "2", key: "1hopcy" }],
  ["path", { d: "M3 10h18", key: "8toen8" }],
  ["path", { d: "M8 14h.01", key: "6423bh" }],
  ["path", { d: "M12 14h.01", key: "1etili" }],
  ["path", { d: "M16 14h.01", key: "1gbofw" }],
  ["path", { d: "M8 18h.01", key: "lrp35t" }],
  ["path", { d: "M12 18h.01", key: "mhygvu" }],
  ["path", { d: "M16 18h.01", key: "kzsmim" }]
]);

// ../../app/node_modules/lucide-react/dist/esm/icons/check.js
var Check = createLucideIcon("Check", [["path", { d: "M20 6 9 17l-5-5", key: "1gmf2c" }]]);

// ../../app/node_modules/lucide-react/dist/esm/icons/chevron-down.js
var ChevronDown = createLucideIcon("ChevronDown", [
  ["path", { d: "m6 9 6 6 6-6", key: "qrunsl" }]
]);

// ../../app/node_modules/lucide-react/dist/esm/icons/hard-drive.js
var HardDrive = createLucideIcon("HardDrive", [
  ["line", { x1: "22", x2: "2", y1: "12", y2: "12", key: "1y58io" }],
  [
    "path",
    {
      d: "M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z",
      key: "oot6mr"
    }
  ],
  ["line", { x1: "6", x2: "6.01", y1: "16", y2: "16", key: "sgf278" }],
  ["line", { x1: "10", x2: "10.01", y1: "16", y2: "16", key: "1l4acy" }]
]);

// ../../app/node_modules/lucide-react/dist/esm/icons/mail.js
var Mail = createLucideIcon("Mail", [
  ["rect", { width: "20", height: "16", x: "2", y: "4", rx: "2", key: "18n3k1" }],
  ["path", { d: "m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7", key: "1ocrg3" }]
]);

// src/strings.ts
import { createTranslator } from "@timon/ui";

// locales/de.json
var de_default = {
  name: "Google",
  title: "Google for agents",
  rowTitle: "Gmail, Calendar and Drive",
  breadcrumb: "Location",
  breadcrumbRoot: "Connectors",
  levelFor: "Access to {service}",
  service: {
    gmail: "Gmail",
    calendar: "Calendar",
    drive: "Drive"
  },
  level: {
    none: "Off",
    read: "Read",
    draft: "Draft",
    organize: "Organize",
    edit: "Edit"
  },
  levelHint: {
    gmail: {
      none: "No access",
      read: "Search and read mail",
      draft: "Also write drafts",
      organize: "Also label, archive and trash"
    },
    calendar: {
      none: "No access",
      read: "Read events and free time",
      draft: "Also create and change events"
    },
    drive: {
      none: "No access",
      read: "Search and read files",
      draft: "Also create files and change them"
    }
  },
  status: {
    misconfigured: "Google client misconfigured",
    vaultOff: "Needs the secrets vault",
    reconnect: "{count, plural, one {# account to reconnect} other {# accounts to reconnect}}",
    none: "No account connected",
    accounts: "{count, plural, one {# account connected} other {# accounts connected}}",
    testing: "Google asks to reconnect every 7 days while Timon's access is in review"
  },
  section: {
    accounts: "Accounts",
    access: "Access",
    agents: "Agents",
    plugins: "Plugins",
    account: "Account"
  },
  account: {
    connected: "Connected",
    partial: "Connected, with less access than asked",
    noService: "No service",
    gone: "This account is not connected anymore."
  },
  reconnect: {
    invalid_grant: "Reconnect required: Google ended the access",
    no_refresh_token: "Reconnect required: Google gave no lasting access",
    unauthorized: "Reconnect required: Google refused the access",
    client_changed: "Reconnect required: connected from another Timon build",
    generic: "Reconnect required"
  },
  state: {
    off: "Off",
    notGranted: "Not granted by Google",
    partial: "{level} only, {asked} was not granted"
  },
  agents: {
    none: "No agent",
    unavailable: "Not granted by Google",
    title: "Agents with {service} of {email}",
    noAgent: "No agent to give it to yet."
  },
  plugins: {
    none: "No plugin has access",
    withdrawTitle: "Withdraw {email} from {plugin}?"
  },
  disconnect: {
    row: "Disconnect this account",
    status: "Revokes Timon's access at Google",
    title: "Disconnect {email}?",
    detail: "Google revokes Timon's access. Agents lose Gmail, Calendar and Drive at once, and what they read from this account is erased from Timon. Memory written from it before cannot be traced."
  },
  connect: {
    first: "Connect a Google account",
    another: "Connect another account",
    services: "Gmail, Calendar and Drive for your agents",
    misconfigured: "Check {setting}: it does not hold a valid Google client",
    vaultOff: "Turn the secrets vault on first",
    remote: "Google comes back to 127.0.0.1: finish on the computer that runs Timon."
  },
  consent: {
    title: "{plugin} asks for a Google account",
    waiting: "Waiting for your answer",
    request: "Request",
    plugin: "Plugin",
    account: "Account",
    anyAccount: "The account you choose at Google",
    gone: "This request has expired or was already answered.",
    back: "Back to the accounts",
    crumb: "Plugin request"
  },
  action: {
    connect: "Connect",
    reconnect: "Reconnect",
    disconnect: "Disconnect",
    choose: "Choose",
    withdraw: "Withdraw",
    authorize: "Authorize",
    decline: "Decline",
    cancel: "Abbrechen",
    save: "Speichern"
  },
  toast: {
    connected: "Google account connected",
    consentFailed: "Google did not connect: {error}",
    consentOpened: "Finish at Google, in the window that opened",
    levelsSaved: "Access updated",
    disconnected: "{email} disconnected",
    revocationPending: "{email} disconnected. Google could not be reached: Timon will revoke the access again.",
    agentsSaved: "Agents with {service} updated",
    agentsFailed: "Some agents were not updated: {error}",
    withdrawn: "{plugin} no longer has {email}",
    declined: "Request of {plugin} declined",
    granted: "{plugin} now has access"
  },
  loading: "Wird geladen…",
  page: {
    unknown: "Für {path} ist keine Seite registriert.",
    loading: "Plugins werden geladen…"
  },
  unknownError: "Etwas ist schiefgelaufen."
};

// locales/en.json
var en_default = {
  name: "Google",
  title: "Google for agents",
  rowTitle: "Gmail, Calendar and Drive",
  breadcrumb: "Location",
  breadcrumbRoot: "Connectors",
  levelFor: "Access to {service}",
  service: {
    gmail: "Gmail",
    calendar: "Calendar",
    drive: "Drive"
  },
  level: {
    none: "Off",
    read: "Read",
    draft: "Draft",
    organize: "Organize",
    edit: "Edit"
  },
  levelHint: {
    gmail: {
      none: "No access",
      read: "Search and read mail",
      draft: "Also write drafts",
      organize: "Also label, archive and trash"
    },
    calendar: {
      none: "No access",
      read: "Read events and free time",
      draft: "Also create and change events"
    },
    drive: {
      none: "No access",
      read: "Search and read files",
      draft: "Also create files and change them"
    }
  },
  status: {
    misconfigured: "Google client misconfigured",
    vaultOff: "Needs the secrets vault",
    reconnect: "{count, plural, one {# account to reconnect} other {# accounts to reconnect}}",
    none: "No account connected",
    accounts: "{count, plural, one {# account connected} other {# accounts connected}}",
    testing: "Google asks to reconnect every 7 days while Timon's access is in review"
  },
  section: {
    accounts: "Accounts",
    access: "Access",
    agents: "Agents",
    plugins: "Plugins",
    account: "Account"
  },
  account: {
    connected: "Connected",
    partial: "Connected, with less access than asked",
    noService: "No service",
    gone: "This account is not connected anymore."
  },
  reconnect: {
    invalid_grant: "Reconnect required: Google ended the access",
    no_refresh_token: "Reconnect required: Google gave no lasting access",
    unauthorized: "Reconnect required: Google refused the access",
    client_changed: "Reconnect required: connected from another Timon build",
    generic: "Reconnect required"
  },
  state: {
    off: "Off",
    notGranted: "Not granted by Google",
    partial: "{level} only, {asked} was not granted"
  },
  agents: {
    none: "No agent",
    unavailable: "Not granted by Google",
    title: "Agents with {service} of {email}",
    noAgent: "No agent to give it to yet."
  },
  plugins: {
    none: "No plugin has access",
    withdrawTitle: "Withdraw {email} from {plugin}?"
  },
  disconnect: {
    row: "Disconnect this account",
    status: "Revokes Timon's access at Google",
    title: "Disconnect {email}?",
    detail: "Google revokes Timon's access. Agents lose Gmail, Calendar and Drive at once, and what they read from this account is erased from Timon. Memory written from it before cannot be traced."
  },
  connect: {
    first: "Connect a Google account",
    another: "Connect another account",
    services: "Gmail, Calendar and Drive for your agents",
    misconfigured: "Check {setting}: it does not hold a valid Google client",
    vaultOff: "Turn the secrets vault on first",
    remote: "Google comes back to 127.0.0.1: finish on the computer that runs Timon."
  },
  consent: {
    title: "{plugin} asks for a Google account",
    waiting: "Waiting for your answer",
    request: "Request",
    plugin: "Plugin",
    account: "Account",
    anyAccount: "The account you choose at Google",
    gone: "This request has expired or was already answered.",
    back: "Back to the accounts",
    crumb: "Plugin request"
  },
  action: {
    connect: "Connect",
    reconnect: "Reconnect",
    disconnect: "Disconnect",
    choose: "Choose",
    withdraw: "Withdraw",
    authorize: "Authorize",
    decline: "Decline",
    cancel: "Cancel",
    save: "Save"
  },
  toast: {
    connected: "Google account connected",
    consentFailed: "Google did not connect: {error}",
    consentOpened: "Finish at Google, in the window that opened",
    levelsSaved: "Access updated",
    disconnected: "{email} disconnected",
    revocationPending: "{email} disconnected. Google could not be reached: Timon will revoke the access again.",
    agentsSaved: "Agents with {service} updated",
    agentsFailed: "Some agents were not updated: {error}",
    withdrawn: "{plugin} no longer has {email}",
    declined: "Request of {plugin} declined",
    granted: "{plugin} now has access"
  },
  loading: "Loading…",
  page: {
    unknown: "No page is registered for {path}.",
    loading: "Loading plugins…"
  },
  unknownError: "Something went wrong."
};

// locales/es.json
var es_default = {
  name: "Google",
  title: "Google for agents",
  rowTitle: "Gmail, Calendar and Drive",
  breadcrumb: "Location",
  breadcrumbRoot: "Connectors",
  levelFor: "Access to {service}",
  service: {
    gmail: "Gmail",
    calendar: "Calendar",
    drive: "Drive"
  },
  level: {
    none: "Off",
    read: "Read",
    draft: "Draft",
    organize: "Organize",
    edit: "Edit"
  },
  levelHint: {
    gmail: {
      none: "No access",
      read: "Search and read mail",
      draft: "Also write drafts",
      organize: "Also label, archive and trash"
    },
    calendar: {
      none: "No access",
      read: "Read events and free time",
      draft: "Also create and change events"
    },
    drive: {
      none: "No access",
      read: "Search and read files",
      draft: "Also create files and change them"
    }
  },
  status: {
    misconfigured: "Google client misconfigured",
    vaultOff: "Needs the secrets vault",
    reconnect: "{count, plural, one {# account to reconnect} other {# accounts to reconnect}}",
    none: "No account connected",
    accounts: "{count, plural, one {# account connected} other {# accounts connected}}",
    testing: "Google asks to reconnect every 7 days while Timon's access is in review"
  },
  section: {
    accounts: "Accounts",
    access: "Access",
    agents: "Agents",
    plugins: "Plugins",
    account: "Account"
  },
  account: {
    connected: "Connected",
    partial: "Connected, with less access than asked",
    noService: "No service",
    gone: "This account is not connected anymore."
  },
  reconnect: {
    invalid_grant: "Reconnect required: Google ended the access",
    no_refresh_token: "Reconnect required: Google gave no lasting access",
    unauthorized: "Reconnect required: Google refused the access",
    client_changed: "Reconnect required: connected from another Timon build",
    generic: "Reconnect required"
  },
  state: {
    off: "Off",
    notGranted: "Not granted by Google",
    partial: "{level} only, {asked} was not granted"
  },
  agents: {
    none: "No agent",
    unavailable: "Not granted by Google",
    title: "Agents with {service} of {email}",
    noAgent: "No agent to give it to yet."
  },
  plugins: {
    none: "No plugin has access",
    withdrawTitle: "Withdraw {email} from {plugin}?"
  },
  disconnect: {
    row: "Disconnect this account",
    status: "Revokes Timon's access at Google",
    title: "Disconnect {email}?",
    detail: "Google revokes Timon's access. Agents lose Gmail, Calendar and Drive at once, and what they read from this account is erased from Timon. Memory written from it before cannot be traced."
  },
  connect: {
    first: "Connect a Google account",
    another: "Connect another account",
    services: "Gmail, Calendar and Drive for your agents",
    misconfigured: "Check {setting}: it does not hold a valid Google client",
    vaultOff: "Turn the secrets vault on first",
    remote: "Google comes back to 127.0.0.1: finish on the computer that runs Timon."
  },
  consent: {
    title: "{plugin} asks for a Google account",
    waiting: "Waiting for your answer",
    request: "Request",
    plugin: "Plugin",
    account: "Account",
    anyAccount: "The account you choose at Google",
    gone: "This request has expired or was already answered.",
    back: "Back to the accounts",
    crumb: "Plugin request"
  },
  action: {
    connect: "Connect",
    reconnect: "Reconnect",
    disconnect: "Disconnect",
    choose: "Choose",
    withdraw: "Withdraw",
    authorize: "Authorize",
    decline: "Decline",
    cancel: "Cancelar",
    save: "Guardar"
  },
  toast: {
    connected: "Google account connected",
    consentFailed: "Google did not connect: {error}",
    consentOpened: "Finish at Google, in the window that opened",
    levelsSaved: "Access updated",
    disconnected: "{email} disconnected",
    revocationPending: "{email} disconnected. Google could not be reached: Timon will revoke the access again.",
    agentsSaved: "Agents with {service} updated",
    agentsFailed: "Some agents were not updated: {error}",
    withdrawn: "{plugin} no longer has {email}",
    declined: "Request of {plugin} declined",
    granted: "{plugin} now has access"
  },
  loading: "Cargando…",
  page: {
    unknown: "No hay ninguna página registrada para {path}.",
    loading: "Cargando plugins…"
  },
  unknownError: "Algo salió mal."
};

// locales/fr.json
var fr_default = {
  name: "Google",
  title: "Google pour les agents",
  rowTitle: "Gmail, Agenda et Drive",
  breadcrumb: "Emplacement",
  breadcrumbRoot: "Connecteurs",
  levelFor: "Accès à {service}",
  service: {
    gmail: "Gmail",
    calendar: "Agenda",
    drive: "Drive"
  },
  level: {
    none: "Désactivé",
    read: "Lecture",
    draft: "Rédaction",
    organize: "Organisation",
    edit: "Modification"
  },
  levelHint: {
    gmail: {
      none: "Aucun accès",
      read: "Chercher et lire les e-mails",
      draft: "Écrire aussi des brouillons",
      organize: "Libeller, archiver et mettre à la corbeille aussi"
    },
    calendar: {
      none: "Aucun accès",
      read: "Lire les événements et les disponibilités",
      draft: "Créer et modifier aussi des événements"
    },
    drive: {
      none: "Aucun accès",
      read: "Chercher et lire les fichiers",
      draft: "Créer aussi des fichiers et les modifier"
    }
  },
  status: {
    misconfigured: "Client Google mal configuré",
    vaultOff: "Nécessite le coffre de secrets",
    reconnect: "{count, plural, one {# compte à reconnecter} other {# comptes à reconnecter}}",
    none: "Aucun compte connecté",
    accounts: "{count, plural, one {# compte connecté} other {# comptes connectés}}",
    testing: "Google demande de se reconnecter tous les 7 jours tant que l'accès de Timon est en cours d'examen"
  },
  section: {
    accounts: "Comptes",
    access: "Accès",
    agents: "Agents",
    plugins: "Plugins",
    account: "Compte"
  },
  account: {
    connected: "Connecté",
    partial: "Connecté, avec moins d'accès que demandé",
    noService: "Aucun service",
    gone: "Ce compte n'est plus connecté."
  },
  reconnect: {
    invalid_grant: "Reconnexion requise : Google a mis fin à l'accès",
    no_refresh_token: "Reconnexion requise : Google n'a pas donné d'accès durable",
    unauthorized: "Reconnexion requise : Google a refusé l'accès",
    client_changed: "Reconnexion requise : connecté depuis un autre build de Timon",
    generic: "Reconnexion requise"
  },
  state: {
    off: "Désactivé",
    notGranted: "Non accordé par Google",
    partial: "{level} seulement, {asked} n'a pas été accordé"
  },
  agents: {
    none: "Aucun agent",
    unavailable: "Non accordé par Google",
    title: "Agents avec {service} de {email}",
    noAgent: "Aucun agent à qui le donner pour l'instant."
  },
  plugins: {
    none: "Aucun plugin n'y a accès",
    withdrawTitle: "Retirer {email} à {plugin} ?"
  },
  disconnect: {
    row: "Déconnecter ce compte",
    status: "Révoque l'accès de Timon chez Google",
    title: "Déconnecter {email} ?",
    detail: "Google révoque l'accès de Timon. Les agents perdent aussitôt Gmail, Agenda et Drive, et ce qu'ils ont lu de ce compte est effacé de Timon. Les souvenirs écrits avant à partir de ce compte ne peuvent pas être retrouvés."
  },
  connect: {
    first: "Connecter un compte Google",
    another: "Connecter un autre compte",
    services: "Gmail, Agenda et Drive pour vos agents",
    misconfigured: "Vérifiez {setting} : ce n'est pas un client Google valide",
    vaultOff: "Activez d'abord le coffre de secrets",
    remote: "Google revient sur 127.0.0.1 : terminez sur l'ordinateur qui fait tourner Timon."
  },
  consent: {
    title: "{plugin} demande un compte Google",
    waiting: "En attente de votre réponse",
    request: "Demande",
    plugin: "Plugin",
    account: "Compte",
    anyAccount: "Le compte que vous choisirez chez Google",
    gone: "Cette demande a expiré ou a déjà reçu une réponse.",
    back: "Retour aux comptes",
    crumb: "Demande d'un plugin"
  },
  action: {
    connect: "Connecter",
    reconnect: "Reconnecter",
    disconnect: "Déconnecter",
    choose: "Choisir",
    withdraw: "Retirer",
    authorize: "Autoriser",
    decline: "Refuser",
    cancel: "Annuler",
    save: "Enregistrer"
  },
  toast: {
    connected: "Compte Google connecté",
    consentFailed: "Google n'a pas connecté le compte : {error}",
    consentOpened: "Terminez chez Google, dans la fenêtre ouverte",
    levelsSaved: "Accès mis à jour",
    disconnected: "{email} déconnecté",
    revocationPending: "{email} déconnecté. Google était injoignable : Timon révoquera l'accès de nouveau.",
    agentsSaved: "Agents avec {service} mis à jour",
    agentsFailed: "Certains agents n'ont pas été mis à jour : {error}",
    withdrawn: "{plugin} n'a plus {email}",
    declined: "Demande de {plugin} refusée",
    granted: "{plugin} a maintenant accès"
  },
  loading: "Chargement…",
  page: {
    unknown: "Aucune page n'est enregistrée pour {path}.",
    loading: "Chargement des plugins…"
  },
  unknownError: "Une erreur est survenue."
};

// locales/it.json
var it_default = {
  name: "Google",
  title: "Google for agents",
  rowTitle: "Gmail, Calendar and Drive",
  breadcrumb: "Location",
  breadcrumbRoot: "Connectors",
  levelFor: "Access to {service}",
  service: {
    gmail: "Gmail",
    calendar: "Calendar",
    drive: "Drive"
  },
  level: {
    none: "Off",
    read: "Read",
    draft: "Draft",
    organize: "Organize",
    edit: "Edit"
  },
  levelHint: {
    gmail: {
      none: "No access",
      read: "Search and read mail",
      draft: "Also write drafts",
      organize: "Also label, archive and trash"
    },
    calendar: {
      none: "No access",
      read: "Read events and free time",
      draft: "Also create and change events"
    },
    drive: {
      none: "No access",
      read: "Search and read files",
      draft: "Also create files and change them"
    }
  },
  status: {
    misconfigured: "Google client misconfigured",
    vaultOff: "Needs the secrets vault",
    reconnect: "{count, plural, one {# account to reconnect} other {# accounts to reconnect}}",
    none: "No account connected",
    accounts: "{count, plural, one {# account connected} other {# accounts connected}}",
    testing: "Google asks to reconnect every 7 days while Timon's access is in review"
  },
  section: {
    accounts: "Accounts",
    access: "Access",
    agents: "Agents",
    plugins: "Plugins",
    account: "Account"
  },
  account: {
    connected: "Connected",
    partial: "Connected, with less access than asked",
    noService: "No service",
    gone: "This account is not connected anymore."
  },
  reconnect: {
    invalid_grant: "Reconnect required: Google ended the access",
    no_refresh_token: "Reconnect required: Google gave no lasting access",
    unauthorized: "Reconnect required: Google refused the access",
    client_changed: "Reconnect required: connected from another Timon build",
    generic: "Reconnect required"
  },
  state: {
    off: "Off",
    notGranted: "Not granted by Google",
    partial: "{level} only, {asked} was not granted"
  },
  agents: {
    none: "No agent",
    unavailable: "Not granted by Google",
    title: "Agents with {service} of {email}",
    noAgent: "No agent to give it to yet."
  },
  plugins: {
    none: "No plugin has access",
    withdrawTitle: "Withdraw {email} from {plugin}?"
  },
  disconnect: {
    row: "Disconnect this account",
    status: "Revokes Timon's access at Google",
    title: "Disconnect {email}?",
    detail: "Google revokes Timon's access. Agents lose Gmail, Calendar and Drive at once, and what they read from this account is erased from Timon. Memory written from it before cannot be traced."
  },
  connect: {
    first: "Connect a Google account",
    another: "Connect another account",
    services: "Gmail, Calendar and Drive for your agents",
    misconfigured: "Check {setting}: it does not hold a valid Google client",
    vaultOff: "Turn the secrets vault on first",
    remote: "Google comes back to 127.0.0.1: finish on the computer that runs Timon."
  },
  consent: {
    title: "{plugin} asks for a Google account",
    waiting: "Waiting for your answer",
    request: "Request",
    plugin: "Plugin",
    account: "Account",
    anyAccount: "The account you choose at Google",
    gone: "This request has expired or was already answered.",
    back: "Back to the accounts",
    crumb: "Plugin request"
  },
  action: {
    connect: "Connect",
    reconnect: "Reconnect",
    disconnect: "Disconnect",
    choose: "Choose",
    withdraw: "Withdraw",
    authorize: "Authorize",
    decline: "Decline",
    cancel: "Annulla",
    save: "Salva"
  },
  toast: {
    connected: "Google account connected",
    consentFailed: "Google did not connect: {error}",
    consentOpened: "Finish at Google, in the window that opened",
    levelsSaved: "Access updated",
    disconnected: "{email} disconnected",
    revocationPending: "{email} disconnected. Google could not be reached: Timon will revoke the access again.",
    agentsSaved: "Agents with {service} updated",
    agentsFailed: "Some agents were not updated: {error}",
    withdrawn: "{plugin} no longer has {email}",
    declined: "Request of {plugin} declined",
    granted: "{plugin} now has access"
  },
  loading: "Caricamento…",
  page: {
    unknown: "Nessuna pagina è registrata per {path}.",
    loading: "Caricamento dei plugin…"
  },
  unknownError: "Qualcosa è andato storto."
};

// locales/ja.json
var ja_default = {
  name: "Google",
  title: "Google for agents",
  rowTitle: "Gmail, Calendar and Drive",
  breadcrumb: "Location",
  breadcrumbRoot: "Connectors",
  levelFor: "Access to {service}",
  service: {
    gmail: "Gmail",
    calendar: "Calendar",
    drive: "Drive"
  },
  level: {
    none: "Off",
    read: "Read",
    draft: "Draft",
    organize: "Organize",
    edit: "Edit"
  },
  levelHint: {
    gmail: {
      none: "No access",
      read: "Search and read mail",
      draft: "Also write drafts",
      organize: "Also label, archive and trash"
    },
    calendar: {
      none: "No access",
      read: "Read events and free time",
      draft: "Also create and change events"
    },
    drive: {
      none: "No access",
      read: "Search and read files",
      draft: "Also create files and change them"
    }
  },
  status: {
    misconfigured: "Google client misconfigured",
    vaultOff: "Needs the secrets vault",
    reconnect: "{count, plural, one {# account to reconnect} other {# accounts to reconnect}}",
    none: "No account connected",
    accounts: "{count, plural, one {# account connected} other {# accounts connected}}",
    testing: "Google asks to reconnect every 7 days while Timon's access is in review"
  },
  section: {
    accounts: "Accounts",
    access: "Access",
    agents: "Agents",
    plugins: "Plugins",
    account: "Account"
  },
  account: {
    connected: "Connected",
    partial: "Connected, with less access than asked",
    noService: "No service",
    gone: "This account is not connected anymore."
  },
  reconnect: {
    invalid_grant: "Reconnect required: Google ended the access",
    no_refresh_token: "Reconnect required: Google gave no lasting access",
    unauthorized: "Reconnect required: Google refused the access",
    client_changed: "Reconnect required: connected from another Timon build",
    generic: "Reconnect required"
  },
  state: {
    off: "Off",
    notGranted: "Not granted by Google",
    partial: "{level} only, {asked} was not granted"
  },
  agents: {
    none: "No agent",
    unavailable: "Not granted by Google",
    title: "Agents with {service} of {email}",
    noAgent: "No agent to give it to yet."
  },
  plugins: {
    none: "No plugin has access",
    withdrawTitle: "Withdraw {email} from {plugin}?"
  },
  disconnect: {
    row: "Disconnect this account",
    status: "Revokes Timon's access at Google",
    title: "Disconnect {email}?",
    detail: "Google revokes Timon's access. Agents lose Gmail, Calendar and Drive at once, and what they read from this account is erased from Timon. Memory written from it before cannot be traced."
  },
  connect: {
    first: "Connect a Google account",
    another: "Connect another account",
    services: "Gmail, Calendar and Drive for your agents",
    misconfigured: "Check {setting}: it does not hold a valid Google client",
    vaultOff: "Turn the secrets vault on first",
    remote: "Google comes back to 127.0.0.1: finish on the computer that runs Timon."
  },
  consent: {
    title: "{plugin} asks for a Google account",
    waiting: "Waiting for your answer",
    request: "Request",
    plugin: "Plugin",
    account: "Account",
    anyAccount: "The account you choose at Google",
    gone: "This request has expired or was already answered.",
    back: "Back to the accounts",
    crumb: "Plugin request"
  },
  action: {
    connect: "Connect",
    reconnect: "Reconnect",
    disconnect: "Disconnect",
    choose: "Choose",
    withdraw: "Withdraw",
    authorize: "Authorize",
    decline: "Decline",
    cancel: "キャンセル",
    save: "保存"
  },
  toast: {
    connected: "Google account connected",
    consentFailed: "Google did not connect: {error}",
    consentOpened: "Finish at Google, in the window that opened",
    levelsSaved: "Access updated",
    disconnected: "{email} disconnected",
    revocationPending: "{email} disconnected. Google could not be reached: Timon will revoke the access again.",
    agentsSaved: "Agents with {service} updated",
    agentsFailed: "Some agents were not updated: {error}",
    withdrawn: "{plugin} no longer has {email}",
    declined: "Request of {plugin} declined",
    granted: "{plugin} now has access"
  },
  loading: "読み込み中…",
  page: {
    unknown: "{path} に登録されたページはありません。",
    loading: "プラグインを読み込み中…"
  },
  unknownError: "問題が発生しました。"
};

// locales/ko.json
var ko_default = {
  name: "Google",
  title: "Google for agents",
  rowTitle: "Gmail, Calendar and Drive",
  breadcrumb: "Location",
  breadcrumbRoot: "Connectors",
  levelFor: "Access to {service}",
  service: {
    gmail: "Gmail",
    calendar: "Calendar",
    drive: "Drive"
  },
  level: {
    none: "Off",
    read: "Read",
    draft: "Draft",
    organize: "Organize",
    edit: "Edit"
  },
  levelHint: {
    gmail: {
      none: "No access",
      read: "Search and read mail",
      draft: "Also write drafts",
      organize: "Also label, archive and trash"
    },
    calendar: {
      none: "No access",
      read: "Read events and free time",
      draft: "Also create and change events"
    },
    drive: {
      none: "No access",
      read: "Search and read files",
      draft: "Also create files and change them"
    }
  },
  status: {
    misconfigured: "Google client misconfigured",
    vaultOff: "Needs the secrets vault",
    reconnect: "{count, plural, one {# account to reconnect} other {# accounts to reconnect}}",
    none: "No account connected",
    accounts: "{count, plural, one {# account connected} other {# accounts connected}}",
    testing: "Google asks to reconnect every 7 days while Timon's access is in review"
  },
  section: {
    accounts: "Accounts",
    access: "Access",
    agents: "Agents",
    plugins: "Plugins",
    account: "Account"
  },
  account: {
    connected: "Connected",
    partial: "Connected, with less access than asked",
    noService: "No service",
    gone: "This account is not connected anymore."
  },
  reconnect: {
    invalid_grant: "Reconnect required: Google ended the access",
    no_refresh_token: "Reconnect required: Google gave no lasting access",
    unauthorized: "Reconnect required: Google refused the access",
    client_changed: "Reconnect required: connected from another Timon build",
    generic: "Reconnect required"
  },
  state: {
    off: "Off",
    notGranted: "Not granted by Google",
    partial: "{level} only, {asked} was not granted"
  },
  agents: {
    none: "No agent",
    unavailable: "Not granted by Google",
    title: "Agents with {service} of {email}",
    noAgent: "No agent to give it to yet."
  },
  plugins: {
    none: "No plugin has access",
    withdrawTitle: "Withdraw {email} from {plugin}?"
  },
  disconnect: {
    row: "Disconnect this account",
    status: "Revokes Timon's access at Google",
    title: "Disconnect {email}?",
    detail: "Google revokes Timon's access. Agents lose Gmail, Calendar and Drive at once, and what they read from this account is erased from Timon. Memory written from it before cannot be traced."
  },
  connect: {
    first: "Connect a Google account",
    another: "Connect another account",
    services: "Gmail, Calendar and Drive for your agents",
    misconfigured: "Check {setting}: it does not hold a valid Google client",
    vaultOff: "Turn the secrets vault on first",
    remote: "Google comes back to 127.0.0.1: finish on the computer that runs Timon."
  },
  consent: {
    title: "{plugin} asks for a Google account",
    waiting: "Waiting for your answer",
    request: "Request",
    plugin: "Plugin",
    account: "Account",
    anyAccount: "The account you choose at Google",
    gone: "This request has expired or was already answered.",
    back: "Back to the accounts",
    crumb: "Plugin request"
  },
  action: {
    connect: "Connect",
    reconnect: "Reconnect",
    disconnect: "Disconnect",
    choose: "Choose",
    withdraw: "Withdraw",
    authorize: "Authorize",
    decline: "Decline",
    cancel: "취소",
    save: "저장"
  },
  toast: {
    connected: "Google account connected",
    consentFailed: "Google did not connect: {error}",
    consentOpened: "Finish at Google, in the window that opened",
    levelsSaved: "Access updated",
    disconnected: "{email} disconnected",
    revocationPending: "{email} disconnected. Google could not be reached: Timon will revoke the access again.",
    agentsSaved: "Agents with {service} updated",
    agentsFailed: "Some agents were not updated: {error}",
    withdrawn: "{plugin} no longer has {email}",
    declined: "Request of {plugin} declined",
    granted: "{plugin} now has access"
  },
  loading: "불러오는 중…",
  page: {
    unknown: "{path}에 등록된 페이지가 없습니다.",
    loading: "플러그인 불러오는 중…"
  },
  unknownError: "문제가 발생했습니다."
};

// locales/nl.json
var nl_default = {
  name: "Google",
  title: "Google for agents",
  rowTitle: "Gmail, Calendar and Drive",
  breadcrumb: "Location",
  breadcrumbRoot: "Connectors",
  levelFor: "Access to {service}",
  service: {
    gmail: "Gmail",
    calendar: "Calendar",
    drive: "Drive"
  },
  level: {
    none: "Off",
    read: "Read",
    draft: "Draft",
    organize: "Organize",
    edit: "Edit"
  },
  levelHint: {
    gmail: {
      none: "No access",
      read: "Search and read mail",
      draft: "Also write drafts",
      organize: "Also label, archive and trash"
    },
    calendar: {
      none: "No access",
      read: "Read events and free time",
      draft: "Also create and change events"
    },
    drive: {
      none: "No access",
      read: "Search and read files",
      draft: "Also create files and change them"
    }
  },
  status: {
    misconfigured: "Google client misconfigured",
    vaultOff: "Needs the secrets vault",
    reconnect: "{count, plural, one {# account to reconnect} other {# accounts to reconnect}}",
    none: "No account connected",
    accounts: "{count, plural, one {# account connected} other {# accounts connected}}",
    testing: "Google asks to reconnect every 7 days while Timon's access is in review"
  },
  section: {
    accounts: "Accounts",
    access: "Access",
    agents: "Agents",
    plugins: "Plugins",
    account: "Account"
  },
  account: {
    connected: "Connected",
    partial: "Connected, with less access than asked",
    noService: "No service",
    gone: "This account is not connected anymore."
  },
  reconnect: {
    invalid_grant: "Reconnect required: Google ended the access",
    no_refresh_token: "Reconnect required: Google gave no lasting access",
    unauthorized: "Reconnect required: Google refused the access",
    client_changed: "Reconnect required: connected from another Timon build",
    generic: "Reconnect required"
  },
  state: {
    off: "Off",
    notGranted: "Not granted by Google",
    partial: "{level} only, {asked} was not granted"
  },
  agents: {
    none: "No agent",
    unavailable: "Not granted by Google",
    title: "Agents with {service} of {email}",
    noAgent: "No agent to give it to yet."
  },
  plugins: {
    none: "No plugin has access",
    withdrawTitle: "Withdraw {email} from {plugin}?"
  },
  disconnect: {
    row: "Disconnect this account",
    status: "Revokes Timon's access at Google",
    title: "Disconnect {email}?",
    detail: "Google revokes Timon's access. Agents lose Gmail, Calendar and Drive at once, and what they read from this account is erased from Timon. Memory written from it before cannot be traced."
  },
  connect: {
    first: "Connect a Google account",
    another: "Connect another account",
    services: "Gmail, Calendar and Drive for your agents",
    misconfigured: "Check {setting}: it does not hold a valid Google client",
    vaultOff: "Turn the secrets vault on first",
    remote: "Google comes back to 127.0.0.1: finish on the computer that runs Timon."
  },
  consent: {
    title: "{plugin} asks for a Google account",
    waiting: "Waiting for your answer",
    request: "Request",
    plugin: "Plugin",
    account: "Account",
    anyAccount: "The account you choose at Google",
    gone: "This request has expired or was already answered.",
    back: "Back to the accounts",
    crumb: "Plugin request"
  },
  action: {
    connect: "Connect",
    reconnect: "Reconnect",
    disconnect: "Disconnect",
    choose: "Choose",
    withdraw: "Withdraw",
    authorize: "Authorize",
    decline: "Decline",
    cancel: "Annuleren",
    save: "Opslaan"
  },
  toast: {
    connected: "Google account connected",
    consentFailed: "Google did not connect: {error}",
    consentOpened: "Finish at Google, in the window that opened",
    levelsSaved: "Access updated",
    disconnected: "{email} disconnected",
    revocationPending: "{email} disconnected. Google could not be reached: Timon will revoke the access again.",
    agentsSaved: "Agents with {service} updated",
    agentsFailed: "Some agents were not updated: {error}",
    withdrawn: "{plugin} no longer has {email}",
    declined: "Request of {plugin} declined",
    granted: "{plugin} now has access"
  },
  loading: "Laden…",
  page: {
    unknown: "Er is geen pagina geregistreerd voor {path}.",
    loading: "Plug-ins laden…"
  },
  unknownError: "Er ging iets mis."
};

// locales/pl.json
var pl_default = {
  name: "Google",
  title: "Google for agents",
  rowTitle: "Gmail, Calendar and Drive",
  breadcrumb: "Location",
  breadcrumbRoot: "Connectors",
  levelFor: "Access to {service}",
  service: {
    gmail: "Gmail",
    calendar: "Calendar",
    drive: "Drive"
  },
  level: {
    none: "Off",
    read: "Read",
    draft: "Draft",
    organize: "Organize",
    edit: "Edit"
  },
  levelHint: {
    gmail: {
      none: "No access",
      read: "Search and read mail",
      draft: "Also write drafts",
      organize: "Also label, archive and trash"
    },
    calendar: {
      none: "No access",
      read: "Read events and free time",
      draft: "Also create and change events"
    },
    drive: {
      none: "No access",
      read: "Search and read files",
      draft: "Also create files and change them"
    }
  },
  status: {
    misconfigured: "Google client misconfigured",
    vaultOff: "Needs the secrets vault",
    reconnect: "{count, plural, one {# account to reconnect} other {# accounts to reconnect}}",
    none: "No account connected",
    accounts: "{count, plural, one {# account connected} other {# accounts connected}}",
    testing: "Google asks to reconnect every 7 days while Timon's access is in review"
  },
  section: {
    accounts: "Accounts",
    access: "Access",
    agents: "Agents",
    plugins: "Plugins",
    account: "Account"
  },
  account: {
    connected: "Connected",
    partial: "Connected, with less access than asked",
    noService: "No service",
    gone: "This account is not connected anymore."
  },
  reconnect: {
    invalid_grant: "Reconnect required: Google ended the access",
    no_refresh_token: "Reconnect required: Google gave no lasting access",
    unauthorized: "Reconnect required: Google refused the access",
    client_changed: "Reconnect required: connected from another Timon build",
    generic: "Reconnect required"
  },
  state: {
    off: "Off",
    notGranted: "Not granted by Google",
    partial: "{level} only, {asked} was not granted"
  },
  agents: {
    none: "No agent",
    unavailable: "Not granted by Google",
    title: "Agents with {service} of {email}",
    noAgent: "No agent to give it to yet."
  },
  plugins: {
    none: "No plugin has access",
    withdrawTitle: "Withdraw {email} from {plugin}?"
  },
  disconnect: {
    row: "Disconnect this account",
    status: "Revokes Timon's access at Google",
    title: "Disconnect {email}?",
    detail: "Google revokes Timon's access. Agents lose Gmail, Calendar and Drive at once, and what they read from this account is erased from Timon. Memory written from it before cannot be traced."
  },
  connect: {
    first: "Connect a Google account",
    another: "Connect another account",
    services: "Gmail, Calendar and Drive for your agents",
    misconfigured: "Check {setting}: it does not hold a valid Google client",
    vaultOff: "Turn the secrets vault on first",
    remote: "Google comes back to 127.0.0.1: finish on the computer that runs Timon."
  },
  consent: {
    title: "{plugin} asks for a Google account",
    waiting: "Waiting for your answer",
    request: "Request",
    plugin: "Plugin",
    account: "Account",
    anyAccount: "The account you choose at Google",
    gone: "This request has expired or was already answered.",
    back: "Back to the accounts",
    crumb: "Plugin request"
  },
  action: {
    connect: "Connect",
    reconnect: "Reconnect",
    disconnect: "Disconnect",
    choose: "Choose",
    withdraw: "Withdraw",
    authorize: "Authorize",
    decline: "Decline",
    cancel: "Anuluj",
    save: "Zapisz"
  },
  toast: {
    connected: "Google account connected",
    consentFailed: "Google did not connect: {error}",
    consentOpened: "Finish at Google, in the window that opened",
    levelsSaved: "Access updated",
    disconnected: "{email} disconnected",
    revocationPending: "{email} disconnected. Google could not be reached: Timon will revoke the access again.",
    agentsSaved: "Agents with {service} updated",
    agentsFailed: "Some agents were not updated: {error}",
    withdrawn: "{plugin} no longer has {email}",
    declined: "Request of {plugin} declined",
    granted: "{plugin} now has access"
  },
  loading: "Wczytywanie…",
  page: {
    unknown: "Dla {path} nie zarejestrowano żadnej strony.",
    loading: "Wczytywanie wtyczek…"
  },
  unknownError: "Coś poszło nie tak."
};

// locales/pt-BR.json
var pt_BR_default = {
  name: "Google",
  title: "Google for agents",
  rowTitle: "Gmail, Calendar and Drive",
  breadcrumb: "Location",
  breadcrumbRoot: "Connectors",
  levelFor: "Access to {service}",
  service: {
    gmail: "Gmail",
    calendar: "Calendar",
    drive: "Drive"
  },
  level: {
    none: "Off",
    read: "Read",
    draft: "Draft",
    organize: "Organize",
    edit: "Edit"
  },
  levelHint: {
    gmail: {
      none: "No access",
      read: "Search and read mail",
      draft: "Also write drafts",
      organize: "Also label, archive and trash"
    },
    calendar: {
      none: "No access",
      read: "Read events and free time",
      draft: "Also create and change events"
    },
    drive: {
      none: "No access",
      read: "Search and read files",
      draft: "Also create files and change them"
    }
  },
  status: {
    misconfigured: "Google client misconfigured",
    vaultOff: "Needs the secrets vault",
    reconnect: "{count, plural, one {# account to reconnect} other {# accounts to reconnect}}",
    none: "No account connected",
    accounts: "{count, plural, one {# account connected} other {# accounts connected}}",
    testing: "Google asks to reconnect every 7 days while Timon's access is in review"
  },
  section: {
    accounts: "Accounts",
    access: "Access",
    agents: "Agents",
    plugins: "Plugins",
    account: "Account"
  },
  account: {
    connected: "Connected",
    partial: "Connected, with less access than asked",
    noService: "No service",
    gone: "This account is not connected anymore."
  },
  reconnect: {
    invalid_grant: "Reconnect required: Google ended the access",
    no_refresh_token: "Reconnect required: Google gave no lasting access",
    unauthorized: "Reconnect required: Google refused the access",
    client_changed: "Reconnect required: connected from another Timon build",
    generic: "Reconnect required"
  },
  state: {
    off: "Off",
    notGranted: "Not granted by Google",
    partial: "{level} only, {asked} was not granted"
  },
  agents: {
    none: "No agent",
    unavailable: "Not granted by Google",
    title: "Agents with {service} of {email}",
    noAgent: "No agent to give it to yet."
  },
  plugins: {
    none: "No plugin has access",
    withdrawTitle: "Withdraw {email} from {plugin}?"
  },
  disconnect: {
    row: "Disconnect this account",
    status: "Revokes Timon's access at Google",
    title: "Disconnect {email}?",
    detail: "Google revokes Timon's access. Agents lose Gmail, Calendar and Drive at once, and what they read from this account is erased from Timon. Memory written from it before cannot be traced."
  },
  connect: {
    first: "Connect a Google account",
    another: "Connect another account",
    services: "Gmail, Calendar and Drive for your agents",
    misconfigured: "Check {setting}: it does not hold a valid Google client",
    vaultOff: "Turn the secrets vault on first",
    remote: "Google comes back to 127.0.0.1: finish on the computer that runs Timon."
  },
  consent: {
    title: "{plugin} asks for a Google account",
    waiting: "Waiting for your answer",
    request: "Request",
    plugin: "Plugin",
    account: "Account",
    anyAccount: "The account you choose at Google",
    gone: "This request has expired or was already answered.",
    back: "Back to the accounts",
    crumb: "Plugin request"
  },
  action: {
    connect: "Connect",
    reconnect: "Reconnect",
    disconnect: "Disconnect",
    choose: "Choose",
    withdraw: "Withdraw",
    authorize: "Authorize",
    decline: "Decline",
    cancel: "Cancelar",
    save: "Salvar"
  },
  toast: {
    connected: "Google account connected",
    consentFailed: "Google did not connect: {error}",
    consentOpened: "Finish at Google, in the window that opened",
    levelsSaved: "Access updated",
    disconnected: "{email} disconnected",
    revocationPending: "{email} disconnected. Google could not be reached: Timon will revoke the access again.",
    agentsSaved: "Agents with {service} updated",
    agentsFailed: "Some agents were not updated: {error}",
    withdrawn: "{plugin} no longer has {email}",
    declined: "Request of {plugin} declined",
    granted: "{plugin} now has access"
  },
  loading: "Carregando…",
  page: {
    unknown: "Nenhuma página está registrada para {path}.",
    loading: "Carregando plugins…"
  },
  unknownError: "Algo deu errado."
};

// locales/zh-CN.json
var zh_CN_default = {
  name: "Google",
  title: "Google for agents",
  rowTitle: "Gmail, Calendar and Drive",
  breadcrumb: "Location",
  breadcrumbRoot: "Connectors",
  levelFor: "Access to {service}",
  service: {
    gmail: "Gmail",
    calendar: "Calendar",
    drive: "Drive"
  },
  level: {
    none: "Off",
    read: "Read",
    draft: "Draft",
    organize: "Organize",
    edit: "Edit"
  },
  levelHint: {
    gmail: {
      none: "No access",
      read: "Search and read mail",
      draft: "Also write drafts",
      organize: "Also label, archive and trash"
    },
    calendar: {
      none: "No access",
      read: "Read events and free time",
      draft: "Also create and change events"
    },
    drive: {
      none: "No access",
      read: "Search and read files",
      draft: "Also create files and change them"
    }
  },
  status: {
    misconfigured: "Google client misconfigured",
    vaultOff: "Needs the secrets vault",
    reconnect: "{count, plural, one {# account to reconnect} other {# accounts to reconnect}}",
    none: "No account connected",
    accounts: "{count, plural, one {# account connected} other {# accounts connected}}",
    testing: "Google asks to reconnect every 7 days while Timon's access is in review"
  },
  section: {
    accounts: "Accounts",
    access: "Access",
    agents: "Agents",
    plugins: "Plugins",
    account: "Account"
  },
  account: {
    connected: "Connected",
    partial: "Connected, with less access than asked",
    noService: "No service",
    gone: "This account is not connected anymore."
  },
  reconnect: {
    invalid_grant: "Reconnect required: Google ended the access",
    no_refresh_token: "Reconnect required: Google gave no lasting access",
    unauthorized: "Reconnect required: Google refused the access",
    client_changed: "Reconnect required: connected from another Timon build",
    generic: "Reconnect required"
  },
  state: {
    off: "Off",
    notGranted: "Not granted by Google",
    partial: "{level} only, {asked} was not granted"
  },
  agents: {
    none: "No agent",
    unavailable: "Not granted by Google",
    title: "Agents with {service} of {email}",
    noAgent: "No agent to give it to yet."
  },
  plugins: {
    none: "No plugin has access",
    withdrawTitle: "Withdraw {email} from {plugin}?"
  },
  disconnect: {
    row: "Disconnect this account",
    status: "Revokes Timon's access at Google",
    title: "Disconnect {email}?",
    detail: "Google revokes Timon's access. Agents lose Gmail, Calendar and Drive at once, and what they read from this account is erased from Timon. Memory written from it before cannot be traced."
  },
  connect: {
    first: "Connect a Google account",
    another: "Connect another account",
    services: "Gmail, Calendar and Drive for your agents",
    misconfigured: "Check {setting}: it does not hold a valid Google client",
    vaultOff: "Turn the secrets vault on first",
    remote: "Google comes back to 127.0.0.1: finish on the computer that runs Timon."
  },
  consent: {
    title: "{plugin} asks for a Google account",
    waiting: "Waiting for your answer",
    request: "Request",
    plugin: "Plugin",
    account: "Account",
    anyAccount: "The account you choose at Google",
    gone: "This request has expired or was already answered.",
    back: "Back to the accounts",
    crumb: "Plugin request"
  },
  action: {
    connect: "Connect",
    reconnect: "Reconnect",
    disconnect: "Disconnect",
    choose: "Choose",
    withdraw: "Withdraw",
    authorize: "Authorize",
    decline: "Decline",
    cancel: "取消",
    save: "保存"
  },
  toast: {
    connected: "Google account connected",
    consentFailed: "Google did not connect: {error}",
    consentOpened: "Finish at Google, in the window that opened",
    levelsSaved: "Access updated",
    disconnected: "{email} disconnected",
    revocationPending: "{email} disconnected. Google could not be reached: Timon will revoke the access again.",
    agentsSaved: "Agents with {service} updated",
    agentsFailed: "Some agents were not updated: {error}",
    withdrawn: "{plugin} no longer has {email}",
    declined: "Request of {plugin} declined",
    granted: "{plugin} now has access"
  },
  loading: "正在加载…",
  page: {
    unknown: "没有为 {path} 注册页面。",
    loading: "正在加载插件…"
  },
  unknownError: "出现了问题。"
};

// src/strings.ts
var t = createTranslator({ de: de_default, en: en_default, es: es_default, fr: fr_default, it: it_default, ja: ja_default, ko: ko_default, nl: nl_default, pl: pl_default, "pt-BR": pt_BR_default, "zh-CN": zh_CN_default });

// src/api.ts
import { useCallback, useEffect, useRef, useState } from "react";
import { apiErrorMessage } from "@timon/system";
var GoogleCallError = class extends Error {
  constructor(message, status, code) {
    super(message);
    this.status = status;
    this.code = code;
    this.name = "GoogleCallError";
  }
  status;
  code;
};
async function call(method, path, body) {
  const init = { method, cache: "no-store" };
  if (body !== void 0) {
    init.headers = { "content-type": "application/json" };
    init.body = JSON.stringify(body);
  }
  const r = await fetch(path, init);
  const json = await r.json().catch(() => null);
  if (!r.ok) {
    const code = json && typeof json === "object" && typeof json.code === "string" ? json.code : null;
    throw new GoogleCallError(apiErrorMessage(json, { status: r.status }).slice(0, 200), r.status, code);
  }
  return json;
}
var ACCOUNTS = "/api/ui/google/accounts";
function accountPath(id) {
  return `${ACCOUNTS}/${encodeURIComponent(id)}`;
}
var googleApi = {
  accounts: () => call("GET", ACCOUNTS),
  /** Every service at its highest level: the account keeps what the person leaves ticked at Google. */
  connect: () => call("POST", ACCOUNTS, { return_path: GOOGLE_CONNECTOR_ROUTE }),
  /** Without `levels`: the account's current ones, i.e. a reconnect. */
  setLevels: (id, levels) => call(
    "POST",
    `${accountPath(id)}/scopes`,
    levels ? { levels, return_path: GOOGLE_CONNECTOR_ROUTE } : { return_path: GOOGLE_CONNECTOR_ROUTE }
  ),
  disconnect: (id) => call("DELETE", accountPath(id)),
  plugins: (id) => call("GET", `${accountPath(id)}/plugins`),
  withdraw: (id, plugin) => call("DELETE", `${accountPath(id)}/plugins/${encodeURIComponent(plugin)}`),
  consent: (id) => call("GET", `/api/ui/google/consents/${encodeURIComponent(id)}`),
  /** `authorize_url: null`: Google had already granted these scopes, the plugin is granted at once. */
  authorize: (id) => call("POST", `/api/ui/google/consents/${encodeURIComponent(id)}`, { return_path: GOOGLE_CONNECTOR_ROUTE }),
  decline: (id) => call("DELETE", `/api/ui/google/consents/${encodeURIComponent(id)}`),
  agents: async () => (await call("GET", "/api/ui/agents")).agents ?? [],
  setAgentServers: (name, servers) => call("PATCH", `/api/ui/agents/${encodeURIComponent(name)}/config`, { mcp_servers: servers })
};
function openConsent(url) {
  window.open(url, "_blank", "noopener,noreferrer");
}
var POLL_MS = 1e4;
function useGoogleAccounts() {
  const [state, setState] = useState({ kind: "loading" });
  const mounted = useRef(true);
  const refresh = useCallback(async () => {
    try {
      const answer = await googleApi.accounts();
      if (mounted.current) setState({ kind: "ready", answer });
    } catch (err) {
      if (mounted.current) setState((prev) => prev.kind === "ready" ? prev : { kind: "failed", message: err.message });
    }
  }, []);
  useEffect(() => {
    mounted.current = true;
    void refresh();
    const timer = setInterval(() => {
      void refresh();
    }, POLL_MS);
    let channel = null;
    try {
      channel = new BroadcastChannel("timon-mcp-oauth");
      channel.onmessage = () => {
        void refresh();
      };
    } catch {
    }
    return () => {
      mounted.current = false;
      clearInterval(timer);
      channel?.close();
    };
  }, [refresh]);
  return { state, refresh };
}

// src/status.ts
function connectorStatus(answer) {
  const { connector, accounts } = answer;
  if (!connector.available) return { tone: "action", text: t("status.misconfigured") };
  if (!connector.vault) return { tone: "action", text: t("status.vaultOff") };
  const reconnect = accounts.filter((a) => a.state === "reconnect_required").length;
  if (reconnect > 0) return { tone: "action", text: t("status.reconnect", { count: reconnect }) };
  if (accounts.length === 0) return { tone: "off", text: t("status.none") };
  return { tone: "ready", text: t("status.accounts", { count: accounts.length }) };
}

// src/parts.tsx
import { createElement as createElement4 } from "react";
import { Button, cn, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@timon/ui";

// src/portal-scope.tsx
import { Fragment, createElement as createElement3 } from "react";
import { scopedToPackage } from "@timon/system";
var PortalScope = scopedToPackage("google-connector", ({ children }) => /* @__PURE__ */ createElement3(Fragment, null, children));

// src/parts.tsx
function GoogleMark({ className }) {
  return /* @__PURE__ */ createElement4("svg", { viewBox: "0 0 48 48", "aria-hidden": true, className }, /* @__PURE__ */ createElement4("path", { fill: "#EA4335", d: "M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" }), /* @__PURE__ */ createElement4("path", { fill: "#4285F4", d: "M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" }), /* @__PURE__ */ createElement4("path", { fill: "#FBBC05", d: "M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" }), /* @__PURE__ */ createElement4("path", { fill: "#34A853", d: "M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" }));
}
var SERVICE_ICONS = { gmail: Mail, calendar: CalendarDays, drive: HardDrive };
function ServiceIcon({ service, className }) {
  const Icon2 = SERVICE_ICONS[service];
  return /* @__PURE__ */ createElement4(Icon2, { "aria-hidden": true, className: cn("size-4", className) });
}
function serviceName(service) {
  return t(`service.${service}`);
}
function levelName(service, level) {
  return t(levelKey(service, level));
}
function levelHint(service, level) {
  const shown = shownLevel(service, level);
  return t(`levelHint.${service}.${shown}`);
}
function LevelMenu({ service, value, disabled, onChoose }) {
  const current = shownLevel(service, value);
  const label = t("levelFor", { service: serviceName(service) });
  return /* @__PURE__ */ createElement4(DropdownMenu, { modal: false }, /* @__PURE__ */ createElement4(DropdownMenuTrigger, { asChild: true }, /* @__PURE__ */ createElement4(
    Button,
    {
      type: "button",
      variant: "outline",
      size: "sm",
      disabled,
      "aria-label": label,
      title: label,
      "data-level-menu": service,
      className: "h-8 gap-1.5"
    },
    levelName(service, current),
    /* @__PURE__ */ createElement4(ChevronDown, { "aria-hidden": true, className: "size-3.5" })
  )), /* @__PURE__ */ createElement4(DropdownMenuContent, { align: "end", style: { minWidth: "14rem" } }, /* @__PURE__ */ createElement4(PortalScope, null, serviceLevels(service).map((level) => /* @__PURE__ */ createElement4(
    DropdownMenuItem,
    {
      key: level,
      "data-level": level,
      onSelect: () => {
        if (level !== current) onChoose(level);
      },
      className: "items-start"
    },
    /* @__PURE__ */ createElement4(Check, { "aria-hidden": true, className: cn("mt-0.5", level === current ? "opacity-100" : "opacity-0") }),
    /* @__PURE__ */ createElement4("span", { className: "flex min-w-0 flex-col" }, /* @__PURE__ */ createElement4("span", null, levelName(service, level)), /* @__PURE__ */ createElement4("span", { className: "text-xs opacity-70" }, levelHint(service, level)))
  )))));
}
function GoogleBreadcrumb({ trail }) {
  return /* @__PURE__ */ createElement4("nav", { "aria-label": t("breadcrumb"), className: "flex min-w-0 items-center gap-1 text-[13px]" }, trail.map((step, i) => {
    const last = i === trail.length - 1;
    return /* @__PURE__ */ createElement4("span", { key: `${i}:${step.label}`, className: "flex min-w-0 items-center gap-1" }, i > 0 ? /* @__PURE__ */ createElement4(ChevronRight, { "aria-hidden": true, className: "size-3.5 shrink-0 text-muted-foreground" }) : null, last || !step.onClick ? /* @__PURE__ */ createElement4("span", { "aria-current": last ? "page" : void 0, className: cn("min-w-0 truncate", last && "font-medium") }, step.label) : /* @__PURE__ */ createElement4(
      "button",
      {
        type: "button",
        onClick: step.onClick,
        className: "rounded px-1 text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
      },
      step.label
    ));
  }));
}
function GoogleHeader({ mark, title, status, action }) {
  return /* @__PURE__ */ createElement4("header", { className: "flex items-center gap-4" }, /* @__PURE__ */ createElement4("span", { className: "flex size-12 shrink-0 items-center justify-center rounded-xl bg-muted" }, mark), /* @__PURE__ */ createElement4("div", { className: "min-w-0 flex-1 space-y-1" }, /* @__PURE__ */ createElement4("h3", { className: "m-0 truncate text-lg font-semibold" }, title), /* @__PURE__ */ createElement4("div", { className: "flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1" }, status)), action ? /* @__PURE__ */ createElement4("div", { className: "shrink-0" }, action) : null);
}
function AccountInitial({ email }) {
  return /* @__PURE__ */ createElement4("span", { "aria-hidden": true, className: "flex size-8 items-center justify-center rounded-full bg-background text-[13px] font-semibold uppercase" }, email.slice(0, 1));
}

export {
  ChevronRight,
  t,
  GoogleCallError,
  googleApi,
  openConsent,
  useGoogleAccounts,
  connectorStatus,
  PortalScope,
  GoogleMark,
  ServiceIcon,
  serviceName,
  levelName,
  LevelMenu,
  GoogleBreadcrumb,
  GoogleHeader,
  AccountInitial
};
