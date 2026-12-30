// src/client.tsx
import { createElement as createElement4, useSyncExternalStore } from "react";
import { installPackageStyles, scopedToPackage } from "@timon/system";
import { onAccountChange } from "@timon/ui";

// timon:styles
var styles_default = ":where([data-timon-in-blank-widget]) .sr-only, :where([data-timon-in-blank-widget]).sr-only {\nposition: absolute;\nwidth: 1px;\nheight: 1px;\npadding: 0;\nmargin: -1px;\noverflow: hidden;\nclip: rect(0, 0, 0, 0);\nwhite-space: nowrap;\nborder-width: 0\n}\n:where([data-timon-in-blank-widget]) .mx-3, :where([data-timon-in-blank-widget]).mx-3 {\nmargin-left: 0.75rem;\nmargin-right: 0.75rem\n}\n:where([data-timon-in-blank-widget]) .ml-auto, :where([data-timon-in-blank-widget]).ml-auto {\nmargin-left: auto\n}\n:where([data-timon-in-blank-widget]) .mt-2, :where([data-timon-in-blank-widget]).mt-2 {\nmargin-top: 0.5rem\n}\n:where([data-timon-in-blank-widget]) .flex, :where([data-timon-in-blank-widget]).flex {\ndisplay: flex\n}\n:where([data-timon-in-blank-widget]) .hidden, :where([data-timon-in-blank-widget]).hidden {\ndisplay: none\n}\n:where([data-timon-in-blank-widget]) .size-3, :where([data-timon-in-blank-widget]).size-3 {\nwidth: 0.75rem;\nheight: 0.75rem\n}\n:where([data-timon-in-blank-widget]) .size-3\\.5, :where([data-timon-in-blank-widget]).size-3\\.5 {\nwidth: 0.875rem;\nheight: 0.875rem\n}\n:where([data-timon-in-blank-widget]) .h-7, :where([data-timon-in-blank-widget]).h-7 {\nheight: 1.75rem\n}\n:where([data-timon-in-blank-widget]) .h-8, :where([data-timon-in-blank-widget]).h-8 {\nheight: 2rem\n}\n:where([data-timon-in-blank-widget]) .h-full, :where([data-timon-in-blank-widget]).h-full {\nheight: 100%\n}\n:where([data-timon-in-blank-widget]) .min-w-0, :where([data-timon-in-blank-widget]).min-w-0 {\nmin-width: 0px\n}\n:where([data-timon-in-blank-widget]) .flex-1, :where([data-timon-in-blank-widget]).flex-1 {\nflex: 1 1 0%\n}\n:where([data-timon-in-blank-widget]) .shrink-0, :where([data-timon-in-blank-widget]).shrink-0 {\nflex-shrink: 0\n}\n:where([data-timon-in-blank-widget]) .grow, :where([data-timon-in-blank-widget]).grow {\nflex-grow: 1\n}\n:where([data-timon-in-blank-widget]) .flex-col, :where([data-timon-in-blank-widget]).flex-col {\nflex-direction: column\n}\n:where([data-timon-in-blank-widget]) .flex-wrap, :where([data-timon-in-blank-widget]).flex-wrap {\nflex-wrap: wrap\n}\n:where([data-timon-in-blank-widget]) .items-start, :where([data-timon-in-blank-widget]).items-start {\nalign-items: flex-start\n}\n:where([data-timon-in-blank-widget]) .items-center, :where([data-timon-in-blank-widget]).items-center {\nalign-items: center\n}\n:where([data-timon-in-blank-widget]) .gap-1, :where([data-timon-in-blank-widget]).gap-1 {\ngap: 0.25rem\n}\n:where([data-timon-in-blank-widget]) .gap-1\\.5, :where([data-timon-in-blank-widget]).gap-1\\.5 {\ngap: 0.375rem\n}\n:where([data-timon-in-blank-widget]) .gap-2\\.5, :where([data-timon-in-blank-widget]).gap-2\\.5 {\ngap: 0.625rem\n}\n:where([data-timon-in-blank-widget]) .gap-3, :where([data-timon-in-blank-widget]).gap-3 {\ngap: 0.75rem\n}\n:where([data-timon-in-blank-widget]) .self-start, :where([data-timon-in-blank-widget]).self-start {\nalign-self: flex-start\n}\n:where([data-timon-in-blank-widget]) .truncate, :where([data-timon-in-blank-widget]).truncate {\noverflow: hidden;\ntext-overflow: ellipsis;\nwhite-space: nowrap\n}\n:where([data-timon-in-blank-widget]) .rounded-lg, :where([data-timon-in-blank-widget]).rounded-lg {\nborder-radius: var(--radius)\n}\n:where([data-timon-in-blank-widget]) .bg-muted\\/50, :where([data-timon-in-blank-widget]).bg-muted\\/50 {\nbackground-color: hsl(var(--muted) / 0.5)\n}\n:where([data-timon-in-blank-widget]) .bg-muted\\/60, :where([data-timon-in-blank-widget]).bg-muted\\/60 {\nbackground-color: hsl(var(--muted) / 0.6)\n}\n:where([data-timon-in-blank-widget]) .p-0, :where([data-timon-in-blank-widget]).p-0 {\npadding: 0px\n}\n:where([data-timon-in-blank-widget]) .p-3, :where([data-timon-in-blank-widget]).p-3 {\npadding: 0.75rem\n}\n:where([data-timon-in-blank-widget]) .px-2\\.5, :where([data-timon-in-blank-widget]).px-2\\.5 {\npadding-left: 0.625rem;\npadding-right: 0.625rem\n}\n:where([data-timon-in-blank-widget]) .px-4, :where([data-timon-in-blank-widget]).px-4 {\npadding-left: 1rem;\npadding-right: 1rem\n}\n:where([data-timon-in-blank-widget]) .py-1, :where([data-timon-in-blank-widget]).py-1 {\npadding-top: 0.25rem;\npadding-bottom: 0.25rem\n}\n:where([data-timon-in-blank-widget]) .py-1\\.5, :where([data-timon-in-blank-widget]).py-1\\.5 {\npadding-top: 0.375rem;\npadding-bottom: 0.375rem\n}\n:where([data-timon-in-blank-widget]) .pb-2, :where([data-timon-in-blank-widget]).pb-2 {\npadding-bottom: 0.5rem\n}\n:where([data-timon-in-blank-widget]) .pl-3, :where([data-timon-in-blank-widget]).pl-3 {\npadding-left: 0.75rem\n}\n:where([data-timon-in-blank-widget]) .pr-1\\.5, :where([data-timon-in-blank-widget]).pr-1\\.5 {\npadding-right: 0.375rem\n}\n:where([data-timon-in-blank-widget]) .pt-2, :where([data-timon-in-blank-widget]).pt-2 {\npadding-top: 0.5rem\n}\n:where([data-timon-in-blank-widget]) .text-\\[11\\.5px\\], :where([data-timon-in-blank-widget]).text-\\[11\\.5px\\] {\nfont-size: 11.5px\n}\n:where([data-timon-in-blank-widget]) .text-\\[11px\\], :where([data-timon-in-blank-widget]).text-\\[11px\\] {\nfont-size: 11px\n}\n:where([data-timon-in-blank-widget]) .text-xs, :where([data-timon-in-blank-widget]).text-xs {\nfont-size: 0.75rem;\nline-height: 1rem\n}\n:where([data-timon-in-blank-widget]) .font-medium, :where([data-timon-in-blank-widget]).font-medium {\nfont-weight: 500\n}\n:where([data-timon-in-blank-widget]) .tabular-nums, :where([data-timon-in-blank-widget]).tabular-nums {\n--tw-numeric-spacing: tabular-nums;\nfont-variant-numeric: var(--tw-ordinal) var(--tw-slashed-zero) var(--tw-numeric-figure) var(--tw-numeric-spacing) var(--tw-numeric-fraction)\n}\n:where([data-timon-in-blank-widget]) .leading-relaxed, :where([data-timon-in-blank-widget]).leading-relaxed {\nline-height: 1.625\n}\n:where([data-timon-in-blank-widget]) .leading-snug, :where([data-timon-in-blank-widget]).leading-snug {\nline-height: 1.375\n}\n:where([data-timon-in-blank-widget]) .text-destructive, :where([data-timon-in-blank-widget]).text-destructive {\ncolor: hsl(var(--destructive))\n}\n:where([data-timon-in-blank-widget]) .text-foreground, :where([data-timon-in-blank-widget]).text-foreground {\ncolor: hsl(var(--foreground))\n}\n:where([data-timon-in-blank-widget]) .text-muted-foreground, :where([data-timon-in-blank-widget]).text-muted-foreground {\ncolor: hsl(var(--muted-foreground))\n}\n:where([data-timon-in-blank-widget]) .filter, :where([data-timon-in-blank-widget]).filter {\nfilter: var(--tw-blur) var(--tw-brightness) var(--tw-contrast) var(--tw-grayscale) var(--tw-hue-rotate) var(--tw-invert) var(--tw-saturate) var(--tw-sepia) var(--tw-drop-shadow)\n}\n@keyframes enter {\nfrom {\nopacity: var(--tw-enter-opacity, 1);\ntransform: translate3d(var(--tw-enter-translate-x, 0), var(--tw-enter-translate-y, 0), 0) scale3d(var(--tw-enter-scale, 1), var(--tw-enter-scale, 1), var(--tw-enter-scale, 1)) rotate(var(--tw-enter-rotate, 0))\n}\n}\n@keyframes exit {\nto {\nopacity: var(--tw-exit-opacity, 1);\ntransform: translate3d(var(--tw-exit-translate-x, 0), var(--tw-exit-translate-y, 0), 0) scale3d(var(--tw-exit-scale, 1), var(--tw-exit-scale, 1), var(--tw-exit-scale, 1)) rotate(var(--tw-exit-rotate, 0))\n}\n}\n:where([data-timon-in-blank-widget]) .\\[overflow-wrap\\:anywhere\\], :where([data-timon-in-blank-widget]).\\[overflow-wrap\\:anywhere\\] {\noverflow-wrap: anywhere\n}\n:where([data-timon-in-blank-widget]) .hover\\:bg-destructive\\/10:hover, :where([data-timon-in-blank-widget]).hover\\:bg-destructive\\/10:hover {\nbackground-color: hsl(var(--destructive) / 0.1)\n}\n:where([data-timon-in-blank-widget]) .hover\\:text-destructive:hover, :where([data-timon-in-blank-widget]).hover\\:text-destructive:hover {\ncolor: hsl(var(--destructive))\n}\n@media (min-width: 768px) {\n:is([data-timon-in-blank-widget]) .md\\:text-xs, :is([data-timon-in-blank-widget]).md\\:text-xs {\nfont-size: 0.75rem;\nline-height: 1rem\n}\n}";

