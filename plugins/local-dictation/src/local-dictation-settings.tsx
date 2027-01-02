'use client';

import { createElement, Fragment, useState, type ReactElement } from 'react';

import { Disclosure, SettingsSection, useInlineConfirm } from '@timon/system';
import { getLocale, KitButton, KitSelect, KitSettingsRow, t, useDictationSettingsPage } from '@timon/ui';
import type { InterimChoice, ModelListing, SpeechState } from './desktop-speech';
import { localEngine } from './local-engine';
import { ModelCatalog } from './model-catalog';
import {
  ModelActions, ModelStatusLine, modelSize, useLastSession, useLocalEngineState, useLocalModels, useLocalPackOffers, useVoiceSettings,
} from './model-controls';
import {
  activeModel, automaticModel, catalogLanguages, chosenModel, effectiveLanguage, formatBytes, languageName, modelChoices,
  modelStateView, modelView, preciseSuggestion,
} from './model-view';
import { updateVoiceSettings, type VoiceSettings } from './voice-settings';

export function LocalDictationSettings(): ReactElement {
  const state = useLocalEngineState();
  const models = useLocalModels();
  const page = useDictationSettingsPage();
  if (models) return <VoicePane state={state} models={models} />;
  if (page?.isOpen) return <SingleModelPane state={state} />;
  const view = modelView(state, true);
  return (
    <SettingsSection title={t('dictation.settings.models')}>
      <ModelsRow description={view.phase === 'consent' ? t('dictation.settings.notDownloaded') : undefined}
        status={view.phase === 'consent' ? undefined : <ModelStatusLine view={view} />} />
    </SettingsSection>
  );
}

/** The way to the Speech models page; what is being downloaded there shows here too. */
function ModelsRow({ description, status }: { description?: string; status?: ReactElement }): ReactElement {
  const page = useDictationSettingsPage();
  return (
    <KitSettingsRow variant="link" title={t('dictation.catalog.title')} description={description} disabled={!page} onOpen={page?.open}
      below={status ? <div className="flex flex-col gap-2 px-2">{status}</div> : undefined} />
  );
}

/** A desktop older than the catalog: one model, its state, download, delete. */
function SingleModelPane({ state }: { state: SpeechState | null }): ReactElement {
  // A click on Download here IS the consent: a partial download shows as paused.
  const view = modelView(state, true);
  const [deleting, setDeleting] = useState(false);
  const { ask, question } = useInlineConfirm();
  const engine = localEngine();
  const remove = async () => {
    if (!engine) return;
    if (!await ask({ title: t('dictation.settings.deleteConfirm'), confirmLabel: t('dictation.catalog.delete'), destructive: true })) return;
    setDeleting(true);
    await engine.remove().finally(() => setDeleting(false));
  };
  const asked = question();
  return (
    <SettingsSection>
      <KitSettingsRow variant="segmented" title={t('dictation.settings.model')}
        description={(
          <>
            {view.totalBytes > 0 ? t('dictation.settings.description', { size: modelSize(view) }) : t('dictation.settings.descriptionNoSize')}
            {view.phase === 'consent' ? <span className="block">{t('dictation.settings.notDownloaded')}</span> : null}
          </>
        )}
        below={view.phase !== 'consent' || asked ? (
          <div className="flex flex-col gap-2"><div className="px-2"><ModelStatusLine view={view} /></div>{asked}</div>
        ) : undefined}
        control={() => view.phase === 'ready' && engine
          ? <KitButton size="sm" loading={deleting} onClick={() => { void remove(); }}>{t('dictation.catalog.delete')}</KitButton>
          : <ModelActions view={view} />} />
    </SettingsSection>
  );
}

const INTERIM_CHOICES: ReadonlyArray<{ value: InterimChoice; key: string }> = [
  { value: 'auto', key: 'auto' },
  { value: 'live', key: 'live' },
  { value: 'delayed', key: 'delayed' },
  { value: 'final-only', key: 'finalOnly' },
];

/** `__` cannot start a model id: the value of "automatic" in the per-language lists. */
const AUTOMATIC = '__automatic';

