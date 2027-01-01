import {
  Mic,
  ModelActions,
  ModelStatusLine,
  activeModel,
  chosenModel,
  effectiveLanguage,
  localEngine,
  modelSize,
  modelStateView,
  modelView,
  recommendedModel,
  useLocalEngineState,
  useLocalModels,
  useVoiceSettings,
  voiceSettings
} from "/api/ui/plugin-bundles/local-dictation/client-chunk-WRI5NO3N.js";

// src/client.tsx
import { createElement as createElement2, lazy, Suspense } from "react";
import { installPackageStyles, scopedToPackage, toast } from "@timon/system";

// timon:styles
var styles_default = ":where([data-timon-in-local-dictation]) .visible, :where([data-timon-in-local-dictation]).visible {\nvisibility: visible\n}\n:where([data-timon-in-local-dictation]) .mb-2, :where([data-timon-in-local-dictation]).mb-2 {\nmargin-bottom: 0.5rem\n}\n:where([data-timon-in-local-dictation]) .block, :where([data-timon-in-local-dictation]).block {\ndisplay: block\n}\n:where([data-timon-in-local-dictation]) .flex, :where([data-timon-in-local-dictation]).flex {\ndisplay: flex\n}\n:where([data-timon-in-local-dictation]) .inline-flex, :where([data-timon-in-local-dictation]).inline-flex {\ndisplay: inline-flex\n}\n:where([data-timon-in-local-dictation]) .grid, :where([data-timon-in-local-dictation]).grid {\ndisplay: grid\n}\n:where([data-timon-in-local-dictation]) .size-3\\.5, :where([data-timon-in-local-dictation]).size-3\\.5 {\nwidth: 0.875rem;\nheight: 0.875rem\n}\n:where([data-timon-in-local-dictation]) .size-4, :where([data-timon-in-local-dictation]).size-4 {\nwidth: 1rem;\nheight: 1rem\n}\n:where([data-timon-in-local-dictation]) .size-8, :where([data-timon-in-local-dictation]).size-8 {\nwidth: 2rem;\nheight: 2rem\n}\n:where([data-timon-in-local-dictation]) .w-\\[min\\(22rem\\2c calc\\(100vw-2rem\\)\\)\\], :where([data-timon-in-local-dictation]).w-\\[min\\(22rem\\2c calc\\(100vw-2rem\\)\\)\\] {\nwidth: min(22rem, calc(100vw - 2rem))\n}\n:where([data-timon-in-local-dictation]) .min-w-0, :where([data-timon-in-local-dictation]).min-w-0 {\nmin-width: 0px\n}\n:where([data-timon-in-local-dictation]) .max-w-64, :where([data-timon-in-local-dictation]).max-w-64 {\nmax-width: 16rem\n}\n:where([data-timon-in-local-dictation]) .shrink-0, :where([data-timon-in-local-dictation]).shrink-0 {\nflex-shrink: 0\n}\n@keyframes spin {\nto {\ntransform: rotate(360deg)\n}\n}\n:where([data-timon-in-local-dictation]) .animate-spin, :where([data-timon-in-local-dictation]).animate-spin {\nanimation: spin 1s linear infinite\n}\n:where([data-timon-in-local-dictation]) .flex-col, :where([data-timon-in-local-dictation]).flex-col {\nflex-direction: column\n}\n:where([data-timon-in-local-dictation]) .flex-wrap, :where([data-timon-in-local-dictation]).flex-wrap {\nflex-wrap: wrap\n}\n:where([data-timon-in-local-dictation]) .place-items-center, :where([data-timon-in-local-dictation]).place-items-center {\nplace-items: center\n}\n:where([data-timon-in-local-dictation]) .items-start, :where([data-timon-in-local-dictation]).items-start {\nalign-items: flex-start\n}\n:where([data-timon-in-local-dictation]) .items-center, :where([data-timon-in-local-dictation]).items-center {\nalign-items: center\n}\n:where([data-timon-in-local-dictation]) .justify-end, :where([data-timon-in-local-dictation]).justify-end {\njustify-content: flex-end\n}\n:where([data-timon-in-local-dictation]) .gap-1, :where([data-timon-in-local-dictation]).gap-1 {\ngap: 0.25rem\n}\n:where([data-timon-in-local-dictation]) .gap-1\\.5, :where([data-timon-in-local-dictation]).gap-1\\.5 {\ngap: 0.375rem\n}\n:where([data-timon-in-local-dictation]) .gap-2, :where([data-timon-in-local-dictation]).gap-2 {\ngap: 0.5rem\n}\n:where([data-timon-in-local-dictation]) .gap-3, :where([data-timon-in-local-dictation]).gap-3 {\ngap: 0.75rem\n}\n:where([data-timon-in-local-dictation]) .gap-4, :where([data-timon-in-local-dictation]).gap-4 {\ngap: 1rem\n}\n:where([data-timon-in-local-dictation]) :is(.space-y-1 > :not([hidden]) ~ :not([hidden])), :where([data-timon-in-local-dictation]):is(.space-y-1 > :not([hidden]) ~ :not([hidden])) {\n--tw-space-y-reverse: 0;\nmargin-top: calc(0.25rem * calc(1 - var(--tw-space-y-reverse)));\nmargin-bottom: calc(0.25rem * var(--tw-space-y-reverse))\n}\n:where([data-timon-in-local-dictation]) :is(.space-y-3 > :not([hidden]) ~ :not([hidden])), :where([data-timon-in-local-dictation]):is(.space-y-3 > :not([hidden]) ~ :not([hidden])) {\n--tw-space-y-reverse: 0;\nmargin-top: calc(0.75rem * calc(1 - var(--tw-space-y-reverse)));\nmargin-bottom: calc(0.75rem * var(--tw-space-y-reverse))\n}\n:where([data-timon-in-local-dictation]) .break-words, :where([data-timon-in-local-dictation]).break-words {\noverflow-wrap: break-word\n}\n:where([data-timon-in-local-dictation]) .rounded-kit-item, :where([data-timon-in-local-dictation]).rounded-kit-item {\nborder-radius: var(--kit-radius-item)\n}\n:where([data-timon-in-local-dictation]) .rounded-lg, :where([data-timon-in-local-dictation]).rounded-lg {\nborder-radius: var(--radius)\n}\n:where([data-timon-in-local-dictation]) .rounded-xl, :where([data-timon-in-local-dictation]).rounded-xl {\nborder-radius: min(16px, calc(var(--radius) * 1.2))\n}\n:where([data-timon-in-local-dictation]) .bg-background, :where([data-timon-in-local-dictation]).bg-background {\nbackground-color: hsl(var(--background))\n}\n:where([data-timon-in-local-dictation]) .bg-kit-surface-3, :where([data-timon-in-local-dictation]).bg-kit-surface-3 {\n--tw-bg-opacity: 1;\nbackground-color: color-mix(in srgb, var(--kit-surface-3) calc(var(--tw-bg-opacity, 1) * 100%), transparent)\n}\n:where([data-timon-in-local-dictation]) .bg-primary\\/10, :where([data-timon-in-local-dictation]).bg-primary\\/10 {\nbackground-color: hsl(var(--primary) / 0.1)\n}\n:where([data-timon-in-local-dictation]) .p-4, :where([data-timon-in-local-dictation]).p-4 {\npadding: 1rem\n}\n:where([data-timon-in-local-dictation]) .px-2, :where([data-timon-in-local-dictation]).px-2 {\npadding-left: 0.5rem;\npadding-right: 0.5rem\n}\n:where([data-timon-in-local-dictation]) .text-\\[12px\\], :where([data-timon-in-local-dictation]).text-\\[12px\\] {\nfont-size: 12px\n}\n:where([data-timon-in-local-dictation]) .text-\\[13px\\], :where([data-timon-in-local-dictation]).text-\\[13px\\] {\nfont-size: 13px\n}\n:where([data-timon-in-local-dictation]) .text-kit-small, :where([data-timon-in-local-dictation]).text-kit-small {\nfont-size: 12px;\nline-height: 17px;\nletter-spacing: 0em;\nfont-weight: 450\n}\n:where([data-timon-in-local-dictation]) .text-kit-ui, :where([data-timon-in-local-dictation]).text-kit-ui {\nfont-size: 13px;\nline-height: 18px;\nletter-spacing: 0em;\nfont-weight: 500\n}\n:where([data-timon-in-local-dictation]) .font-medium, :where([data-timon-in-local-dictation]).font-medium {\nfont-weight: 500\n}\n:where([data-timon-in-local-dictation]) .font-semibold, :where([data-timon-in-local-dictation]).font-semibold {\nfont-weight: 600\n}\n:where([data-timon-in-local-dictation]) .tabular-nums, :where([data-timon-in-local-dictation]).tabular-nums {\n--tw-numeric-spacing: tabular-nums;\nfont-variant-numeric: var(--tw-ordinal) var(--tw-slashed-zero) var(--tw-numeric-figure) var(--tw-numeric-spacing) var(--tw-numeric-fraction)\n}\n:where([data-timon-in-local-dictation]) .leading-snug, :where([data-timon-in-local-dictation]).leading-snug {\nline-height: 1.375\n}\n:where([data-timon-in-local-dictation]) .text-foreground, :where([data-timon-in-local-dictation]).text-foreground {\ncolor: hsl(var(--foreground))\n}\n:where([data-timon-in-local-dictation]) .text-kit-destructive, :where([data-timon-in-local-dictation]).text-kit-destructive {\n--tw-text-opacity: 1;\ncolor: color-mix(in srgb, var(--kit-destructive) calc(var(--tw-text-opacity, 1) * 100%), transparent)\n}\n:where([data-timon-in-local-dictation]) .text-kit-foreground, :where([data-timon-in-local-dictation]).text-kit-foreground {\n--tw-text-opacity: 1;\ncolor: color-mix(in srgb, var(--kit-foreground) calc(var(--tw-text-opacity, 1) * 100%), transparent)\n}\n:where([data-timon-in-local-dictation]) .text-kit-foreground-2, :where([data-timon-in-local-dictation]).text-kit-foreground-2 {\n--tw-text-opacity: 1;\ncolor: color-mix(in srgb, var(--kit-foreground-2) calc(var(--tw-text-opacity, 1) * 100%), transparent)\n}\n:where([data-timon-in-local-dictation]) .text-kit-muted-foreground, :where([data-timon-in-local-dictation]).text-kit-muted-foreground {\n--tw-text-opacity: 1;\ncolor: color-mix(in srgb, var(--kit-muted-foreground) calc(var(--tw-text-opacity, 1) * 100%), transparent)\n}\n:where([data-timon-in-local-dictation]) .text-muted-foreground, :where([data-timon-in-local-dictation]).text-muted-foreground {\ncolor: hsl(var(--muted-foreground))\n}\n:where([data-timon-in-local-dictation]) .text-primary, :where([data-timon-in-local-dictation]).text-primary {\ncolor: hsl(var(--primary))\n}\n:where([data-timon-in-local-dictation]) .text-warning, :where([data-timon-in-local-dictation]).text-warning {\ncolor: hsl(var(--warning))\n}\n:where([data-timon-in-local-dictation]) .underline-offset-2, :where([data-timon-in-local-dictation]).underline-offset-2 {\ntext-underline-offset: 2px\n}\n:where([data-timon-in-local-dictation]) .shadow-lg, :where([data-timon-in-local-dictation]).shadow-lg {\n--tw-shadow: 0 10px 15px -3px rgb(0 0 0 / 0.1), 0 4px 6px -4px rgb(0 0 0 / 0.1);\n--tw-shadow-colored: 0 10px 15px -3px var(--tw-shadow-color), 0 4px 6px -4px var(--tw-shadow-color);\nbox-shadow: var(--tw-ring-offset-shadow, 0 0 #0000), var(--tw-ring-shadow, 0 0 #0000), var(--tw-shadow)\n}\n:where([data-timon-in-local-dictation]) .ring-1, :where([data-timon-in-local-dictation]).ring-1 {\n--tw-ring-offset-shadow: var(--tw-ring-inset) 0 0 0 var(--tw-ring-offset-width) var(--tw-ring-offset-color);\n--tw-ring-shadow: var(--tw-ring-inset) 0 0 0 calc(1px + var(--tw-ring-offset-width)) var(--tw-ring-color);\nbox-shadow: var(--tw-ring-offset-shadow), var(--tw-ring-shadow), var(--tw-shadow, 0 0 #0000)\n}\n:where([data-timon-in-local-dictation]) .ring-foreground\\/5, :where([data-timon-in-local-dictation]).ring-foreground\\/5 {\n--tw-ring-color: hsl(var(--foreground) / 0.05)\n}\n:where([data-timon-in-local-dictation]) .filter, :where([data-timon-in-local-dictation]).filter {\nfilter: var(--tw-blur) var(--tw-brightness) var(--tw-contrast) var(--tw-grayscale) var(--tw-hue-rotate) var(--tw-invert) var(--tw-saturate) var(--tw-sepia) var(--tw-drop-shadow)\n}\n@keyframes enter {\nfrom {\nopacity: var(--tw-enter-opacity, 1);\ntransform: translate3d(var(--tw-enter-translate-x, 0), var(--tw-enter-translate-y, 0), 0) scale3d(var(--tw-enter-scale, 1), var(--tw-enter-scale, 1), var(--tw-enter-scale, 1)) rotate(var(--tw-enter-rotate, 0))\n}\n}\n@keyframes exit {\nto {\nopacity: var(--tw-exit-opacity, 1);\ntransform: translate3d(var(--tw-exit-translate-x, 0), var(--tw-exit-translate-y, 0), 0) scale3d(var(--tw-exit-scale, 1), var(--tw-exit-scale, 1), var(--tw-exit-scale, 1)) rotate(var(--tw-exit-rotate, 0))\n}\n}\n:where([data-timon-in-local-dictation]) .paused, :where([data-timon-in-local-dictation]).paused {\nanimation-play-state: paused\n}\n:where([data-timon-in-local-dictation]) .hover\\:underline:hover, :where([data-timon-in-local-dictation]).hover\\:underline:hover {\ntext-decoration-line: underline\n}";