// src/card.tsx
import { createElement as createElement3, Fragment, useEffect, useId, useRef, useState } from "react";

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

// ../../app/node_modules/lucide-react/dist/esm/icons/copy.js
var Copy = createLucideIcon("Copy", [
  ["rect", { width: "14", height: "14", x: "8", y: "8", rx: "2", ry: "2", key: "17jyea" }],
  ["path", { d: "M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2", key: "zix9uf" }]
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

// src/card.tsx
import { copyToClipboard, SandboxedDocument, useAgentLabels, WidgetButton } from "@timon/system";
import { apiErrorMessage, Button, confirmAction, formatDateTime, formatRelativeTime, Input, Tile, useWidgetMenu } from "@timon/ui";

// src/strings.ts
import { createTranslator } from "@timon/ui";

// locales/de.json
var de_default = {
  new: {
    title: "Freies Widget",
    description: "Eine leere Karte, die ein Agent auf Ihren Wunsch füllt.",
    body: "Geben Sie der Karte einen Namen und bitten Sie dann einen Agenten, sie zu füllen: ein Bericht, eine Tabelle, ein Plan. Am Namen erkennt der Agent die Karte.",
    create: "Widget hinzufügen"
  },
  card: {
    description: "Eines Ihrer freien Widgets."
  },
  name: {
    label: "Name",
    placeholder: "z. B. Morgenbericht",
    default: "Mein Widget"
  },
  empty: {
    body: "Dieses Widget ist leer. Bitten Sie einen Ihrer Agenten, es zu füllen, zum Beispiel:",
    example: "Fülle mein Widget „{title}“ mit einer Übersicht meiner Aufgaben für diese Woche.",
    hint: "Der Agent schreibt die Seite einmal. Bitten Sie ihn erneut, wenn sie aktualisiert werden soll.",
    copy: "Anfrage kopieren",
    copied: "Kopiert"
  },
  edit: {
    open: "Widget bearbeiten",
    title: "Widget-Einstellungen",
    save: "Speichern",
    cancel: "Abbrechen",
    empty: "Leeren",
    delete: "Endgültig löschen"
  },
  emptyConfirm: {
    title: "„{title}“ leeren?",
    body: "Die Seite des Agenten wird gelöscht. Die Karte bleibt, und jeder Agent kann sie wieder füllen."
  },
  deleteConfirm: {
    title: "„{title}“ löschen?",
    body: "Die Karte und ihre Seite werden endgültig gelöscht. Um sie nur aus dem Cockpit zu nehmen, verwenden Sie das Menü des Widgets."
  },
  error: {
    tooMany: "Sie haben die Grenze von 50 freien Widgets erreicht. Löschen Sie eines, um ein neues hinzuzufügen.",
    unreachable: "Timon antwortet nicht. Versuchen Sie es erneut."
  }
};

// locales/en.json
var en_default = {
  new: {
    title: "Blank widget",
    description: "An empty card that an agent fills when you ask.",
    body: "Name this card, then ask an agent to fill it: a report, a table, a plan. The name is how the agent finds it.",
    create: "Add widget"
  },
  card: {
    description: "One of your blank widgets."
  },
  name: {
    label: "Name",
    placeholder: "e.g. Morning report",
    default: "My widget"
  },
  empty: {
    body: "This widget is empty. Ask any of your agents to fill it, for example:",
    example: "Fill my “{title}” widget with a summary of my tasks for this week.",
    hint: "The agent writes the page once. Ask again whenever you want it updated.",
    copy: "Copy this request",
    copied: "Copied"
  },
  edit: {
    open: "Edit this widget",
    title: "Widget settings",
    save: "Save",
    cancel: "Cancel",
    empty: "Empty",
    delete: "Delete for good"
  },
  emptyConfirm: {
    title: "Empty “{title}”?",
    body: "The page the agent wrote is deleted. The card stays, and any agent can fill it again."
  },
  deleteConfirm: {
    title: "Delete “{title}”?",
    body: "The card and its page are deleted for good. To only take it off the cockpit, use the widget's menu instead."
  },
  error: {
    tooMany: "You have reached the limit of 50 blank widgets. Delete one to add another.",
    unreachable: "Timon isn't responding. Try again."
  }
};

// locales/es.json
var es_default = {
  new: {
    title: "Widget libre",
    description: "Una tarjeta vacía que un agente rellena cuando se lo pides.",
    body: "Ponle un nombre a esta tarjeta y pide a un agente que la rellene: un informe, una tabla, un plan. El agente la encuentra por su nombre.",
    create: "Añadir widget"
  },
  card: {
    description: "Uno de tus widgets libres."
  },
  name: {
    label: "Nombre",
    placeholder: "p. ej. Informe de la mañana",
    default: "Mi widget"
  },
  empty: {
    body: "Este widget está vacío. Pide a cualquiera de tus agentes que lo rellene, por ejemplo:",
    example: "Rellena mi widget «{title}» con un resumen de mis tareas de esta semana.",
    hint: "El agente escribe la página una vez. Vuelve a pedírselo cuando quieras actualizarla.",
    copy: "Copiar esta petición",
    copied: "Copiado"
  },
  edit: {
    open: "Editar este widget",
    title: "Ajustes del widget",
    save: "Guardar",
    cancel: "Cancelar",
    empty: "Vaciar",
    delete: "Eliminar definitivamente"
  },
  emptyConfirm: {
    title: "¿Vaciar «{title}»?",
    body: "Se elimina la página que escribió el agente. La tarjeta se queda y cualquier agente puede volver a rellenarla."
  },
  deleteConfirm: {
    title: "¿Eliminar «{title}»?",
    body: "La tarjeta y su página se eliminan definitivamente. Para quitarla solo del cockpit, usa el menú del widget."
  },
  error: {
    tooMany: "Has llegado al límite de 50 widgets libres. Elimina uno para añadir otro.",
    unreachable: "Timon no responde. Inténtalo de nuevo."
  }
};

// locales/fr.json
var fr_default = {
  new: {
    title: "Widget libre",
    description: "Une carte vide qu'un agent remplit à votre demande.",
    body: "Donnez un nom à cette carte, puis demandez à un agent de la remplir : un rapport, un tableau, un plan. C'est par ce nom que l'agent la retrouve.",
    create: "Ajouter le widget"
  },
  card: {
    description: "Un de vos widgets libres."
  },
  name: {
    label: "Nom",
    placeholder: "ex. Rapport du matin",
    default: "Mon widget"
  },
  empty: {
    body: "Ce widget est vide. Demandez à l'un de vos agents de le remplir, par exemple :",
    example: "Remplis mon widget « {title} » avec un résumé de mes tâches de la semaine.",
    hint: "L'agent écrit la page une fois. Redemandez-lui quand vous voulez la mettre à jour.",
    copy: "Copier cette demande",
    copied: "Copié"
  },
  edit: {
    open: "Modifier ce widget",
    title: "Réglages du widget",
    save: "Enregistrer",
    cancel: "Annuler",
    empty: "Vider",
    delete: "Supprimer définitivement"
  },
  emptyConfirm: {
    title: "Vider « {title} » ?",
    body: "La page écrite par l'agent est supprimée. La carte reste, et n'importe quel agent peut la remplir de nouveau."
  },
  deleteConfirm: {
    title: "Supprimer « {title} » ?",
    body: "La carte et sa page sont supprimées définitivement. Pour seulement la retirer du cockpit, passez par le menu du widget."
  },
  error: {
    tooMany: "Vous avez atteint la limite de 50 widgets libres. Supprimez-en un pour en ajouter un autre.",
    unreachable: "Timon ne répond pas. Réessayez."
  }
};

// locales/it.json
var it_default = {
  new: {
    title: "Widget libero",
    description: "Una scheda vuota che un agente riempie quando glielo chiedi.",
    body: "Dai un nome a questa scheda, poi chiedi a un agente di riempirla: un rapporto, una tabella, un piano. L'agente la ritrova dal nome.",
    create: "Aggiungi widget"
  },
  card: {
    description: "Uno dei tuoi widget liberi."
  },
  name: {
    label: "Nome",
    placeholder: "es. Rapporto del mattino",
    default: "Il mio widget"
  },
  empty: {
    body: "Questo widget è vuoto. Chiedi a uno dei tuoi agenti di riempirlo, per esempio:",
    example: "Riempi il mio widget «{title}» con un riepilogo delle mie attività di questa settimana.",
    hint: "L'agente scrive la pagina una volta. Chiediglielo di nuovo quando vuoi aggiornarla.",
    copy: "Copia questa richiesta",
    copied: "Copiato"
  },
  edit: {
    open: "Modifica questo widget",
    title: "Impostazioni del widget",
    save: "Salva",
    cancel: "Annulla",
    empty: "Svuota",
    delete: "Elimina definitivamente"
  },
  emptyConfirm: {
    title: "Svuotare «{title}»?",
    body: "La pagina scritta dall'agente viene eliminata. La scheda resta e qualsiasi agente può riempirla di nuovo."
  },
  deleteConfirm: {
    title: "Eliminare «{title}»?",
    body: "La scheda e la sua pagina vengono eliminate definitivamente. Per toglierla solo dal cockpit, usa il menu del widget."
  },
  error: {
    tooMany: "Hai raggiunto il limite di 50 widget liberi. Eliminane uno per aggiungerne un altro.",
    unreachable: "Timon non risponde. Riprova."
  }
};

// locales/ja.json
var ja_default = {
  new: {
    title: "空のウィジェット",
    description: "頼んだときにエージェントが内容を書く、空のカードです。",
    body: "このカードに名前を付けて、レポート、表、計画などの作成をエージェントに頼んでください。エージェントは名前でカードを見つけます。",
    create: "ウィジェットを追加"
  },
  card: {
    description: "あなたの空のウィジェットの 1 つです。"
  },
  name: {
    label: "名前",
    placeholder: "例: 朝のレポート",
    default: "マイウィジェット"
  },
  empty: {
    body: "このウィジェットは空です。エージェントに内容を頼んでください。例:",
    example: "ウィジェット「{title}」に、今週のタスクのまとめを書いてください。",
    hint: "エージェントがページを書くのは 1 回だけです。更新したいときは、もう一度頼んでください。",
    copy: "この依頼文をコピー",
    copied: "コピーしました"
  },
  edit: {
    open: "このウィジェットを編集",
    title: "ウィジェットの設定",
    save: "保存",
    cancel: "キャンセル",
    empty: "空にする",
    delete: "完全に削除"
  },
  emptyConfirm: {
    title: "「{title}」を空にしますか?",
    body: "エージェントが書いたページは削除されます。カードは残り、どのエージェントでも再び内容を書けます。"
  },
  deleteConfirm: {
    title: "「{title}」を削除しますか?",
    body: "カードとページは完全に削除されます。コックピットから外すだけなら、ウィジェットのメニューを使ってください。"
  },
  error: {
    tooMany: "空のウィジェットは 50 個までです。追加するには 1 つ削除してください。",
    unreachable: "Timon が応答しません。もう一度お試しください。"
  }
};

// locales/ko.json
var ko_default = {
  new: {
    title: "빈 위젯",
    description: "요청하면 에이전트가 내용을 채우는 빈 카드입니다.",
    body: "이 카드에 이름을 붙인 다음 에이전트에게 보고서, 표, 계획 등으로 채워 달라고 요청하세요. 에이전트는 이름으로 카드를 찾습니다.",
    create: "위젯 추가"
  },
  card: {
    description: "내 빈 위젯 중 하나입니다."
  },
  name: {
    label: "이름",
    placeholder: "예: 아침 보고서",
    default: "내 위젯"
  },
  empty: {
    body: "이 위젯은 비어 있습니다. 에이전트에게 채워 달라고 요청하세요. 예:",
    example: "내 위젯 “{title}”을(를) 이번 주 작업 요약으로 채워 줘.",
    hint: "에이전트는 페이지를 한 번만 작성합니다. 업데이트하려면 다시 요청하세요.",
    copy: "이 요청 복사",
    copied: "복사됨"
  },
  edit: {
    open: "이 위젯 편집",
    title: "위젯 설정",
    save: "저장",
    cancel: "취소",
    empty: "비우기",
    delete: "완전히 삭제"
  },
  emptyConfirm: {
    title: "“{title}”을(를) 비울까요?",
    body: "에이전트가 작성한 페이지가 삭제됩니다. 카드는 남아 있으며 어떤 에이전트든 다시 채울 수 있습니다."
  },
  deleteConfirm: {
    title: "“{title}”을(를) 삭제할까요?",
    body: "카드와 페이지가 완전히 삭제됩니다. 콕핏에서만 빼려면 위젯 메뉴를 사용하세요."
  },
  error: {
    tooMany: "빈 위젯은 50개까지 만들 수 있습니다. 추가하려면 하나를 삭제하세요.",
    unreachable: "Timon이 응답하지 않습니다. 다시 시도하세요."
  }
};

// locales/nl.json
var nl_default = {
  new: {
    title: "Leeg widget",
    description: "Een lege kaart die een agent vult wanneer je erom vraagt.",
    body: "Geef deze kaart een naam en vraag een agent om haar te vullen: een rapport, een tabel, een plan. Aan de naam herkent de agent de kaart.",
    create: "Widget toevoegen"
  },
  card: {
    description: "Een van je lege widgets."
  },
  name: {
    label: "Naam",
    placeholder: "bijv. Ochtendrapport",
    default: "Mijn widget"
  },
  empty: {
    body: "Dit widget is leeg. Vraag een van je agents om het te vullen, bijvoorbeeld:",
    example: "Vul mijn widget ‘{title}’ met een overzicht van mijn taken voor deze week.",
    hint: "De agent schrijft de pagina één keer. Vraag het opnieuw wanneer je haar wilt bijwerken.",
    copy: "Dit verzoek kopiëren",
    copied: "Gekopieerd"
  },
  edit: {
    open: "Dit widget bewerken",
    title: "Widgetinstellingen",
    save: "Opslaan",
    cancel: "Annuleren",
    empty: "Leegmaken",
    delete: "Definitief verwijderen"
  },
  emptyConfirm: {
    title: "‘{title}’ leegmaken?",
    body: "De pagina van de agent wordt verwijderd. De kaart blijft staan en elke agent kan haar opnieuw vullen."
  },
  deleteConfirm: {
    title: "‘{title}’ verwijderen?",
    body: "De kaart en haar pagina worden definitief verwijderd. Wil je haar alleen uit de cockpit halen, gebruik dan het menu van het widget."
  },
  error: {
    tooMany: "Je hebt de limiet van 50 lege widgets bereikt. Verwijder er een om een nieuw toe te voegen.",
    unreachable: "Timon reageert niet. Probeer het opnieuw."
  }
};

// locales/pl.json
var pl_default = {
  new: {
    title: "Pusty widżet",
    description: "Pusta karta, którą agent wypełnia na Twoją prośbę.",
    body: "Nazwij tę kartę, a potem poproś agenta, aby ją wypełnił: raport, tabela, plan. Agent rozpoznaje kartę po nazwie.",
    create: "Dodaj widżet"
  },
  card: {
    description: "Jeden z Twoich pustych widżetów."
  },
  name: {
    label: "Nazwa",
    placeholder: "np. Poranny raport",
    default: "Mój widżet"
  },
  empty: {
    body: "Ten widżet jest pusty. Poproś dowolnego agenta, aby go wypełnił, na przykład:",
    example: "Wypełnij mój widżet „{title}” podsumowaniem moich zadań na ten tydzień.",
    hint: "Agent pisze stronę jeden raz. Poproś ponownie, gdy zechcesz ją zaktualizować.",
    copy: "Kopiuj tę prośbę",
    copied: "Skopiowano"
  },
  edit: {
    open: "Edytuj ten widżet",
    title: "Ustawienia widżetu",
    save: "Zapisz",
    cancel: "Anuluj",
    empty: "Opróżnij",
    delete: "Usuń na zawsze"
  },
  emptyConfirm: {
    title: "Opróżnić „{title}”?",
    body: "Strona napisana przez agenta zostanie usunięta. Karta zostaje i dowolny agent może ją znów wypełnić."
  },
  deleteConfirm: {
    title: "Usunąć „{title}”?",
    body: "Karta i jej strona zostaną usunięte na zawsze. Aby tylko zdjąć ją z kokpitu, użyj menu widżetu."
  },
  error: {
    tooMany: "Osiągnięto limit 50 pustych widżetów. Usuń jeden, aby dodać kolejny.",
    unreachable: "Timon nie odpowiada. Spróbuj ponownie."
  }
};

// locales/pt-BR.json
var pt_BR_default = {
  new: {
    title: "Widget livre",
    description: "Um cartão vazio que um agente preenche quando você pede.",
    body: "Dê um nome a este cartão e peça a um agente para preenchê-lo: um relatório, uma tabela, um plano. É pelo nome que o agente o encontra.",
    create: "Adicionar widget"
  },
  card: {
    description: "Um dos seus widgets livres."
  },
  name: {
    label: "Nome",
    placeholder: "ex.: Relatório da manhã",
    default: "Meu widget"
  },
  empty: {
    body: "Este widget está vazio. Peça a qualquer um dos seus agentes para preenchê-lo, por exemplo:",
    example: "Preencha meu widget “{title}” com um resumo das minhas tarefas desta semana.",
    hint: "O agente escreve a página uma vez. Peça de novo quando quiser atualizá-la.",
    copy: "Copiar este pedido",
    copied: "Copiado"
  },
  edit: {
    open: "Editar este widget",
    title: "Configurações do widget",
    save: "Salvar",
    cancel: "Cancelar",
    empty: "Esvaziar",
    delete: "Excluir definitivamente"
  },
  emptyConfirm: {
    title: "Esvaziar “{title}”?",
    body: "A página escrita pelo agente é excluída. O cartão fica, e qualquer agente pode preenchê-lo de novo."
  },
  deleteConfirm: {
    title: "Excluir “{title}”?",
    body: "O cartão e a página são excluídos definitivamente. Para só tirá-lo do cockpit, use o menu do widget."
  },
  error: {
    tooMany: "Você atingiu o limite de 50 widgets livres. Exclua um para adicionar outro.",
    unreachable: "O Timon não está respondendo. Tente de novo."
  }
};

// locales/zh-CN.json
var zh_CN_default = {
  new: {
    title: "空白小组件",
    description: "一张空白卡片，由智能体按你的要求填写。",
    body: "先给这张卡片取个名字，再让智能体来填写：报告、表格或计划。智能体通过名称找到它。",
    create: "添加小组件"
  },
  card: {
    description: "你的空白小组件之一。"
  },
  name: {
    label: "名称",
    placeholder: "例如：晨间报告",
    default: "我的小组件"
  },
  empty: {
    body: "这个小组件还是空的。让任意一个智能体来填写，例如：",
    example: "在我的小组件“{title}”里写一份本周任务摘要。",
    hint: "智能体只写一次页面。需要更新时，再让它写一次。",
    copy: "复制这条请求",
    copied: "已复制"
  },
  edit: {
    open: "编辑这个小组件",
    title: "小组件设置",
    save: "保存",
    cancel: "取消",
    empty: "清空",
    delete: "永久删除"
  },
  emptyConfirm: {
    title: "清空“{title}”？",
    body: "智能体写的页面将被删除。卡片会保留，任何智能体都可以重新填写。"
  },
  deleteConfirm: {
    title: "删除“{title}”？",
    body: "卡片及其页面将被永久删除。如果只想把它移出控制台，请使用小组件的菜单。"
  },
  error: {
    tooMany: "空白小组件最多 50 个。删除一个后才能再添加。",
    unreachable: "Timon 没有响应。请重试。"
  }
};

// src/strings.ts
var t = createTranslator({ de: de_default, en: en_default, es: es_default, fr: fr_default, it: it_default, ja: ja_default, ko: ko_default, nl: nl_default, pl: pl_default, "pt-BR": pt_BR_default, "zh-CN": zh_CN_default });

// src/widgets.ts
var RETRY_MS = 1e4;
var ID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
var api = null;
var widgets = [];
var latest = 0;
var retry;
var listeners = /* @__PURE__ */ new Set();
var currentWidgets = () => widgets;
function subscribeWidgets(listener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
function publish(next) {
  widgets = next;
  for (const listener of [...listeners]) listener();
}
function readWidget(raw) {
  if (typeof raw !== "object" || raw === null) return null;
  const { id, title, author, revision, updatedAt } = raw;
  if (typeof id !== "string" || !ID.test(id) || typeof title !== "string" || typeof revision !== "number") return null;
  return {
    id,
    title,
    author: typeof author === "string" ? author : null,
    revision,
    updatedAt: typeof updatedAt === "number" ? updatedAt : null
  };
}
async function reloadWidgets() {
  if (!api) return;
  const read = ++latest;
  clearTimeout(retry);
  let status = 0;
  let body = null;
  try {
    const response = await api("widgets", { cache: "no-store" });
    status = response.status;
    body = await response.json().catch(() => null);
  } catch {
  }
  if (read !== latest) return;
  const list = status === 200 ? body?.widgets : null;
  if (Array.isArray(list)) {
    publish(list.map(readWidget).filter((widget) => widget !== null));
  } else if (status === 0 || status >= 500) {
    retry = setTimeout(() => {
      void reloadWidgets();
    }, RETRY_MS);
  }
}
function connectWidgets(call) {
  api = call;
  void reloadWidgets();
  return () => {
    if (api !== call) return;
    api = null;
    forgetWidgets();
  };
}
function forgetWidgets() {
  latest += 1;
  clearTimeout(retry);
  publish([]);
}
async function send(method, path2, body) {
  if (!api) return { ok: false, status: 0, body: null };
  try {
    const response = await api(path2, {
      method,
      ...body === void 0 ? {} : { headers: { "content-type": "application/json" }, body: JSON.stringify(body) }
    });
    const answer = await response.json().catch(() => null);
    if (!response.ok) return { ok: false, status: response.status, body: answer };
    return { ok: true, value: readWidget(answer?.widget) };
  } catch {
    return { ok: false, status: 0, body: null };
  }
}
var path = (id) => `widgets/${encodeURIComponent(id)}`;
function keep(outcome) {
  if (!outcome.ok || !outcome.value) return;
  const changed = outcome.value;
  latest += 1;
  publish(widgets.some(({ id }) => id === changed.id) ? widgets.map((widget) => widget.id === changed.id ? changed : widget) : [...widgets, changed]);
}
async function createWidget(title) {
  const outcome = await send("POST", "widgets", { title });
  keep(outcome);
  return outcome;
}
async function renameWidget(id, title) {
  const outcome = await send("PATCH", path(id), { title });
  keep(outcome);
  return outcome;
}
async function emptyWidget(id) {
  const outcome = await send("POST", `${path(id)}/empty`, {});
  keep(outcome);
  return outcome;
}
async function deleteWidget(id, onGone) {
  const outcome = await send("DELETE", path(id));
  if (outcome.ok || outcome.status === 404) {
    onGone?.();
    latest += 1;
    publish(widgets.filter((widget) => widget.id !== id));
    return { ok: true, value: null };
  }
  return outcome;
}

// src/card.tsx
var MAX_TITLE = 120;
var AGE_MS = 6e4;
function failureText(outcome) {
  if (outcome.body?.error === "too_many_widgets") return t("error.tooMany");
  return outcome.status === 0 ? t("error.unreachable") : apiErrorMessage(outcome.body, { status: outcome.status });
}
function useGesture() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const run = async (gesture) => {
    if (busy) return null;
    setBusy(true);
    setError(null);
    const outcome = await gesture();
    if (mounted.current) {
      setBusy(false);
      if (!outcome.ok) setError(failureText(outcome));
    }
    return outcome;
  };
  return { busy, error, run };
}
function TitleField({ value, onChange, disabled }) {
  const id = useId();
  return /* @__PURE__ */ createElement3("div", { className: "flex min-w-0 flex-col gap-1.5" }, /* @__PURE__ */ createElement3("label", { htmlFor: id, className: "text-[11.5px] font-medium text-foreground" }, t("name.label")), /* @__PURE__ */ createElement3(
    Input,
    {
      id,
      value,
      onChange: (event) => onChange(event.target.value),
      maxLength: MAX_TITLE,
      disabled,
      placeholder: t("name.placeholder"),
      autoComplete: "off",
      className: "h-8 text-xs md:text-xs"
    }
  ));
}
function Failure({ children }) {
  return /* @__PURE__ */ createElement3("p", { role: "alert", className: "text-[11.5px] leading-snug text-destructive" }, children);
}
function NewWidgetCard({ handle, className, onReplace, widgetId: widgetId2 }) {
  const [title, setTitle] = useState("");
  const { busy, error, run } = useGesture();
  const create = async (event) => {
    event.preventDefault();
    const outcome = await run(() => createWidget(title.trim() || t("name.default")));
    if (outcome?.ok && outcome.value) onReplace?.(widgetId2(outcome.value.id));
  };
  return /* @__PURE__ */ createElement3(Tile, { title: t("new.title"), className, actions: handle }, /* @__PURE__ */ createElement3("form", { onSubmit: (event) => void create(event), className: "flex min-w-0 flex-col gap-3" }, /* @__PURE__ */ createElement3("p", { className: "text-xs leading-relaxed text-muted-foreground" }, t("new.body")), /* @__PURE__ */ createElement3(TitleField, { value: title, onChange: setTitle, disabled: busy }), error && /* @__PURE__ */ createElement3(Failure, null, error), /* @__PURE__ */ createElement3(Button, { type: "submit", size: "sm", disabled: busy, className: "self-start" }, t("new.create"))));
}
function EmptyState({ title }) {
  const [copied, setCopied] = useState(false);
  const request = t("empty.example", { title });
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2e3);
    return () => clearTimeout(timer);
  }, [copied]);
  const label = copied ? t("empty.copied") : t("empty.copy");
  return /* @__PURE__ */ createElement3("div", { className: "flex min-w-0 flex-col gap-3" }, /* @__PURE__ */ createElement3("p", { className: "text-xs leading-relaxed text-muted-foreground" }, t("empty.body")), /* @__PURE__ */ createElement3("div", { className: "flex min-w-0 items-start gap-1 rounded-lg bg-muted/60 py-1.5 pl-3 pr-1.5" }, /* @__PURE__ */ createElement3("p", { className: "min-w-0 flex-1 py-1 text-xs leading-relaxed text-foreground [overflow-wrap:anywhere]" }, request), /* @__PURE__ */ createElement3(
    WidgetButton,
    {
      title: label,
      "aria-label": label,
      onClick: () => void copyToClipboard(request).then(setCopied),
      icon: copied ? /* @__PURE__ */ createElement3(Check, { "aria-hidden": true, className: "size-3.5" }) : /* @__PURE__ */ createElement3(Copy, { "aria-hidden": true, className: "size-3.5" })
    }
  )), /* @__PURE__ */ createElement3("p", { className: "text-[11.5px] leading-relaxed text-muted-foreground" }, t("empty.hint")), /* @__PURE__ */ createElement3("span", { className: "sr-only", "aria-live": "polite" }, copied ? t("empty.copied") : ""));
}
function EditPanel({ widget, onClose, onGone }) {
  const [title, setTitle] = useState(widget.title);
  const { busy, error, run } = useGesture();
  const save = async (event) => {
    event.preventDefault();
    const next = title.trim();
    if (!next || next === widget.title) {
      onClose();
      return;
    }
    if ((await run(() => renameWidget(widget.id, next)))?.ok) onClose();
  };
  const empty = async () => {
    const sure = await confirmAction({
      title: t("emptyConfirm.title", { title: widget.title }),
      description: t("emptyConfirm.body"),
      confirmLabel: t("edit.empty"),
      destructive: true
    });
    if (sure && (await run(() => emptyWidget(widget.id)))?.ok) onClose();
  };
  const remove = async () => {
    const sure = await confirmAction({
      title: t("deleteConfirm.title", { title: widget.title }),
      description: t("deleteConfirm.body"),
      confirmLabel: t("edit.delete"),
      destructive: true
    });
    if (sure) await run(() => deleteWidget(widget.id, onGone));
  };
  return /* @__PURE__ */ createElement3(
    "form",
    {
      onSubmit: (event) => void save(event),
      onKeyDown: (event) => {
        if (event.key === "Escape") onClose();
      },
      "aria-label": t("edit.title"),
      className: "mx-3 mt-2 flex shrink-0 flex-col gap-2.5 rounded-lg bg-muted/50 p-3"
    },
    /* @__PURE__ */ createElement3(TitleField, { value: title, onChange: setTitle, disabled: busy }),
    error && /* @__PURE__ */ createElement3(Failure, null, error),
    /* @__PURE__ */ createElement3("div", { className: "flex flex-wrap items-center gap-1.5" }, /* @__PURE__ */ createElement3(Button, { type: "submit", size: "sm", disabled: busy, className: "h-7 px-2.5 text-xs" }, t("edit.save")), /* @__PURE__ */ createElement3(Button, { type: "button", variant: "ghost", size: "sm", disabled: busy, onClick: onClose, className: "h-7 px-2.5 text-xs" }, t("edit.cancel"))),
    /* @__PURE__ */ createElement3("div", { className: "flex flex-wrap items-center gap-1.5" }, widget.author !== null && /* @__PURE__ */ createElement3(Button, { type: "button", variant: "ghost", size: "sm", disabled: busy, onClick: () => void empty(), className: "h-7 px-2.5 text-xs" }, t("edit.empty")), /* @__PURE__ */ createElement3(
      Button,
      {
        type: "button",
        variant: "ghost",
        size: "sm",
        disabled: busy,
        onClick: () => void remove(),
        className: "h-7 px-2.5 text-xs text-destructive hover:bg-destructive/10 hover:text-destructive"
      },
      t("edit.delete")
    ))
  );
}
function Signature({ author, updatedAt }) {
  const labelOf = useAgentLabels();
  const [, tick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => tick((count) => count + 1), AGE_MS);
    return () => clearInterval(timer);
  }, []);
  return /* @__PURE__ */ createElement3("p", { className: "flex min-w-0 flex-1 items-center gap-1.5 text-[11px] text-muted-foreground" }, /* @__PURE__ */ createElement3("span", { className: "min-w-0 truncate", title: author }, labelOf(author)), updatedAt !== null && /* @__PURE__ */ createElement3(Fragment, null, /* @__PURE__ */ createElement3("span", { "aria-hidden": true }, "·"), /* @__PURE__ */ createElement3("time", { className: "shrink-0 tabular-nums", dateTime: new Date(updatedAt).toISOString(), title: formatDateTime(updatedAt) }, formatRelativeTime(updatedAt))));
}
function BlankWidgetCard({ widget, handle, className, onReplace, templateId }) {
  const [editing, setEditing] = useState(false);
  const inMenu = useWidgetMenu([{ key: "edit", label: t("edit.open"), icon: /* @__PURE__ */ createElement3(Pencil, { "aria-hidden": true, className: "size-3" }), onSelect: () => setEditing(true) }]);
  const label = t("edit.open");
  return /* @__PURE__ */ createElement3(
    Tile,
    {
      title: widget.title,
      className,
      bodyClassName: "p-0",
      actions: handle
    },
    widget.author !== null ? /* @__PURE__ */ createElement3(
      SandboxedDocument,
      {
        key: `${widget.id}:${widget.revision}`,
        id: widget.id,
        title: widget.title,
        src: `/api/ui/blank-widgets/${encodeURIComponent(widget.id)}/document?v=${widget.revision}`,
        fill: className !== void 0
      }
    ) : /* @__PURE__ */ createElement3("div", { className: "shrink-0 grow px-4 pb-2 pt-2" }, /* @__PURE__ */ createElement3(EmptyState, { title: widget.title })),
    editing && /* @__PURE__ */ createElement3(EditPanel, { key: widget.id, widget, onClose: () => setEditing(false), onGone: () => onReplace?.(templateId) }),
    (widget.author !== null || !inMenu) && /* @__PURE__ */ createElement3("div", { className: "flex min-w-0 shrink-0 items-center gap-1.5 py-1 pl-3 pr-1.5" }, widget.author !== null && /* @__PURE__ */ createElement3(Signature, { author: widget.author, updatedAt: widget.updatedAt }), !inMenu && /* @__PURE__ */ createElement3(
      WidgetButton,
      {
        title: label,
        "aria-label": label,
        "aria-expanded": editing,
        onClick: () => setEditing((open) => !open),
        className: "ml-auto",
        icon: /* @__PURE__ */ createElement3(Pencil, { "aria-hidden": true, className: "size-3.5" })
      }
    ))
  );
}

