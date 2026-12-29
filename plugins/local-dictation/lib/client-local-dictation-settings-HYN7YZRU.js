"use client";
import {
  LoaderCircle,
  ModelActions,
  ModelStatusLine,
  activeModel,
  automaticModel,
  catalogLanguages,
  chosenModel,
  confirmsDownload,
  effectiveLanguage,
  formatBytes,
  languageName,
  localEngine,
  modelChoices,
  modelSize,
  modelStateView,
  modelView,
  preciseSuggestion,
  updateVoiceSettings,
  useLastSession,
  useLocalEngineState,
  useLocalModels,
  useLocalPackOffers,
  useVoiceSettings
} from "/api/ui/plugin-bundles/local-dictation/client-chunk-55ELCEWL.js";

// src/local-dictation-settings.tsx
import { createElement as createElement3, Fragment as Fragment2, useState as useState3 } from "react";
import { Button as Button3, getLocale as getLocale2, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, t as t3, useDictationSettingsPage } from "@timon/ui";

// src/model-catalog.tsx
import { createElement, Fragment, useState } from "react";
import { Button, getLocale, t } from "@timon/ui";
var NAMED_LANGUAGES = 4;
function languagesText(entry, locale) {
  const codes = entry.languages.codes.filter((code) => code !== "und");
  if (codes.length === 0) return t("dictation.catalog.detects");
  if (codes.length > NAMED_LANGUAGES) return t("dictation.catalog.languageCount", { count: codes.length });
  return codes.map((code) => languageName(code, locale)).join(", ");
}
function facts(entry, locale) {
  const parts = [formatBytes(entry.sizeBytes, locale)];
  if (entry.peakRamBytes) parts.push(t("dictation.catalog.peakMemory", { size: formatBytes(entry.peakRamBytes, locale) }));
  else if (entry.ramBytes) parts.push(t("dictation.catalog.memory", { size: formatBytes(entry.ramBytes, locale) }));
  parts.push(languagesText(entry, locale));
  if (entry.license) parts.push(entry.license.spdx);
  return parts.join(" · ");
}
function ModelDescription({ entry, usedFor }) {
  const locale = getLocale();
  return /* @__PURE__ */ createElement(Fragment, null, /* @__PURE__ */ createElement("div", { className: "flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1" }, /* @__PURE__ */ createElement("p", { className: "flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1 text-[13px] font-medium leading-snug" }, entry.label, entry.tier ? /* @__PURE__ */ createElement("span", { className: "rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-foreground/80" }, t(`dictation.catalog.tiers.${entry.tier}`)) : null), usedFor.length > 0 ? /* @__PURE__ */ createElement("span", { className: "rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary" }, t("dictation.catalog.usedFor", { languages: usedFor.join(", ") })) : null), /* @__PURE__ */ createElement("p", { className: "text-[12px] tabular-nums text-muted-foreground" }, facts(entry, locale)), entry.languages.mode === "required" ? /* @__PURE__ */ createElement("p", { className: "text-[12px] text-muted-foreground" }, t("dictation.catalog.languageRequired")) : null, entry.interim === "final-only" ? /* @__PURE__ */ createElement("p", { className: "text-[12px] text-muted-foreground" }, t("dictation.catalog.finalOnly")) : null, entry.origin.kind === "pack" ? /* @__PURE__ */ createElement("p", { className: "text-[12px] text-muted-foreground" }, t("dictation.catalog.fromPlugin", { plugin: entry.origin.pluginId })) : null, entry.origin.kind === "local" ? /* @__PURE__ */ createElement("p", { className: "text-[12px] text-warning" }, t("dictation.catalog.unverified")) : null, entry.license ? /* @__PURE__ */ createElement("p", { className: "text-[11px] leading-snug text-muted-foreground" }, entry.license.url ? /* @__PURE__ */ createElement("a", { href: entry.license.url, target: "_blank", rel: "noreferrer noopener", className: "underline-offset-2 hover:underline" }, entry.license.attribution) : entry.license.attribution) : null);
}
function ModelCard({ entry, engine, usedFor }) {
  const locale = getLocale();
  const store = localEngine();
  const [deleting, setDeleting] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const view = modelStateView(engine, entry.state, true);
  const size = formatBytes(entry.sizeBytes, locale);
  const downloadLabel = t("dictation.catalog.download", { size });
  const asksFirst = view.phase === "consent" && confirmsDownload(entry);
  return /* @__PURE__ */ createElement("li", { className: "space-y-2 rounded-xl bg-panel p-4" }, /* @__PURE__ */ createElement(ModelDescription, { entry, usedFor }), view.phase !== "consent" && view.phase !== "ready" ? /* @__PURE__ */ createElement(ModelStatusLine, { view }) : null, view.phase === "ready" && store ? /* @__PURE__ */ createElement(
    Button,
    {
      size: "sm",
      variant: "outline",
      disabled: deleting,
      onClick: () => {
        setDeleting(true);
        void store.remove(entry.id).finally(() => setDeleting(false));
      }
    },
    t("dictation.catalog.delete")
  ) : asksFirst && !confirming ? /* @__PURE__ */ createElement(Button, { size: "sm", onClick: () => setConfirming(true) }, downloadLabel) : /* @__PURE__ */ createElement(Fragment, null, asksFirst ? /* @__PURE__ */ createElement("p", { className: "rounded-md bg-muted/60 p-2.5 text-[12px] leading-snug tabular-nums" }, entry.peakRamBytes || entry.ramBytes ? t("dictation.catalog.confirmLarge", {
    model: entry.label,
    size,
    memory: formatBytes(entry.peakRamBytes ?? entry.ramBytes ?? 0, locale)
  }) : t("dictation.catalog.confirmLargeSize", { model: entry.label, size })) : null, /* @__PURE__ */ createElement(
    ModelActions,
    {
      view,
      modelId: entry.id,
      downloadLabel,
      onAccept: () => setConfirming(false),
      onClose: asksFirst ? () => setConfirming(false) : void 0
    }
  )));
}
var PACK_ERROR_KEYS = {
  invalid: "invalid",
  "unknown-family": "unknownFamily",
  exists: "exists",
  busy: "busy",
  "engine-unavailable": "engineUnavailable",
  "not-found": "notFound",
  unavailable: "unavailable"
};
function PackOfferCard({ entry }) {
  const locale = getLocale();
  const store = localEngine();
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState(null);
  const errorKey = error ? PACK_ERROR_KEYS[error] : void 0;
  return /* @__PURE__ */ createElement("li", { className: "space-y-2 rounded-xl bg-panel p-4" }, /* @__PURE__ */ createElement(ModelDescription, { entry, usedFor: [] }), errorKey ? /* @__PURE__ */ createElement("p", { className: "text-[12px] text-destructive" }, t(`dictation.catalog.packErrors.${errorKey}`)) : null, store && entry.origin.kind === "pack" ? /* @__PURE__ */ createElement(
    Button,
    {
      size: "sm",
      disabled: adding,
      onClick: () => {
        if (entry.origin.kind !== "pack") return;
        setAdding(true);
        setError(null);
        void store.proposePack(entry.origin.pluginId, entry.id).then((result) => {
          if (result && !result.ok) setError(result.code);
          else if (!result) setError("unavailable");
        }).finally(() => setAdding(false));
      }
    },
    t("dictation.catalog.addPack", { size: formatBytes(entry.sizeBytes, locale) })
  ) : null);
}
function catalogGroups(models, offers = []) {
  const groups = [
    { key: "installed", entries: models.filter((entry) => entry.origin.kind !== "local" && entry.state.status === "ready"), offers: [] },
    { key: "available", entries: models.filter((entry) => entry.origin.kind === "builtin" && entry.state.status !== "ready"), offers: [] },
    { key: "plugins", entries: models.filter((entry) => entry.origin.kind === "pack" && entry.state.status !== "ready"), offers },
    { key: "local", entries: models.filter((entry) => entry.origin.kind === "local"), offers: [] }
  ];
  return groups.filter((group) => group.entries.length > 0 || group.offers.length > 0);
}
function ModelCatalog({
  models,
  offers = [],
  engine,
  usedFor
}) {
  return /* @__PURE__ */ createElement("div", { className: "space-y-6" }, catalogGroups(models, offers).map((group) => /* @__PURE__ */ createElement("section", { key: group.key, className: "space-y-2" }, /* @__PURE__ */ createElement("h4", { className: "text-[13px] font-semibold tracking-[-0.01em]" }, t(`dictation.catalog.groups.${group.key}`)), /* @__PURE__ */ createElement("ul", { className: "space-y-3" }, group.entries.map((entry) => /* @__PURE__ */ createElement(ModelCard, { key: entry.id, entry, engine, usedFor: usedFor.get(entry.id) ?? [] })), group.offers.map((entry) => /* @__PURE__ */ createElement(PackOfferCard, { key: entry.id, entry }))))));
}