// src/consent-card.tsx
import { createElement, useEffect, useState } from "react";
import { getLocale, t, useSettingsOpen } from "@timon/ui";
function LocalModelConsentCard({ onClose }) {
  const settingsOpen = useSettingsOpen();
  useEffect(() => {
    if (settingsOpen) onClose();
  }, [settingsOpen, onClose]);
  const state = useLocalEngineState();
  const models = useLocalModels();
  const settings = useVoiceSettings();
  const [accepted, setAccepted] = useState(false);
  if (settingsOpen) return null;
  const target = models ? recommendedModel(effectiveLanguage(settings.language, getLocale(), models), models) : null;
  const view = state && target ? modelStateView(state.engine, target.state, accepted) : modelView(state, accepted);
  return /* @__PURE__ */ createElement(
    "div",
    {
      role: "region",
      "aria-labelledby": "local-dictation-consent-title",
      className: "w-[min(22rem,calc(100vw-2rem))] space-y-3 rounded-xl bg-background p-4 text-foreground shadow-lg ring-1 ring-foreground/5"
    },
    /* @__PURE__ */ createElement("div", { className: "flex items-start gap-3" }, /* @__PURE__ */ createElement("span", { className: "grid size-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary" }, /* @__PURE__ */ createElement(Mic, { className: "size-4" })), /* @__PURE__ */ createElement("div", { className: "min-w-0 space-y-1" }, /* @__PURE__ */ createElement("h2", { id: "local-dictation-consent-title", className: "text-[13px] font-semibold leading-snug" }, t("dictation.model.consentTitle")), view.phase === "consent" ? /* @__PURE__ */ createElement("p", { className: "text-[12px] leading-snug text-muted-foreground" }, target ? t("dictation.model.consentBodyModel", { model: target.label, size: modelSize(view) }) : t("dictation.model.consentBody", { size: modelSize(view) })) : null)),
    /* @__PURE__ */ createElement(ModelStatusLine, { view }),
    /* @__PURE__ */ createElement(ModelActions, { view, modelId: target?.id, onAccept: () => setAccepted(true), onCancelled: onClose, onClose })
  );
}

