// src/settings.tsx
import { Fragment as Fragment2, createElement as createElement4, useCallback, useEffect, useState } from "react";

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

// ../../app/node_modules/lucide-react/dist/esm/icons/external-link.js
var ExternalLink = createLucideIcon("ExternalLink", [
  ["path", { d: "M15 3h6v6", key: "1q9fwt" }],
  ["path", { d: "M10 14 21 3", key: "gplh6r" }],
  ["path", { d: "M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6", key: "a6xqqp" }]
]);

// src/settings.tsx
import {
  PRIVACY_DOCS_URL,
  fetchTelemetryPreference,
  putTelemetryPreference,
  telemetryStatusText
} from "@timon/system";
import {
  Button,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DropdownMenuItem,
  ProviderSection,
  ProviderSettingRow
} from "@timon/ui";

// src/dialog-scope.tsx
import { Fragment, createElement as createElement3 } from "react";
import { scopedToPackage } from "@timon/system";
var DialogScope = scopedToPackage("telemetry", ({ children }) => /* @__PURE__ */ createElement3(Fragment, null, children));

// src/strings.ts
import { createTranslator } from "@timon/ui";

// locales/de.json
var de_default = {
  title: "Anonyme Nutzungsstatistik",
  share: "Anonyme Nutzungsstatistik teilen",
  turnOff: "Turn off",
  turnOn: "Turn on",
  details: "What is sent",
  more: "More actions",
  close: "Close",
  sentTitle: "Was gesendet wird",
  sent: "App version, operating system, processor type and licence tier; app starts and updates; which parts of the app are opened; setup steps; features used and whether they worked; turns, their duration, outcome and token counts; which built-in tools and AI providers are used; a daily count of agents, projects and plugins; task, plugin, licence and browser actions.",
  neverTitle: "Was nie gesendet wird",
  never: "Your prompts, answers or files; names of your projects, agents, skills, routines or MCP servers; paths, URLs and commands; error messages; your email, user name or computer name. Your network address is never put in an event, though the server sees it, like any server.",
  learnMore: "Datenschutzhinweis lesen",
  loadFailed: "Diese Einstellung konnte nicht gelesen werden."
};

// locales/en.json
var en_default = {
  title: "Anonymous usage statistics",
  share: "Share anonymous usage statistics",
  turnOff: "Turn off",
  turnOn: "Turn on",
  details: "What is sent",
  more: "More actions",
  close: "Close",
  sentTitle: "What is sent",
  sent: "App version, operating system, processor type and licence tier; app starts and updates; which parts of the app are opened; setup steps; features used and whether they worked; turns, their duration, outcome and token counts; which built-in tools and AI providers are used; a daily count of agents, projects and plugins; task, plugin, licence and browser actions.",
  neverTitle: "What is never sent",
  never: "Your prompts, answers or files; names of your projects, agents, skills, routines or MCP servers; paths, URLs and commands; error messages; your email, user name or computer name. Your network address is never put in an event, though the server sees it, like any server.",
  learnMore: "Read the privacy notice",
  loadFailed: "Could not read this setting."
};

// locales/es.json
var es_default = {
  title: "Estadísticas de uso anónimas",
  share: "Compartir estadísticas de uso anónimas",
  turnOff: "Turn off",
  turnOn: "Turn on",
  details: "What is sent",
  more: "More actions",
  close: "Close",
  sentTitle: "Qué se envía",
  sent: "App version, operating system, processor type and licence tier; app starts and updates; which parts of the app are opened; setup steps; features used and whether they worked; turns, their duration, outcome and token counts; which built-in tools and AI providers are used; a daily count of agents, projects and plugins; task, plugin, licence and browser actions.",
  neverTitle: "Qué nunca se envía",
  never: "Your prompts, answers or files; names of your projects, agents, skills, routines or MCP servers; paths, URLs and commands; error messages; your email, user name or computer name. Your network address is never put in an event, though the server sees it, like any server.",
  learnMore: "Leer el aviso de privacidad",
  loadFailed: "No se pudo leer este ajuste."
};