function languageLabel(code: string, locale: string, inSentence = false): string {
  return code === 'auto' ? t('dictation.voice.auto') : languageName(code, locale, inSentence);
}

/** The languages of the per-language list: Auto, the dictation language, and those with a real choice. */
export function perLanguageRows(lang: string, settings: VoiceSettings, models: readonly ModelListing[]): string[] {
  const rows = new Set(['auto']);
  if (lang !== 'auto') rows.add(lang);
  for (const code of catalogLanguages(models)) {
    if (modelChoices(code, models).length > 1 || chosenModel(code, settings, models)) rows.add(code);
  }
  return [...rows];
}

function VoicePane({ state, models }: { state: SpeechState | null; models: readonly ModelListing[] }): ReactElement {
  const settings = useVoiceSettings();
  const locale = getLocale();
  const lang = effectiveLanguage(settings.language, locale, models);
  const engine = state?.engine ?? 'available';
  const active = activeModel(lang, settings, models);
  const page = useDictationSettingsPage();
  if (page?.isOpen) return <ModelManager lang={lang} settings={settings} models={models} engine={engine} active={active} />;
  const downloads = models.filter(({ state }) => state.status !== 'absent' && state.status !== 'ready');
  const installed = models.filter(({ state }) => state.status === 'ready');
  const size = formatBytes(installed.reduce((sum, { sizeBytes }) => sum + sizeBytes, 0), locale);

  return (
    <>
      <SettingsSection title={t('dictation.voice.section')}>
        <KitSettingsRow variant="select" title={t('dictation.voice.language')}
          hint={t(lang === 'auto' ? 'dictation.voice.languageAutoHint' : 'dictation.voice.languageHint', { language: languageLabel(lang, locale, true) })}
          control={(p) => (
            <KitSelect {...p} id="dictation-language" size="sm" value={lang}
              onValueChange={(language) => updateVoiceSettings((current) => ({ ...current, language }))}
              options={[
                { value: 'auto', label: t('dictation.voice.auto') },
                ...catalogLanguages(models).map((code) => ({ value: code, label: languageName(code, locale) })),
              ]} />
          )} />
        <KitSettingsRow variant="select" title={t('dictation.voice.interim')} description={t('dictation.voice.interimHint')}
          control={(p) => (
            <KitSelect {...p} id="dictation-interim" size="sm" value={settings.interim}
              onValueChange={(next) => {
                const choice = INTERIM_CHOICES.find(({ value }) => value === next);
                if (choice) updateVoiceSettings((current) => ({ ...current, interim: choice.value }));
              }}
              options={INTERIM_CHOICES.map(({ value, key }) => ({ value, label: t(`dictation.voice.interimChoices.${key}`) }))} />
          )} />
      </SettingsSection>
      <SettingsSection title={t('dictation.settings.models')}>
        {engine === 'available' && modelChoices(lang, models).length > 0 ? (
          <ModelChoiceRow title={t('dictation.voice.model')} lang={lang} settings={settings} models={models} />
        ) : null}
        <ModelsRow
          description={engine !== 'available' ? t('dictation.model.unavailable')
            : installed.length > 0 ? t('dictation.settings.installed', { count: installed.length, size })
              : downloads.length === 0 ? t('dictation.settings.notDownloaded') : undefined}
          status={engine === 'available' && downloads.length > 0 ? (
            <>
              {downloads.map((entry) => (
                <div key={entry.id} className="flex flex-col gap-1">
                  <p className="text-kit-small text-kit-foreground-2">{entry.label}</p>
                  <ModelStatusLine view={modelStateView(engine, entry.state, true)} />
                </div>
              ))}
            </>
          ) : undefined} />
      </SettingsSection>
    </>
  );
}

