/**
 * Local dictation of the desktop app (TODO #443), an occupant of the
 * dictation contract like any engine (TODO #484 §3.5): it registers the
 * desktop's sherpa engine in `dictation.engine`, holding `dictation:engine`
 * like a third-party one, and the product reaches it only through that
 * registration. Its code imports nothing of the app but the contract's
 * types and `@timon/ui` (`imports.test.ts`): the desktop bridge is the one
 * thing it has that a third party has not.
 *
 * The component registered with the engine is the speech model's pane:
 * Settings › Interface › Voice dictation paints it under the engine's card
 * (TODO #492). A start without a model is answered with the consent card.
 * The card goes through the product's single toaster rather than the
 * `overlay` slot: the composer's microphone works regardless of which chrome
 * a plugin renders. The toast steps aside when Settings opens, where the model
 * page has its own controls for the same transfer. Nothing is registered
 * outside the desktop app — a browser has no model to manage. The settings
 * dialog itself hides from a viewer without `/settings`.
 */
import { createElement, lazy, Suspense, type ReactElement } from 'react';
import { installPackageStyles, scopedToPackage, toast, type ClientContext } from '@timon/system';
import css from 'timon:styles';
import { LocalModelConsentCard } from './consent-card';
import { createLocalDictationEngine, LOCAL_ENGINE_ID } from './engine';
import { localEngine } from './local-engine';

const PLUGIN = 'local-dictation';
const CONSENT_TOAST_ID = 'local-dictation-consent';

// The model pane (catalog, import, per-language choice) is painted only in
// Settings: fetched there, not with the root layout (docs/BUNDLE-SIZE.md).
// `React.lazy`, not `next/dynamic`: this occupant imports what a third party
// could (`imports.test.ts`).
const LazyLocalDictationSettings = lazy(() => import('./local-dictation-settings')
  .then((m) => ({ default: m.LocalDictationSettings })));

function LocalDictationSettings(): ReactElement {
  return <Suspense fallback={null}><LazyLocalDictationSettings /></Suspense>;
}

export function apply(ctx: ClientContext): void {
  const store = localEngine();
  // Nothing to manage outside the desktop app: no bridge, no engine, no pane.
  if (!store) return;
  ctx.effect(() => installPackageStyles(PLUGIN, css));
  const close = (): void => { toast.dismiss(CONSENT_TOAST_ID); };
  const Consent = scopedToPackage(PLUGIN, LocalModelConsentCard);
  ctx.effect(() => store.presentConsentWith(() => {
    toast.custom(() => <Consent onClose={close} />, {
      id: CONSENT_TOAST_ID,
      duration: Number.POSITIVE_INFINITY,
      unstyled: true,
    });
  }));
  // `effect` runs what it is given and keeps what that returns: the card closes when the package leaves, not now.
  ctx.effect(() => close);
  ctx.slots.register(
    { slot: 'dictation.engine', key: LOCAL_ENGINE_ID, dictation: createLocalDictationEngine(store) },
    scopedToPackage(PLUGIN, LocalDictationSettings),
  );
}