// src/model-import.tsx
import { createElement as createElement2, useState as useState2 } from "react";
import { Button as Button2, t as t2 } from "@timon/ui";
var FAMILY_NAMES = {
  "nemo-transducer": "NeMo transducer (Parakeet)",
  "nemo-canary": "NeMo Canary",
  whisper: "Whisper",
  "cohere-transcribe": "Cohere Transcribe"
};
function familyName(family) {
  return FAMILY_NAMES[family] ?? family;
}
function importStep(result, request, models) {
  if (!result) return { kind: "failed", code: "engine-unavailable" };
  if (result.ok) return { kind: "done", label: models?.find((entry) => entry.id === result.modelId)?.label ?? result.modelId };
  switch (result.code) {
    case "cancelled":
      return { kind: "idle" };
    case "family-needed":
      return { kind: "needs", candidates: result.candidates, family: null };
    case "languages-needed":
      return { kind: "needs", candidates: [], family: request.family ?? null };
    default:
      return { kind: "failed", code: result.code };
  }
}
function parseLanguageCodes(input) {
  const parts = input.toLowerCase().split(/[\s,;]+/).filter(Boolean);
  if (!parts.every((code) => /^[a-z]{2,3}$/.test(code))) return null;
  return [...new Set(parts)].slice(0, 200);
}
var ERROR_KEYS = {
  "engine-unavailable": "engineUnavailable",
  "not-a-folder": "notAFolder",
  "special-file": "specialFile",
  "nested-folder": "nestedFolder",
  "file-name": "fileName",
  "too-many-files": "tooManyFiles",
  "too-large": "tooLarge",
  "unsupported-family": "unsupportedFamily",
  "unsafe-graph": "unsafeGraph",
  "disk-full": "diskFull",
  "load-failed": "loadFailed"
};
function importErrorKey(code) {
  return `dictation.import.errors.${ERROR_KEYS[code] ?? code}`;
}
function ModelImport() {
  const store = localEngine();
  const [step, setStep] = useState2({ kind: "idle" });
  const [family, setFamily] = useState2(null);
  const [languages, setLanguages] = useState2("");
  const [invalidLanguages, setInvalidLanguages] = useState2(false);
  if (!store) return null;
  const pick = (request) => {
    setStep({ kind: "picking" });
    void store.importModel(request).then((result) => {
      const next = importStep(result, request, store.models());
      setStep(next);
      if (next.kind !== "needs") {
        setFamily(null);
        setLanguages("");
      } else if (next.family) {
        setFamily(next.family);
      }
    });
  };
  const pickAgain = () => {
    const codes = languages.trim() ? parseLanguageCodes(languages) : [];
    if (!codes) {
      setInvalidLanguages(true);
      return;
    }
    setInvalidLanguages(false);
    pick({ ...family ? { family } : {}, ...codes.length ? { languages: codes } : {} });
  };
  const needs = step.kind === "needs" ? step : null;
  return /* @__PURE__ */ createElement2("div", { className: "space-y-3 break-words rounded-xl bg-panel p-4" }, /* @__PURE__ */ createElement2("div", { className: "flex flex-wrap items-center justify-between gap-3" }, /* @__PURE__ */ createElement2("p", { className: "text-[12px] leading-snug text-muted-foreground" }, t2("dictation.import.trust")), /* @__PURE__ */ createElement2(Button2, { size: "sm", variant: "outline", disabled: step.kind === "picking", onClick: () => pick({}) }, step.kind === "picking" ? /* @__PURE__ */ createElement2(LoaderCircle, { className: "size-3.5 animate-spin" }) : null, t2("dictation.import.button"))), step.kind === "done" ? /* @__PURE__ */ createElement2("p", { role: "status", className: "text-[12px] text-muted-foreground" }, t2("dictation.import.done", { model: step.label })) : null, step.kind === "failed" ? /* @__PURE__ */ createElement2("p", { role: "alert", className: "text-[12px] text-destructive" }, t2(importErrorKey(step.code))) : null, needs ? /* @__PURE__ */ createElement2("div", { className: "space-y-3" }, needs.candidates.length > 0 ? /* @__PURE__ */ createElement2("div", { className: "space-y-1.5" }, /* @__PURE__ */ createElement2("p", { className: "text-[12px] font-medium" }, t2("dictation.import.whichFamily")), /* @__PURE__ */ createElement2("div", { className: "flex flex-wrap gap-2", role: "group", "aria-label": t2("dictation.import.whichFamily") }, needs.candidates.map((candidate) => /* @__PURE__ */ createElement2(
    Button2,
    {
      key: candidate,
      size: "sm",
      variant: family === candidate ? "secondary" : "ghost",
      "aria-pressed": family === candidate,
      onClick: () => setFamily(candidate)
    },
    familyName(candidate)
  )))) : null, /* @__PURE__ */ createElement2("label", { className: "block space-y-1.5" }, /* @__PURE__ */ createElement2("span", { className: "block text-[12px] font-medium" }, t2("dictation.import.languages")), /* @__PURE__ */ createElement2(
    "input",
    {
      value: languages,
      onChange: (event) => {
        setLanguages(event.target.value);
        setInvalidLanguages(false);
      },
      placeholder: "fr, en",
      "aria-invalid": invalidLanguages,
      className: "h-8 w-full max-w-xs rounded-md bg-field/60 px-2.5 text-[13px] outline-none focus-visible:ring-1 focus-visible:ring-ring [@media_(pointer:coarse)]:text-[16px]"
    }
  ), /* @__PURE__ */ createElement2("span", { className: `block text-[12px] ${invalidLanguages ? "text-destructive" : "text-muted-foreground"}` }, t2(invalidLanguages ? "dictation.import.languagesInvalid" : "dictation.import.languagesHint"))), /* @__PURE__ */ createElement2("div", { className: "flex flex-wrap gap-2" }, /* @__PURE__ */ createElement2(Button2, { size: "sm", disabled: needs.candidates.length > 0 && !family, onClick: pickAgain }, t2("dictation.import.pickAgain")), /* @__PURE__ */ createElement2(Button2, { size: "sm", variant: "ghost", onClick: () => setStep({ kind: "idle" }) }, t2("dictation.model.cancel")))) : null);
}

