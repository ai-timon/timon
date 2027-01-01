"use client";
import {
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
} from "/api/ui/plugin-bundles/local-dictation/client-chunk-WRI5NO3N.js";

// src/local-dictation-settings.tsx
import { createElement as createElement3, Fragment as Fragment2, useState as useState3 } from "react";
import { Disclosure, SettingsSection as SettingsSection2, useInlineConfirm as useInlineConfirm2 } from "@timon/system";
import { getLocale as getLocale2, KitButton as KitButton3, KitSelect, KitSettingsRow as KitSettingsRow3, t as t3, useDictationSettingsPage } from "@timon/ui";

// src/model-catalog.tsx
import { createElement as createElement2, Fragment, useState as useState2 } from "react";
import { SettingsSection, useInlineConfirm } from "@timon/system";
import { getLocale, KitButton as KitButton2, KitSettingsRow as KitSettingsRow2, t as t2 } from "@timon/ui";

// src/model-import.tsx
import { createElement, useState } from "react";
import { KitButton, KitInput, KitSettingsRow, t } from "@timon/ui";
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
  const [step, setStep] = useState({ kind: "idle" });
  const [family, setFamily] = useState(null);
  const [languages, setLanguages] = useState("");
  const [invalidLanguages, setInvalidLanguages] = useState(false);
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
  return /* @__PURE__ */ createElement(
    KitSettingsRow,
    {
      variant: "segmented",
      title: t("dictation.import.title"),
      description: step.kind === "done" ? /* @__PURE__ */ createElement("span", { role: "status" }, t("dictation.import.done", { model: step.label })) : t("dictation.import.trust"),
      error: step.kind === "failed" ? t(importErrorKey(step.code)) : void 0,
      control: (p) => /* @__PURE__ */ createElement(KitButton, { size: "sm", "aria-describedby": p["aria-describedby"], loading: step.kind === "picking", onClick: () => pick({}) }, t("dictation.import.button")),
      below: needs ? /* @__PURE__ */ createElement("div", { className: "flex flex-col gap-4 rounded-kit-item bg-kit-surface-3 p-4" }, needs.candidates.length > 0 ? /* @__PURE__ */ createElement("div", { className: "flex flex-col gap-2" }, /* @__PURE__ */ createElement("p", { className: "text-kit-ui text-kit-foreground" }, t("dictation.import.whichFamily")), /* @__PURE__ */ createElement("div", { className: "flex flex-wrap gap-2", role: "group", "aria-label": t("dictation.import.whichFamily") }, needs.candidates.map((candidate) => /* @__PURE__ */ createElement(
        KitButton,
        {
          key: candidate,
          size: "sm",
          variant: family === candidate ? "primary" : "secondary",
          "aria-pressed": family === candidate,
          onClick: () => setFamily(candidate)
        },
        familyName(candidate)
      )))) : null, /* @__PURE__ */ createElement(
        KitInput,
        {
          label: t("dictation.import.languages"),
          value: languages,
          onChange: (event) => {
            setLanguages(event.target.value);
            setInvalidLanguages(false);
          },
          placeholder: "fr, en",
          help: invalidLanguages ? void 0 : t("dictation.import.languagesHint"),
          error: invalidLanguages ? t("dictation.import.languagesInvalid") : void 0
        }
      ), /* @__PURE__ */ createElement("div", { className: "flex flex-wrap justify-end gap-2" }, /* @__PURE__ */ createElement(KitButton, { size: "sm", variant: "ghost", onClick: () => setStep({ kind: "idle" }) }, t("dictation.model.cancel")), /* @__PURE__ */ createElement(KitButton, { size: "sm", variant: "primary", disabled: needs.candidates.length > 0 && !family, onClick: pickAgain }, t("dictation.import.pickAgain")))) : void 0
    }
  );
}