// src/engine.ts
import { getLocale as getLocale2, t as t2 } from "@timon/ui";
var LOCAL_ENGINE_ID = "local";
var ERROR_CODES = {
  "engine-unavailable": "unavailable",
  "model-missing": "needs-setup",
  "init-failed": "crashed",
  "engine-crashed": "crashed",
  "decode-failed": "decode-failed",
  busy: "busy"
};
var LocalStartError = class extends Error {
};
function createLocalDictationEngine(store, settings = voiceSettings) {
  function languageFor(fallback) {
    return effectiveLanguage(settings().language, fallback, store.models());
  }
  function needsSetup() {
    return { code: "needs-setup", message: store.requestConsent() ? "" : "Download the speech model first." };
  }
  function readyFor(lang) {
    const listing = store.models();
    if (!listing || store.hasReadyModel() === null) return store.hasReadyModel();
    return activeModel(lang, settings(), listing) !== null;
  }
  async function knownReady(lang) {
    const ready = readyFor(lang());
    if (ready !== null) return ready;
    await store.refresh();
    return readyFor(lang());
  }
  return {
    id: LOCAL_ENGINE_ID,
    get label() {
      return t2("dictation.localEngine.label");
    },
    get settingsPageTitle() {
      return t2("dictation.catalog.title");
    },
    /** The desktop picks the model that fits the language, and detects it when none fits. */
    get languages() {
      const codes = new Set((store.models() ?? []).flatMap((entry) => entry.languages.codes));
      return { codes: [...codes].sort(), mode: "auto" };
    },
    interim: "live",
    async availability() {
      const state = store.snapshot() ?? await store.refresh();
      if (!state) throw new Error("The desktop did not answer.");
      if (state.engine !== "available") return { state: "unavailable", reason: state.engine };
      return readyFor(languageFor(getLocale2())) ? { state: "ready" } : { state: "needs-setup" };
    },
    async start({ language, signal, onEvent }) {
      const failure = (error) => {
        onEvent({ type: "error", code: error.code, message: error.message, fatal: true });
        onEvent({ type: "stopped" });
        return new LocalStartError(error.message || error.code);
      };
      if (await knownReady(() => languageFor(language)) === false) throw failure(needsSetup());
      const lang = languageFor(language);
      const { interim } = settings();
      const listing = store.models();
      const chosen = listing ? chosenModel(lang, settings(), listing) : void 0;
      let sessionId = null;
      let ended = false;
      let stopRequested = false;
      let failed = false;
      const pending = [];
      const forward = (event) => {
        if (ended || event.sessionId !== sessionId) return;
        const out = [];
        switch (event.type) {
          case "partial":
          case "final":
            out.push({ type: event.type, text: event.text });
            break;
          case "error": {
            const fatal = event.code !== "decode-failed";
            if (fatal) failed = true;
            out.push({ type: "error", code: ERROR_CODES[event.code], message: event.message, fatal });
            break;
          }
          case "stopped":
            if (!stopRequested && !failed) out.push({ type: "error", code: "busy", message: "", fatal: true });
            out.push({ type: "stopped" });
            ended = true;
            release();
            break;
        }
        for (const item of out) onEvent(item);
      };
      const unsubscribe = store.onSession((event) => {
        if (sessionId === null) pending.push(event);
        else forward(event);
      });
      const started = await store.bridge.startDictation({
        language: lang,
        // Unset, the desktop picks the model that fits; a model it cannot use falls back the same way.
        ...chosen ? { modelId: chosen.id } : {},
        ...interim !== "auto" ? { interim } : {}
      }).catch(() => ({ ok: false, code: "init-failed", message: "" }));
      if (!started.ok) {
        unsubscribe();
        throw failure(started.code === "model-missing" ? needsSetup() : { code: ERROR_CODES[started.code], message: started.message });
      }
      const id = started.sessionId;
      if (started.session) store.noteStarted(started.session);
      if (signal.aborted) {
        unsubscribe();
        void store.bridge.cancelDictation(id).catch(() => {
        });
        throw new LocalStartError("aborted");
      }
      const cancel = () => {
        if (ended) return;
        stopRequested = true;
        ended = true;
        release();
        void store.bridge.cancelDictation(id).catch(() => {
        });
      };
      const release = () => {
        unsubscribe();
        signal.removeEventListener("abort", cancel);
      };
      sessionId = id;
      for (const event of pending.splice(0)) forward(event);
      if (!ended) signal.addEventListener("abort", cancel, { once: true });
      return {
        feed(pcm) {
          if (!ended && !stopRequested) store.bridge.feed(id, pcm);
        },
        async stop() {
          if (ended) return;
          stopRequested = true;
          await store.bridge.stopDictation(id).catch(() => {
          });
        },
        cancel
      };
    }
  };
}

