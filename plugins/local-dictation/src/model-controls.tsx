'use client';

import { createElement, useEffect, useSyncExternalStore, type ReactElement } from 'react';
import { Loader2 } from 'lucide-react';

import { getLocale, KitButton, KitProgress, t } from '@timon/ui';
import type { ModelListing, SpeechState, StartedSession } from './desktop-speech';
import { localEngine } from './local-engine';
import { formatBytes, modelErrorKey, type ModelView } from './model-view';
import { subscribeVoiceSettings, voiceSettings, type VoiceSettings } from './voice-settings';

/**
 * The pieces the consent card and the settings pane share: the desktop's
 * state as React reads it, the progress line, and the buttons of a download
 * in flight. One place, so pausing from the card and resuming from the
 * settings are the same gesture.
 */

const noSubscription = () => () => {};
const noState = (): SpeechState | null => null;
const noModels = (): readonly ModelListing[] | null => null;
const noSession = (): StartedSession | null => null;
const NO_OFFERS: readonly ModelListing[] = [];
const noOffers = (): readonly ModelListing[] => NO_OFFERS;

export function useLocalEngineState(): SpeechState | null {
  const engine = localEngine();
  return useSyncExternalStore(
    engine ? (listener) => engine.subscribe(listener) : noSubscription,
    engine ? () => engine.snapshot() : noState,
    noState,
  );
}

/** The desktop's catalog; null before its answer, or from a desktop that cannot list it. */
export function useLocalModels(): readonly ModelListing[] | null {
  const engine = localEngine();
  return useSyncExternalStore(
    engine ? (listener) => engine.subscribe(listener) : noSubscription,
    engine ? () => engine.models() : noModels,
    noModels,
  );
}

/** The models the installed plugins offer, read again each time the pane opens. */
export function useLocalPackOffers(): readonly ModelListing[] {
  const engine = localEngine();
  useEffect(() => { void engine?.loadOffers(); }, [engine]);
  return useSyncExternalStore(
    engine ? (listener) => engine.subscribe(listener) : noSubscription,
    engine ? () => engine.offers() : noOffers,
    noOffers,
  );
}

export function useLastSession(): StartedSession | null {
  const engine = localEngine();
  return useSyncExternalStore(
    engine ? (listener) => engine.subscribe(listener) : noSubscription,
    engine ? () => engine.lastSession() : noSession,
    noSession,
  );
}

export function useVoiceSettings(): VoiceSettings {
  return useSyncExternalStore(subscribeVoiceSettings, voiceSettings, voiceSettings);
}

export function modelSize(view: ModelView): string {
  return formatBytes(view.totalBytes, getLocale());
}

/** One line: where the download is, or why it stopped. */
export function ModelStatusLine({ view }: { view: ModelView }): ReactElement | null {
  const locale = getLocale();
  const progress = { received: formatBytes(view.receivedBytes, locale), total: formatBytes(view.totalBytes, locale) };
  switch (view.phase) {
    case 'loading':
      return <p className="text-kit-small text-kit-muted-foreground">{t('dictation.model.loading')}</p>;
    case 'unavailable':
      return <p className="text-kit-small text-kit-muted-foreground">{t('dictation.model.unavailable')}</p>;
    case 'consent':
      return null;
    case 'downloading':
    case 'paused':
      return (
        <KitProgress className="text-kit-small tabular-nums" value={view.percent}
          label={t(view.phase === 'paused' ? 'dictation.model.paused' : 'dictation.model.downloading', progress)} />
      );
    case 'verifying':
      return (
        <p className="inline-flex items-center gap-1.5 text-kit-small text-kit-muted-foreground">
          <Loader2 className="size-3.5 animate-spin" aria-hidden /> {t('dictation.model.verifying')}
        </p>
      );
    case 'ready':
      return <p className="text-kit-small text-kit-muted-foreground">{t('dictation.model.ready', { size: modelSize(view) })}</p>;
    case 'error':
      return (
        <p role="alert" className="text-kit-small font-medium text-kit-destructive">
          {t(modelErrorKey(view.error ?? 'io'), { size: modelSize(view) })}
        </p>
      );
  }
}

/**
 * The buttons of the current phase. `onCancelled` runs after a cancel has
 * deleted what was downloaded (the card closes itself there). `modelId`:
 * the model of the catalog they act on; none, the desktop's default one.
 */
export function ModelActions({
  view,
  modelId,
  downloadLabel,
  onAccept,
  onCancelled,
  onClose,
}: {
  view: ModelView;
  modelId?: string;
  /** The Download button's text; the plain verb by default. */
  downloadLabel?: string;
  onAccept?: () => void;
  onCancelled?: () => void;
  onClose?: () => void;
}): ReactElement | null {
  const engine = localEngine();
  if (!engine) return null;
  const download = () => {
    onAccept?.();
    void engine.download(modelId);
  };
  const cancel = () => {
    void engine.remove(modelId).then(() => onCancelled?.());
  };
  switch (view.phase) {
    case 'consent':
      return (
        <div className="flex flex-wrap gap-2">
          <KitButton size="sm" variant={onClose ? 'primary' : 'secondary'} onClick={download}>{downloadLabel ?? t('dictation.model.download')}</KitButton>
          {onClose ? <KitButton size="sm" variant="ghost" onClick={onClose}>{t('dictation.model.cancel')}</KitButton> : null}
        </div>
      );
    case 'downloading':
      return (
        <div className="flex flex-wrap gap-2">
          <KitButton size="sm" variant="secondary" onClick={() => { void engine.pause(modelId); }}>{t('dictation.model.pause')}</KitButton>
          <KitButton size="sm" variant="ghost" onClick={cancel}>{t('dictation.model.cancel')}</KitButton>
        </div>
      );
    case 'paused':
      return (
        <div className="flex flex-wrap gap-2">
          <KitButton size="sm" variant={onClose ? 'primary' : 'secondary'} onClick={download}>{t('dictation.model.resume')}</KitButton>
          <KitButton size="sm" variant="ghost" onClick={cancel}>{t('dictation.model.cancel')}</KitButton>
        </div>
      );
    case 'error':
      return (
        <div className="flex flex-wrap gap-2">
          <KitButton size="sm" variant={onClose ? 'primary' : 'secondary'} onClick={download}>{t('dictation.model.retry')}</KitButton>
          <KitButton size="sm" variant="ghost" onClick={cancel}>{t('dictation.model.cancel')}</KitButton>
        </div>
      );
    case 'ready':
      return onClose ? <KitButton size="sm" variant="secondary" onClick={onClose}>{t('dictation.model.close')}</KitButton> : null;
    case 'loading':
    case 'verifying':
    case 'unavailable':
      return onClose ? <KitButton size="sm" variant="ghost" onClick={onClose}>{t('dictation.model.close')}</KitButton> : null;
  }
}