// src/model-catalog.tsx
var NAMED_LANGUAGES = 4;
function languagesText(entry, locale) {
  const codes = entry.languages.codes.filter((code) => code !== "und");
  if (codes.length === 0) return t2("dictation.catalog.detects");
  if (codes.length > NAMED_LANGUAGES) return t2("dictation.catalog.languageCount", { count: codes.length });
  return codes.map((code) => languageName(code, locale)).join(", ");
}
function facts(entry, locale) {
  const parts = [formatBytes(entry.sizeBytes, locale)];
  if (entry.tier) parts.unshift(t2(`dictation.catalog.tiers.${entry.tier}`));
  if (entry.peakRamBytes) parts.push(t2("dictation.catalog.peakMemory", { size: formatBytes(entry.peakRamBytes, locale) }));
  else if (entry.ramBytes) parts.push(t2("dictation.catalog.memory", { size: formatBytes(entry.ramBytes, locale) }));
  parts.push(languagesText(entry, locale));
  if (entry.license) parts.push(entry.license.spdx);
  return parts.join(" · ");
}
function ModelDescription({ entry, usedFor }) {
  const { license } = entry;
  return /* @__PURE__ */ createElement2(Fragment, null, /* @__PURE__ */ createElement2("span", { className: "block tabular-nums" }, facts(entry, getLocale())), usedFor.length > 0 ? /* @__PURE__ */ createElement2("span", { className: "block text-kit-foreground-2" }, t2("dictation.catalog.usedFor", { languages: usedFor.join(", ") })) : null, entry.languages.mode === "required" ? /* @__PURE__ */ createElement2("span", { className: "block" }, t2("dictation.catalog.languageRequired")) : null, entry.interim === "final-only" ? /* @__PURE__ */ createElement2("span", { className: "block" }, t2("dictation.catalog.finalOnly")) : null, entry.origin.kind === "pack" ? /* @__PURE__ */ createElement2("span", { className: "block" }, t2("dictation.catalog.fromPlugin", { plugin: entry.origin.pluginId })) : null, entry.origin.kind === "local" ? /* @__PURE__ */ createElement2("span", { className: "block text-warning" }, t2("dictation.catalog.unverified")) : null, license ? /* @__PURE__ */ createElement2("span", { className: "block" }, license.url ? /* @__PURE__ */ createElement2("a", { href: license.url, target: "_blank", rel: "noreferrer noopener", className: "underline-offset-2 hover:underline" }, license.attribution) : license.attribution) : null);
}
function ModelRow({ entry, engine, usedFor }) {
  const locale = getLocale();
  const store = localEngine();
  const { ask, question } = useInlineConfirm();
  const [deleting, setDeleting] = useState2(false);
  const view = modelStateView(engine, entry.state, true);
  const size = formatBytes(entry.sizeBytes, locale);
  const downloadLabel = t2("dictation.catalog.download", { size });
  const memory = entry.peakRamBytes ?? entry.ramBytes;
  const remove = async () => {
    if (!store) return;
    const yes = await ask({
      title: t2("dictation.catalog.deleteConfirm", { model: entry.label }),
      confirmLabel: t2("dictation.catalog.delete"),
      destructive: true
    });
    if (!yes) return;
    setDeleting(true);
    await store.remove(entry.id).finally(() => setDeleting(false));
  };
  const downloadLarge = async () => {
    const yes = await ask({
      title: memory ? t2("dictation.catalog.confirmLarge", { model: entry.label, size, memory: formatBytes(memory, locale) }) : t2("dictation.catalog.confirmLargeSize", { model: entry.label, size }),
      confirmLabel: downloadLabel
    });
    if (yes) void store?.download(entry.id);
  };
  const status = view.phase !== "consent" && view.phase !== "ready" ? /* @__PURE__ */ createElement2(ModelStatusLine, { view }) : null;
  const asked = question();
  return (
    // `segmented` for its layout: the button goes under the text on a phone.
    /* @__PURE__ */ createElement2(
      KitSettingsRow2,
      {
        variant: "segmented",
        title: entry.label,
        description: /* @__PURE__ */ createElement2(ModelDescription, { entry, usedFor }),
        below: status || asked ? /* @__PURE__ */ createElement2("div", { className: "flex flex-col gap-2" }, status ? /* @__PURE__ */ createElement2("div", { className: "px-2" }, status) : null, asked) : void 0,
        control: () => view.phase === "ready" && store ? /* @__PURE__ */ createElement2(KitButton2, { size: "sm", loading: deleting, onClick: () => {
          void remove();
        } }, t2("dictation.catalog.delete")) : view.phase === "consent" && confirmsDownload(entry) ? (
          // A large model asks once more before its first byte; a resume or a retry does not.
          /* @__PURE__ */ createElement2(KitButton2, { size: "sm", onClick: () => {
            void downloadLarge();
          } }, downloadLabel)
        ) : /* @__PURE__ */ createElement2(ModelActions, { view, modelId: entry.id, downloadLabel })
      }
    )
  );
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
function PackOfferRow({ entry }) {
  const store = localEngine();
  const [adding, setAdding] = useState2(false);
  const [error, setError] = useState2(null);
  const errorKey = error ? PACK_ERROR_KEYS[error] : void 0;
  const add = () => {
    if (!store || entry.origin.kind !== "pack") return;
    setAdding(true);
    setError(null);
    void store.proposePack(entry.origin.pluginId, entry.id).then((result) => {
      if (result && !result.ok) setError(result.code);
      else if (!result) setError("unavailable");
    }).finally(() => setAdding(false));
  };
  return /* @__PURE__ */ createElement2(
    KitSettingsRow2,
    {
      variant: "segmented",
      title: entry.label,
      description: /* @__PURE__ */ createElement2(ModelDescription, { entry, usedFor: [] }),
      error: errorKey ? t2(`dictation.catalog.packErrors.${errorKey}`) : void 0,
      control: () => store && entry.origin.kind === "pack" ? /* @__PURE__ */ createElement2(KitButton2, { size: "sm", loading: adding, onClick: add }, t2("dictation.catalog.addPack", { size: formatBytes(entry.sizeBytes, getLocale()) })) : /* @__PURE__ */ createElement2(Fragment, null)
    }
  );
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
  const groups = catalogGroups(models, offers);
  const local = groups.find(({ key }) => key === "local")?.entries ?? [];
  const row = (entry) => /* @__PURE__ */ createElement2(ModelRow, { key: entry.id, entry, engine, usedFor: usedFor.get(entry.id) ?? [] });
  return /* @__PURE__ */ createElement2(Fragment, null, groups.filter(({ key }) => key !== "local").map((group) => /* @__PURE__ */ createElement2(SettingsSection, { key: group.key, title: t2(`dictation.catalog.groups.${group.key}`) }, group.entries.map(row), group.offers.map((entry) => /* @__PURE__ */ createElement2(PackOfferRow, { key: entry.id, entry })))), /* @__PURE__ */ createElement2(SettingsSection, { title: t2("dictation.catalog.groups.local") }, local.map(row), /* @__PURE__ */ createElement2(ModelImport, null)));
}

// src/local-dictation-settings.tsx
function LocalDictationSettings() {
  const state = useLocalEngineState();
  const models = useLocalModels();
  const page = useDictationSettingsPage();
  if (models) return /* @__PURE__ */ createElement3(VoicePane, { state, models });
  if (page?.isOpen) return /* @__PURE__ */ createElement3(SingleModelPane, { state });
  const view = modelView(state, true);
  return /* @__PURE__ */ createElement3(SettingsSection2, { title: t3("dictation.settings.models") }, /* @__PURE__ */ createElement3(
    ModelsRow,
    {
      description: view.phase === "consent" ? t3("dictation.settings.notDownloaded") : void 0,
      status: view.phase === "consent" ? void 0 : /* @__PURE__ */ createElement3(ModelStatusLine, { view })
    }
  ));
}
function ModelsRow({ description, status }) {
  const page = useDictationSettingsPage();
  return /* @__PURE__ */ createElement3(
    KitSettingsRow3,
    {
      variant: "link",
      title: t3("dictation.catalog.title"),
      description,
      disabled: !page,
      onOpen: page?.open,
      below: status ? /* @__PURE__ */ createElement3("div", { className: "flex flex-col gap-2 px-2" }, status) : void 0
    }
  );
}
function SingleModelPane({ state }) {
  const view = modelView(state, true);
  const [deleting, setDeleting] = useState3(false);
  const { ask, question } = useInlineConfirm2();
  const engine = localEngine();
  const remove = async () => {
    if (!engine) return;
    if (!await ask({ title: t3("dictation.settings.deleteConfirm"), confirmLabel: t3("dictation.catalog.delete"), destructive: true })) return;
    setDeleting(true);
    await engine.remove().finally(() => setDeleting(false));
  };
  const asked = question();
  return /* @__PURE__ */ createElement3(SettingsSection2, null, /* @__PURE__ */ createElement3(
    KitSettingsRow3,
    {
      variant: "segmented",
      title: t3("dictation.settings.model"),
      description: /* @__PURE__ */ createElement3(Fragment2, null, view.totalBytes > 0 ? t3("dictation.settings.description", { size: modelSize(view) }) : t3("dictation.settings.descriptionNoSize"), view.phase === "consent" ? /* @__PURE__ */ createElement3("span", { className: "block" }, t3("dictation.settings.notDownloaded")) : null),
      below: view.phase !== "consent" || asked ? /* @__PURE__ */ createElement3("div", { className: "flex flex-col gap-2" }, /* @__PURE__ */ createElement3("div", { className: "px-2" }, /* @__PURE__ */ createElement3(ModelStatusLine, { view })), asked) : void 0,
      control: () => view.phase === "ready" && engine ? /* @__PURE__ */ createElement3(KitButton3, { size: "sm", loading: deleting, onClick: () => {
        void remove();
      } }, t3("dictation.catalog.delete")) : /* @__PURE__ */ createElement3(ModelActions, { view })
    }
  ));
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
  const downloads = models.filter(({ state: state2 }) => state2.status !== "absent" && state2.status !== "ready");
  const installed = models.filter(({ state: state2 }) => state2.status === "ready");
  const size = formatBytes(installed.reduce((sum, { sizeBytes }) => sum + sizeBytes, 0), locale);
  return /* @__PURE__ */ createElement3(Fragment2, null, /* @__PURE__ */ createElement3(SettingsSection2, { title: t3("dictation.voice.section") }, /* @__PURE__ */ createElement3(
    KitSettingsRow3,
    {
      variant: "select",
      title: t3("dictation.voice.language"),
      hint: t3(lang === "auto" ? "dictation.voice.languageAutoHint" : "dictation.voice.languageHint", { language: languageLabel(lang, locale, true) }),
      control: (p) => /* @__PURE__ */ createElement3(
        KitSelect,
        {
          ...p,
          id: "dictation-language",
          size: "sm",
          value: lang,
          onValueChange: (language) => updateVoiceSettings((current) => ({ ...current, language })),
          options: [
            { value: "auto", label: t3("dictation.voice.auto") },
            ...catalogLanguages(models).map((code) => ({ value: code, label: languageName(code, locale) }))
          ]
        }
      )
    }
  ), /* @__PURE__ */ createElement3(
    KitSettingsRow3,
    {
      variant: "select",
      title: t3("dictation.voice.interim"),
      description: t3("dictation.voice.interimHint"),
      control: (p) => /* @__PURE__ */ createElement3(
        KitSelect,
        {
          ...p,
          id: "dictation-interim",
          size: "sm",
          value: settings.interim,
          onValueChange: (next) => {
            const choice = INTERIM_CHOICES.find(({ value }) => value === next);
            if (choice) updateVoiceSettings((current) => ({ ...current, interim: choice.value }));
          },
          options: INTERIM_CHOICES.map(({ value, key }) => ({ value, label: t3(`dictation.voice.interimChoices.${key}`) }))
        }
      )
    }
  )), /* @__PURE__ */ createElement3(SettingsSection2, { title: t3("dictation.settings.models") }, engine === "available" && modelChoices(lang, models).length > 0 ? /* @__PURE__ */ createElement3(ModelChoiceRow, { title: t3("dictation.voice.model"), lang, settings, models }) : null, /* @__PURE__ */ createElement3(
    ModelsRow,
    {
      description: engine !== "available" ? t3("dictation.model.unavailable") : installed.length > 0 ? t3("dictation.settings.installed", { count: installed.length, size }) : downloads.length === 0 ? t3("dictation.settings.notDownloaded") : void 0,
      status: engine === "available" && downloads.length > 0 ? /* @__PURE__ */ createElement3(Fragment2, null, downloads.map((entry) => /* @__PURE__ */ createElement3("div", { key: entry.id, className: "flex flex-col gap-1" }, /* @__PURE__ */ createElement3("p", { className: "text-kit-small text-kit-foreground-2" }, entry.label), /* @__PURE__ */ createElement3(ModelStatusLine, { view: modelStateView(engine, entry.state, true) })))) : void 0
    }
  )));
}
function ModelChoiceRow({ title, lang, settings, models }) {
  const choices = modelChoices(lang, models);
  const automatic = automaticModel(lang, models);
  return /* @__PURE__ */ createElement3(
    KitSettingsRow3,
    {
      variant: "select",
      title,
      hint: t3("dictation.voice.perLanguageHint"),
      disabled: choices.length === 0,
      control: (p) => /* @__PURE__ */ createElement3(
        KitSelect,
        {
          ...p,
          size: "sm",
          className: "max-w-64",
          value: chosenModel(lang, settings, models)?.id ?? AUTOMATIC,
          onValueChange: (value) => {
            updateVoiceSettings((current) => {
              const next = { ...current.models };
              if (value === AUTOMATIC) delete next[lang];
              else next[lang] = value;
              return { ...current, models: next };
            });
          },
          options: [
            { value: AUTOMATIC, label: automatic ? t3("dictation.voice.automaticModel", { model: automatic.label }) : t3("dictation.voice.automatic") },
            ...choices.map((entry) => ({ value: entry.id, label: entry.label }))
          ]
        }
      )
    }
  );
}
function ModelManager({ lang, settings, models, engine, active }) {
  const last = useLastSession();
  const offers = useLocalPackOffers();
  const usedFor = new Map(active ? [[active.id, [languageLabel(lang, getLocale2())]]] : []);
  const precise = engine === "available" ? preciseSuggestion(lang, models) : null;
  const lastModel = last ? models.find((entry) => entry.id === last.modelId)?.label ?? last.modelId : null;
  return /* @__PURE__ */ createElement3(Fragment2, null, last && lastModel ? /* @__PURE__ */ createElement3("p", { className: "break-words text-kit-ui text-kit-muted-foreground" }, t3("dictation.voice.lastSession", {
    model: lastModel,
    language: languageLabel(last.language ?? "auto", getLocale2(), true),
    interim: t3(`dictation.voice.interimChoices.${last.interim === "final-only" ? "finalOnly" : last.interim}`)
  })) : null, precise ? /* @__PURE__ */ createElement3(PreciseModel, { entry: precise, lang, engine }) : null, engine === "available" ? /* @__PURE__ */ createElement3(Fragment2, null, /* @__PURE__ */ createElement3(ModelCatalog, { models, offers, engine, usedFor }), /* @__PURE__ */ createElement3(PerLanguageModels, { lang, settings, models })) : /* @__PURE__ */ createElement3("p", { className: "text-kit-ui text-kit-muted-foreground" }, t3("dictation.model.unavailable")));
}
function PreciseModel({ entry, lang, engine }) {
  const locale = getLocale2();
  const view = modelStateView(engine, entry.state, true);
  const language = languageName(lang, locale, true);
  const size = formatBytes(entry.sizeBytes, locale);
  return /* @__PURE__ */ createElement3(SettingsSection2, null, /* @__PURE__ */ createElement3(
    KitSettingsRow3,
    {
      variant: "segmented",
      title: t3("dictation.voice.preciseTitle", { language, size }),
      description: t3("dictation.voice.preciseBody", { model: entry.label, language }),
      below: view.phase !== "consent" ? /* @__PURE__ */ createElement3("div", { className: "px-2" }, /* @__PURE__ */ createElement3(ModelStatusLine, { view })) : void 0,
      control: () => /* @__PURE__ */ createElement3(ModelActions, { view, modelId: entry.id, downloadLabel: t3("dictation.catalog.download", { size }) })
    }
  ));
}
function PerLanguageModels({ lang, settings, models }) {
  const locale = getLocale2();
  return /* @__PURE__ */ createElement3(Disclosure, { title: t3("dictation.voice.perLanguage") }, /* @__PURE__ */ createElement3("p", { className: "mb-2 text-kit-ui text-kit-muted-foreground" }, t3("dictation.voice.perLanguageHint")), /* @__PURE__ */ createElement3(SettingsSection2, null, perLanguageRows(lang, settings, models).map((code) => /* @__PURE__ */ createElement3(ModelChoiceRow, { key: code, title: languageLabel(code, locale), lang: code, settings, models }))));
}
export {
  LocalDictationSettings,
  perLanguageRows
};