// src/client.tsx
var PLUGIN = "local-dictation";
var CONSENT_TOAST_ID = "local-dictation-consent";
var LazyLocalDictationSettings = lazy(() => import("/api/ui/plugin-bundles/local-dictation/client-local-dictation-settings-4A4MECJZ.js").then((m) => ({ default: m.LocalDictationSettings })));
function LocalDictationSettings() {
  return /* @__PURE__ */ createElement2(Suspense, { fallback: null }, /* @__PURE__ */ createElement2(LazyLocalDictationSettings, null));
}
function apply(ctx) {
  const store = localEngine();
  if (!store) return;
  ctx.effect(() => installPackageStyles(PLUGIN, styles_default));
  const close = () => {
    toast.dismiss(CONSENT_TOAST_ID);
  };
  const Consent = scopedToPackage(PLUGIN, LocalModelConsentCard);
  ctx.effect(() => store.presentConsentWith(() => {
    toast.custom(() => /* @__PURE__ */ createElement2(Consent, { onClose: close }), {
      id: CONSENT_TOAST_ID,
      duration: Number.POSITIVE_INFINITY,
      unstyled: true
    });
  }));
  ctx.effect(() => close);
  ctx.slots.register(
    { slot: "dictation.engine", key: LOCAL_ENGINE_ID, dictation: createLocalDictationEngine(store) },
    scopedToPackage(PLUGIN, LocalDictationSettings)
  );
}
export {
  apply
};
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