// src/client.tsx
var PLUGIN = "blank-widget";
var NEW = "new";
var PICTO = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 9h8M8 12.5h8M8 16h4.5"/></svg>';
var PICTO_NEW = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="16" rx="3" stroke-dasharray="3.5 2.6"/><path d="M12 9v6M9 12h6"/></svg>';
var SHAPE = { height: 360, heightMode: "fill", minHeight: 220, frame: "none" };
var widgetId = (id) => `plugin:${PLUGIN}:${id}`;
function NewCard(props) {
  return /* @__PURE__ */ createElement4(NewWidgetCard, { ...props, widgetId });
}
function cardOf(id) {
  return function BlankWidget(props) {
    const widget = useSyncExternalStore(subscribeWidgets, currentWidgets, currentWidgets).find((candidate) => candidate.id === id);
    return widget ? /* @__PURE__ */ createElement4(BlankWidgetCard, { ...props, widget, templateId: widgetId(NEW) }) : null;
  };
}
function apply(ctx) {
  ctx.effect(() => installPackageStyles(PLUGIN, styles_default));
  ctx.effect(() => ctx.slots.register(
    { slot: "cockpit.widget", key: NEW, widget: { ...SHAPE, title: t("new.title"), description: t("new.description"), icon: PICTO_NEW } },
    // `frame: 'none'` hands `WidgetProps` to the card; the slot's type only knows components without props.
    scopedToPackage(PLUGIN, NewCard)
  ));
  const cards = /* @__PURE__ */ new Map();
  const sync = () => {
    const widgets2 = currentWidgets();
    for (const { id, title } of widgets2) {
      const card = cards.get(id);
      if (card?.title === title) continue;
      card?.dispose();
      cards.set(id, {
        title,
        dispose: ctx.slots.register(
          { slot: "cockpit.widget", key: id, widget: { ...SHAPE, title, description: t("card.description"), icon: PICTO } },
          scopedToPackage(PLUGIN, cardOf(id))
        )
      });
    }
    for (const [id, card] of [...cards]) {
      if (widgets2.some((widget) => widget.id === id)) continue;
      card.dispose();
      cards.delete(id);
    }
  };
  ctx.effect(() => {
    const stop = subscribeWidgets(sync);
    return () => {
      stop();
      for (const card of cards.values()) card.dispose();
      cards.clear();
    };
  });
  ctx.effect(() => connectWidgets((path2, init) => ctx.api(path2, init)));
  ctx.effect(() => ctx.realtime.subscribe("changed", () => {
    void reloadWidgets();
  }));
  ctx.effect(() => {
    const onVisible = () => {
      if (!document.hidden) void reloadWidgets();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  });
  ctx.effect(() => onAccountChange(() => {
    forgetWidgets();
    void reloadWidgets();
  }));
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
lucide-react/dist/esm/icons/copy.js:
lucide-react/dist/esm/icons/pencil.js:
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