// src/local-dictation-settings.tsx
function LocalDictationSettings() {
  const state = useLocalEngineState();
  const models = useLocalModels();
  const page = useDictationSettingsPage();
  if (models) return /* @__PURE__ */ createElement3(VoicePane, { state, models });
  if (page?.isOpen) return /* @__PURE__ */ createElement3(SingleModelPane, { state });
  const view = modelView(state, true);
  return /* @__PURE__ */ createElement3(ModelsRow, { status: view.phase === "consent" ? t3("dictation.settings.notDownloaded") : /* @__PURE__ */ createElement3(ModelStatusLine, { view }) });
}
function ModelsRow({ status }) {
  const page = useDictationSettingsPage();
  return /* @__PURE__ */ createElement3("div", { className: "order-last flex items-center justify-between gap-3" }, /* @__PURE__ */ createElement3("div", { className: "min-w-0 space-y-1" }, /* @__PURE__ */ createElement3("p", { className: "text-[13px] font-medium" }, t3("dictation.settings.models")), /* @__PURE__ */ createElement3("div", { className: "space-y-1 break-words text-xs text-muted-foreground" }, status)), /* @__PURE__ */ createElement3(Button3, { className: "h-7 shrink-0 text-xs", type: "button", size: "sm", variant: "outline", disabled: !page, onClick: page?.open }, t3("dictation.settings.manage")));
}
function SingleModelPane({ state }) {
  const view = modelView(state, true);
  const [deleting, setDeleting] = useState3(false);
  const engine = localEngine();
  return /* @__PURE__ */ createElement3("div", { className: "space-y-3 rounded-xl bg-panel p-4 [&_button]:h-auto [&_button]:min-h-8 [&_button]:max-w-full [&_button]:whitespace-normal" }, /* @__PURE__ */ createElement3("p", { className: "max-w-[65ch] text-[12px] leading-snug text-muted-foreground" }, view.totalBytes > 0 ? t3("dictation.settings.description", { size: modelSize(view) }) : t3("dictation.settings.descriptionNoSize")), view.phase === "consent" ? /* @__PURE__ */ createElement3("p", { className: "text-[12px] text-muted-foreground" }, t3("dictation.settings.notDownloaded")) : /* @__PURE__ */ createElement3(ModelStatusLine, { view }), view.phase === "ready" && engine ? /* @__PURE__ */ createElement3(
    Button3,
    {
      size: "sm",
      variant: "outline",
      disabled: deleting,
      onClick: () => {
        setDeleting(true);
        void engine.remove().finally(() => setDeleting(false));
      }
    },
    t3("dictation.settings.delete")
  ) : /* @__PURE__ */ createElement3(ModelActions, { view }));
}
var INTERIM_CHOICES = [
  { value: "auto", key: "auto" },
  { value: "live", key: "live" },
  { value: "delayed", key: "delayed" },
  { value: "final-only", key: "finalOnly" }
];
var AUTOMATIC = "__automatic";
function languageLabel(code, locale, inSentence = false) {
  return code === "auto" ? t3("dictation.voice.auto") : languageName(code, locale, inSentence);
}
function perLanguageRows(lang, settings, models) {
  const rows = /* @__PURE__ */ new Set(["auto"]);
  if (lang !== "auto") rows.add(lang);
  for (const code of catalogLanguages(models)) {
    if (modelChoices(code, models).length > 1 || chosenModel(code, settings, models)) rows.add(code);
  }
  return [...rows];
}
function VoicePane({ state, models }) {
  const settings = useVoiceSettings();
  const locale = getLocale2();
  const lang = effectiveLanguage(settings.language, locale, models);
  const engine = state?.engine ?? "available";
  const active = activeModel(lang, settings, models);
  const page = useDictationSettingsPage();
  if (page?.isOpen) return /* @__PURE__ */ createElement3(ModelManager, { lang, settings, models, engine, active });
  const selectClass = "h-7 w-40 max-w-[60%] shrink-0 text-[12px]";
  const downloads = models.filter(({ state: state2 }) => state2.status !== "absent" && state2.status !== "ready");
  return /* @__PURE__ */ createElement3(Fragment2, null, /* @__PURE__ */ createElement3("div", { className: "flex items-center justify-between gap-3" }, /* @__PURE__ */ createElement3("label", { htmlFor: "dictation-language", className: "text-[13px] font-medium" }, t3("dictation.voice.language")), /* @__PURE__ */ createElement3(Select, { value: lang, onValueChange: (language) => updateVoiceSettings((current) => ({ ...current, language })) }, /* @__PURE__ */ createElement3(
    SelectTrigger,
    {
      id: "dictation-language",
      className: selectClass,
      title: t3(lang === "auto" ? "dictation.voice.languageAutoHint" : "dictation.voice.languageHint", { language: languageLabel(lang, locale, true) })
    },
    /* @__PURE__ */ createElement3(SelectValue, null)
  ), /* @__PURE__ */ createElement3(SelectContent, null, /* @__PURE__ */ createElement3(SelectItem, { value: "auto" }, t3("dictation.voice.auto")), catalogLanguages(models).map((code) => /* @__PURE__ */ createElement3(SelectItem, { key: code, value: code }, languageName(code, locale)))))), /* @__PURE__ */ createElement3("div", { className: "flex items-center justify-between gap-3" }, /* @__PURE__ */ createElement3("label", { htmlFor: "dictation-interim", className: "text-[13px] font-medium" }, t3("dictation.voice.interim")), /* @__PURE__ */ createElement3(
    Select,
    {
      value: settings.interim,
      onValueChange: (next) => {
        const choice = INTERIM_CHOICES.find(({ value }) => value === next);
        if (choice) updateVoiceSettings((current) => ({ ...current, interim: choice.value }));
      }
    },
    /* @__PURE__ */ createElement3(SelectTrigger, { id: "dictation-interim", className: selectClass, title: t3("dictation.voice.interimHint") }, /* @__PURE__ */ createElement3(SelectValue, null)),
    /* @__PURE__ */ createElement3(SelectContent, null, INTERIM_CHOICES.map(({ value, key }) => /* @__PURE__ */ createElement3(SelectItem, { key: value, value }, t3(`dictation.voice.interimChoices.${key}`))))
  )), /* @__PURE__ */ createElement3(ModelsRow, { status: engine !== "available" ? t3("dictation.model.unavailable") : /* @__PURE__ */ createElement3(Fragment2, null, active ? /* @__PURE__ */ createElement3("p", null, active.label) : downloads.length === 0 ? t3("dictation.settings.notDownloaded") : null, downloads.map((entry) => /* @__PURE__ */ createElement3("div", { key: entry.id }, entry.label, /* @__PURE__ */ createElement3(ModelStatusLine, { view: modelStateView(engine, entry.state, true) })))) }));
}
function ModelManager({ lang, settings, models, engine, active }) {
  const last = useLastSession();
  const offers = useLocalPackOffers();
  const usedFor = new Map(active ? [[active.id, [languageLabel(lang, getLocale2())]]] : []);
  const precise = engine === "available" ? preciseSuggestion(lang, models) : null;
  const lastModel = last ? models.find((entry) => entry.id === last.modelId)?.label ?? last.modelId : null;
  return /* @__PURE__ */ createElement3("div", { className: "space-y-6 [&_button:not([role=combobox])]:h-auto [&_button]:min-h-8 [&_button]:max-w-full [&_button:not([role=combobox])]:whitespace-normal" }, last && lastModel ? /* @__PURE__ */ createElement3("p", { className: "break-words text-xs text-muted-foreground" }, t3("dictation.voice.lastSession", {
    model: lastModel,
    language: languageLabel(last.language ?? "auto", getLocale2(), true),
    interim: t3(`dictation.voice.interimChoices.${last.interim === "final-only" ? "finalOnly" : last.interim}`)
  })) : null, precise ? /* @__PURE__ */ createElement3(PreciseModelCard, { entry: precise, lang, engine }) : null, engine === "available" ? /* @__PURE__ */ createElement3(Fragment2, null, /* @__PURE__ */ createElement3(ModelImport, null), /* @__PURE__ */ createElement3(ModelCatalog, { models, offers, engine, usedFor }), /* @__PURE__ */ createElement3(PerLanguageModels, { lang, settings, models })) : /* @__PURE__ */ createElement3("p", { className: "text-[12px] text-muted-foreground" }, t3("dictation.model.unavailable")));
}
function PreciseModelCard({ entry, lang, engine }) {
  const locale = getLocale2();
  const view = modelStateView(engine, entry.state, true);
  const language = languageName(lang, locale, true);
  const size = formatBytes(entry.sizeBytes, locale);
  return /* @__PURE__ */ createElement3("div", { className: "space-y-3 rounded-xl bg-panel p-4" }, /* @__PURE__ */ createElement3("p", { className: "text-[13px] font-medium" }, t3("dictation.voice.preciseTitle", { language, size })), /* @__PURE__ */ createElement3("p", { className: "max-w-[65ch] text-[12px] leading-snug text-muted-foreground" }, t3("dictation.voice.preciseBody", { model: entry.label, language })), view.phase !== "consent" ? /* @__PURE__ */ createElement3(ModelStatusLine, { view }) : null, /* @__PURE__ */ createElement3(ModelActions, { view, modelId: entry.id, downloadLabel: t3("dictation.catalog.download", { size }) }));
}
function PerLanguageModels({ lang, settings, models }) {
  const locale = getLocale2();
  return /* @__PURE__ */ createElement3("details", { className: "rounded-xl bg-panel p-4" }, /* @__PURE__ */ createElement3("summary", { className: "cursor-pointer text-[13px] font-medium" }, t3("dictation.voice.perLanguage")), /* @__PURE__ */ createElement3("p", { className: "mt-2 max-w-[65ch] text-[12px] leading-snug text-muted-foreground" }, t3("dictation.voice.perLanguageHint")), /* @__PURE__ */ createElement3("ul", { className: "mt-3 space-y-2" }, perLanguageRows(lang, settings, models).map((code) => {
    const choices = modelChoices(code, models);
    const chosen = chosenModel(code, settings, models);
    const automatic = automaticModel(code, models);
    const id = `dictation-model-${code}`;
    return /* @__PURE__ */ createElement3("li", { key: code, className: "flex flex-wrap items-center justify-between gap-2" }, /* @__PURE__ */ createElement3("span", { id, className: "text-[13px]" }, languageLabel(code, locale)), /* @__PURE__ */ createElement3(
      Select,
      {
        value: chosen?.id ?? AUTOMATIC,
        disabled: choices.length === 0,
        onValueChange: (value) => {
          updateVoiceSettings((current) => {
            const next = { ...current.models };
            if (value === AUTOMATIC) delete next[code];
            else next[code] = value;
            return { ...current, models: next };
          });
        }
      },
      /* @__PURE__ */ createElement3(SelectTrigger, { "aria-labelledby": id, className: "w-64 min-w-0 max-w-full" }, /* @__PURE__ */ createElement3(SelectValue, null)),
      /* @__PURE__ */ createElement3(SelectContent, null, /* @__PURE__ */ createElement3(SelectItem, { value: AUTOMATIC }, automatic ? t3("dictation.voice.automaticModel", { model: automatic.label }) : t3("dictation.voice.automatic")), choices.map((entry) => /* @__PURE__ */ createElement3(SelectItem, { key: entry.id, value: entry.id }, entry.label)))
    ));
  })));
}
export {
  LocalDictationSettings,
  perLanguageRows
};