// locales/fr.json
var fr_default = {
  title: "Statistiques d'usage anonymes",
  share: "Partager des statistiques d'usage anonymes",
  turnOff: "Désactiver",
  turnOn: "Activer",
  details: "Ce qui est envoyé",
  more: "Plus d'actions",
  close: "Fermer",
  sentTitle: "Ce qui est envoyé",
  sent: "Version de l'app, système d'exploitation, type de processeur et niveau de licence ; démarrages et mises à jour ; parties de l'app ouvertes ; étapes de l'installation ; fonctionnalités utilisées et leur réussite ; tours, leur durée, leur issue et leur nombre de jetons ; outils intégrés et fournisseurs d'IA utilisés ; un décompte quotidien des agents, projets et plugins ; actions sur les tâches, plugins, licence et navigateur.",
  neverTitle: "Ce qui n'est jamais envoyé",
  never: "Vos prompts, réponses ou fichiers ; les noms de vos projets, agents, skills, routines ou serveurs MCP ; chemins, URL et commandes ; messages d'erreur ; votre e-mail, nom d'utilisateur ou nom d'ordinateur. Votre adresse réseau n'est jamais mise dans un événement, même si le serveur la voit, comme tout serveur.",
  learnMore: "Lire la notice de confidentialité",
  loadFailed: "Impossible de lire ce réglage."
};

// locales/it.json
var it_default = {
  title: "Statistiche d’uso anonime",
  share: "Condividi statistiche d’uso anonime",
  turnOff: "Turn off",
  turnOn: "Turn on",
  details: "What is sent",
  more: "More actions",
  close: "Close",
  sentTitle: "Cosa viene inviato",
  sent: "App version, operating system, processor type and licence tier; app starts and updates; which parts of the app are opened; setup steps; features used and whether they worked; turns, their duration, outcome and token counts; which built-in tools and AI providers are used; a daily count of agents, projects and plugins; task, plugin, licence and browser actions.",
  neverTitle: "Cosa non viene mai inviato",
  never: "Your prompts, answers or files; names of your projects, agents, skills, routines or MCP servers; paths, URLs and commands; error messages; your email, user name or computer name. Your network address is never put in an event, though the server sees it, like any server.",
  learnMore: "Leggi l’informativa sulla privacy",
  loadFailed: "Impossibile leggere questa impostazione."
};

// locales/ja.json
var ja_default = {
  title: "匿名の使用状況統計",
  share: "匿名の使用状況統計を共有",
  turnOff: "Turn off",
  turnOn: "Turn on",
  details: "What is sent",
  more: "More actions",
  close: "Close",
  sentTitle: "送信されるもの",
  sent: "App version, operating system, processor type and licence tier; app starts and updates; which parts of the app are opened; setup steps; features used and whether they worked; turns, their duration, outcome and token counts; which built-in tools and AI providers are used; a daily count of agents, projects and plugins; task, plugin, licence and browser actions.",
  neverTitle: "送信されないもの",
  never: "Your prompts, answers or files; names of your projects, agents, skills, routines or MCP servers; paths, URLs and commands; error messages; your email, user name or computer name. Your network address is never put in an event, though the server sees it, like any server.",
  learnMore: "プライバシーに関する通知を読む",
  loadFailed: "この設定を読み取れませんでした。"
};

// locales/ko.json
var ko_default = {
  title: "익명 사용 통계",
  share: "익명 사용 통계 공유",
  turnOff: "Turn off",
  turnOn: "Turn on",
  details: "What is sent",
  more: "More actions",
  close: "Close",
  sentTitle: "전송되는 것",
  sent: "App version, operating system, processor type and licence tier; app starts and updates; which parts of the app are opened; setup steps; features used and whether they worked; turns, their duration, outcome and token counts; which built-in tools and AI providers are used; a daily count of agents, projects and plugins; task, plugin, licence and browser actions.",
  neverTitle: "절대 전송되지 않는 것",
  never: "Your prompts, answers or files; names of your projects, agents, skills, routines or MCP servers; paths, URLs and commands; error messages; your email, user name or computer name. Your network address is never put in an event, though the server sees it, like any server.",
  learnMore: "개인정보 처리 안내 읽기",
  loadFailed: "이 설정을 읽을 수 없습니다."
};