/** Which installed model dictates a language: the best one, or the one picked here. */
function ModelChoiceRow({ title, lang, settings, models }: {
  title: string;
  lang: string;
  settings: VoiceSettings;
  models: readonly ModelListing[];
}): ReactElement {
  const choices = modelChoices(lang, models);
  const automatic = automaticModel(lang, models);
  return (
    <KitSettingsRow variant="select" title={title} hint={t('dictation.voice.perLanguageHint')} disabled={choices.length === 0}
      control={(p) => (
        <KitSelect {...p} size="sm" className="max-w-64" value={chosenModel(lang, settings, models)?.id ?? AUTOMATIC}
          onValueChange={(value) => {
            updateVoiceSettings((current) => {
              const next = { ...current.models };
              if (value === AUTOMATIC) delete next[lang];
              else next[lang] = value;
              return { ...current, models: next };
            });
          }}
          options={[
            { value: AUTOMATIC, label: automatic ? t('dictation.voice.automaticModel', { model: automatic.label }) : t('dictation.voice.automatic') },
            ...choices.map((entry) => ({ value: entry.id, label: entry.label })),
          ]} />
      )} />
  );
}

function ModelManager({ lang, settings, models, engine, active }: {
  lang: string;
  settings: VoiceSettings;
  models: readonly ModelListing[];
  engine: SpeechState['engine'];
  active: ModelListing | null;
}): ReactElement {
  const last = useLastSession();
  const offers = useLocalPackOffers();
  const usedFor = new Map<string, string[]>(active ? [[active.id, [languageLabel(lang, getLocale())]]] : []);
  const precise = engine === 'available' ? preciseSuggestion(lang, models) : null;
  const lastModel = last ? models.find((entry) => entry.id === last.modelId)?.label ?? last.modelId : null;

  return (
    <>
      {last && lastModel ? (
        <p className="break-words text-kit-ui text-kit-muted-foreground">
          {t('dictation.voice.lastSession', {
            model: lastModel,
            language: languageLabel(last.language ?? 'auto', getLocale(), true),
            interim: t(`dictation.voice.interimChoices.${last.interim === 'final-only' ? 'finalOnly' : last.interim}`),
          })}
        </p>
      ) : null}
      {precise ? <PreciseModel entry={precise} lang={lang} engine={engine} /> : null}
      {engine === 'available' ? (
        <>
          <ModelCatalog models={models} offers={offers} engine={engine} usedFor={usedFor} />
          <PerLanguageModels lang={lang} settings={settings} models={models} />
        </>
      ) : (
        <p className="text-kit-ui text-kit-muted-foreground">{t('dictation.model.unavailable')}</p>
      )}
    </>
  );
}

/** "A precise model for French": Parakeet alone dictates it, Canary would impose it. */
function PreciseModel({ entry, lang, engine }: { entry: ModelListing; lang: string; engine: SpeechState['engine'] }): ReactElement {
  const locale = getLocale();
  // The click on Download is the consent, as in the card of the first dictation.
  const view = modelStateView(engine, entry.state, true);
  const language = languageName(lang, locale, true);
  const size = formatBytes(entry.sizeBytes, locale);
  return (
    <SettingsSection>
      <KitSettingsRow variant="segmented" title={t('dictation.voice.preciseTitle', { language, size })}
        description={t('dictation.voice.preciseBody', { model: entry.label, language })}
        below={view.phase !== 'consent' ? <div className="px-2"><ModelStatusLine view={view} /></div> : undefined}
        control={() => <ModelActions view={view} modelId={entry.id} downloadLabel={t('dictation.catalog.download', { size })} />} />
    </SettingsSection>
  );
}

function PerLanguageModels({ lang, settings, models }: { lang: string; settings: VoiceSettings; models: readonly ModelListing[] }): ReactElement {
  const locale = getLocale();
  return (
    <Disclosure title={t('dictation.voice.perLanguage')}>
      <p className="mb-2 text-kit-ui text-kit-muted-foreground">{t('dictation.voice.perLanguageHint')}</p>
      <SettingsSection>
        {perLanguageRows(lang, settings, models).map((code) => (
          <ModelChoiceRow key={code} title={languageLabel(code, locale)} lang={code} settings={settings} models={models} />
        ))}
      </SettingsSection>
    </Disclosure>
  );
}