// locales/nl.json
var nl_default = {
  title: "Anonieme gebruiksstatistieken",
  share: "Anonieme gebruiksstatistieken delen",
  turnOff: "Turn off",
  turnOn: "Turn on",
  details: "What is sent",
  more: "More actions",
  close: "Close",
  sentTitle: "Wat er wordt verstuurd",
  sent: "App version, operating system, processor type and licence tier; app starts and updates; which parts of the app are opened; setup steps; features used and whether they worked; turns, their duration, outcome and token counts; which built-in tools and AI providers are used; a daily count of agents, projects and plugins; task, plugin, licence and browser actions.",
  neverTitle: "Wat er nooit wordt verstuurd",
  never: "Your prompts, answers or files; names of your projects, agents, skills, routines or MCP servers; paths, URLs and commands; error messages; your email, user name or computer name. Your network address is never put in an event, though the server sees it, like any server.",
  learnMore: "Privacyverklaring lezen",
  loadFailed: "Deze instelling kon niet worden gelezen."
};

// locales/pl.json
var pl_default = {
  title: "Anonimowe statystyki użycia",
  share: "Udostępniaj anonimowe statystyki użycia",
  turnOff: "Turn off",
  turnOn: "Turn on",
  details: "What is sent",
  more: "More actions",
  close: "Close",
  sentTitle: "Co jest wysyłane",
  sent: "App version, operating system, processor type and licence tier; app starts and updates; which parts of the app are opened; setup steps; features used and whether they worked; turns, their duration, outcome and token counts; which built-in tools and AI providers are used; a daily count of agents, projects and plugins; task, plugin, licence and browser actions.",
  neverTitle: "Co nigdy nie jest wysyłane",
  never: "Your prompts, answers or files; names of your projects, agents, skills, routines or MCP servers; paths, URLs and commands; error messages; your email, user name or computer name. Your network address is never put in an event, though the server sees it, like any server.",
  learnMore: "Przeczytaj informację o prywatności",
  loadFailed: "Nie udało się odczytać tego ustawienia."
};

// locales/pt-BR.json
var pt_BR_default = {
  title: "Estatísticas de uso anônimas",
  share: "Compartilhar estatísticas de uso anônimas",
  turnOff: "Turn off",
  turnOn: "Turn on",
  details: "What is sent",
  more: "More actions",
  close: "Close",
  sentTitle: "O que é enviado",
  sent: "App version, operating system, processor type and licence tier; app starts and updates; which parts of the app are opened; setup steps; features used and whether they worked; turns, their duration, outcome and token counts; which built-in tools and AI providers are used; a daily count of agents, projects and plugins; task, plugin, licence and browser actions.",
  neverTitle: "O que nunca é enviado",
  never: "Your prompts, answers or files; names of your projects, agents, skills, routines or MCP servers; paths, URLs and commands; error messages; your email, user name or computer name. Your network address is never put in an event, though the server sees it, like any server.",
  learnMore: "Ler o aviso de privacidade",
  loadFailed: "Não foi possível ler esta configuração."
};

// locales/zh-CN.json
var zh_CN_default = {
  title: "匿名使用统计",
  share: "共享匿名使用统计",
  turnOff: "Turn off",
  turnOn: "Turn on",
  details: "What is sent",
  more: "More actions",
  close: "Close",
  sentTitle: "会发送哪些信息",
  sent: "App version, operating system, processor type and licence tier; app starts and updates; which parts of the app are opened; setup steps; features used and whether they worked; turns, their duration, outcome and token counts; which built-in tools and AI providers are used; a daily count of agents, projects and plugins; task, plugin, licence and browser actions.",
  neverTitle: "绝不会发送哪些信息",
  never: "Your prompts, answers or files; names of your projects, agents, skills, routines or MCP servers; paths, URLs and commands; error messages; your email, user name or computer name. Your network address is never put in an event, though the server sees it, like any server.",
  learnMore: "阅读隐私声明",
  loadFailed: "无法读取此设置。"
};

// src/strings.ts
var t = createTranslator({ de: de_default, en: en_default, es: es_default, fr: fr_default, it: it_default, ja: ja_default, ko: ko_default, nl: nl_default, pl: pl_default, "pt-BR": pt_BR_default, "zh-CN": zh_CN_default });

// src/settings.tsx
function TelemetrySettings() {
  const [pref, setPref] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [details, setDetails] = useState(false);
  const load = useCallback(async () => {
    const read = await fetchTelemetryPreference();
    if (read) setPref(read);
    else setError(t("loadFailed"));
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  const toggle = async (enabled) => {
    setBusy(true);
    setError("");
    const result = await putTelemetryPreference(enabled);
    if (result.ok) setPref(result.pref);
    else setError(result.message);
    setBusy(false);
  };
  return /* @__PURE__ */ createElement4("div", { className: "max-w-2xl space-y-2", "data-telemetry-settings": "" }, /* @__PURE__ */ createElement4(ProviderSection, { title: t("title") }, /* @__PURE__ */ createElement4(
    ProviderSettingRow,
    {
      "data-telemetry-row": "",
      title: t("share"),
      status: pref ? /* @__PURE__ */ createElement4("span", null, telemetryStatusText(pref)) : void 0,
      action: pref?.editable ? /* @__PURE__ */ createElement4(
        Button,
        {
          type: "button",
          size: "sm",
          variant: "outline",
          className: "h-8",
          disabled: busy,
          onClick: () => {
            void toggle(!pref.enabled);
          },
          "data-telemetry-toggle": pref.enabled ? "off" : "on"
        },
        t(pref.enabled ? "turnOff" : "turnOn")
      ) : void 0,
      menu: /* @__PURE__ */ createElement4(Fragment2, null, /* @__PURE__ */ createElement4(DropdownMenuItem, { onSelect: () => {
        setDetails(true);
      }, "data-telemetry-details": "" }, t("details")), /* @__PURE__ */ createElement4(DropdownMenuItem, { asChild: true }, /* @__PURE__ */ createElement4("a", { href: PRIVACY_DOCS_URL, target: "_blank", rel: "noopener noreferrer", "data-telemetry-notice": "" }, t("learnMore"), /* @__PURE__ */ createElement4(ExternalLink, { className: "ml-auto size-3", "aria-hidden": true })))),
      menuLabel: t("more")
    }
  )), error && /* @__PURE__ */ createElement4("p", { role: "alert", className: "text-[12px] text-destructive" }, error), /* @__PURE__ */ createElement4(Dialog, { open: details, onOpenChange: setDetails }, /* @__PURE__ */ createElement4(DialogContent, { style: { maxWidth: "28rem" } }, /* @__PURE__ */ createElement4(DialogScope, null, /* @__PURE__ */ createElement4(DialogHeader, null, /* @__PURE__ */ createElement4(DialogTitle, null, t("title"))), /* @__PURE__ */ createElement4("div", { className: "space-y-3 text-[13px]" }, /* @__PURE__ */ createElement4("div", { className: "space-y-1" }, /* @__PURE__ */ createElement4("p", { className: "font-medium" }, t("sentTitle")), /* @__PURE__ */ createElement4("p", { className: "leading-snug text-muted-foreground" }, t("sent"))), /* @__PURE__ */ createElement4("div", { className: "space-y-1" }, /* @__PURE__ */ createElement4("p", { className: "font-medium" }, t("neverTitle")), /* @__PURE__ */ createElement4("p", { className: "leading-snug text-muted-foreground" }, t("never")))), /* @__PURE__ */ createElement4(DialogFooter, null, /* @__PURE__ */ createElement4(Button, { type: "button", variant: "ghost", onClick: () => {
    setDetails(false);
  } }, t("close")))))));
}
export {
  TelemetrySettings
};
