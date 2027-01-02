'use client';

import { createElement, Fragment, useState, type ReactElement } from 'react';

import { SettingsSection, useInlineConfirm } from '@timon/system';
import { getLocale, KitButton, KitSettingsRow, t } from '@timon/ui';
import type { EngineAvailability, ModelListing, PackErrorCode } from './desktop-speech';
import { localEngine } from './local-engine';
import { confirmsDownload, formatBytes, languageName, modelStateView } from './model-view';
import { ModelActions, ModelStatusLine } from './model-controls';
import { ModelImport } from './model-import';

/**
 * The catalog of the Speech models page: one row per model — what it weighs, what it
 * needs, what it speaks, whose it is, where it stands — with Download,
 * Cancel and Delete. Grouped like the mock-up (vault note §4): installed,
 * available, brought by plugins, imported by the user. A plugin's model the
 * desktop does not have yet is offered with Add, which opens the desktop's
 * own box (TODO #584).
 */

/** Past this many, the languages are counted rather than named. */
const NAMED_LANGUAGES = 4;

function languagesText(entry: ModelListing, locale: string): string {
  const codes = entry.languages.codes.filter((code) => code !== 'und');
  if (codes.length === 0) return t('dictation.catalog.detects');
  if (codes.length > NAMED_LANGUAGES) return t('dictation.catalog.languageCount', { count: codes.length });
  return codes.map((code) => languageName(code, locale)).join(', ');
}

/** One line of facts: tier, size, memory (the peak when known: what the machine must have free), languages, licence. */
function facts(entry: ModelListing, locale: string): string {
  const parts = [formatBytes(entry.sizeBytes, locale)];
  if (entry.tier) parts.unshift(t(`dictation.catalog.tiers.${entry.tier}`));
  if (entry.peakRamBytes) parts.push(t('dictation.catalog.peakMemory', { size: formatBytes(entry.peakRamBytes, locale) }));
  else if (entry.ramBytes) parts.push(t('dictation.catalog.memory', { size: formatBytes(entry.ramBytes, locale) }));
  parts.push(languagesText(entry, locale));
  if (entry.license) parts.push(entry.license.spdx);
  return parts.join(' · ');
}

/** What a row says of a model under its name: facts, what it dictates now, where it comes from, licence. */
function ModelDescription({ entry, usedFor }: { entry: ModelListing; usedFor: string[] }): ReactElement {
  const { license } = entry;
  return (
    <>
      <span className="block tabular-nums">{facts(entry, getLocale())}</span>
      {usedFor.length > 0 ? (
        <span className="block text-kit-foreground-2">{t('dictation.catalog.usedFor', { languages: usedFor.join(', ') })}</span>
      ) : null}
      {entry.languages.mode === 'required' ? <span className="block">{t('dictation.catalog.languageRequired')}</span> : null}
      {entry.interim === 'final-only' ? <span className="block">{t('dictation.catalog.finalOnly')}</span> : null}
      {entry.origin.kind === 'pack' ? (
        <span className="block">{t('dictation.catalog.fromPlugin', { plugin: entry.origin.pluginId })}</span>
      ) : null}
      {entry.origin.kind === 'local' ? <span className="block text-warning">{t('dictation.catalog.unverified')}</span> : null}
      {license ? (
        <span className="block">
          {license.url ? (
            <a href={license.url} target="_blank" rel="noreferrer noopener" className="underline-offset-2 hover:underline">{license.attribution}</a>
          ) : license.attribution}
        </span>
      ) : null}
    </>
  );
}

function ModelRow({ entry, engine, usedFor }: { entry: ModelListing; engine: EngineAvailability; usedFor: string[] }): ReactElement {
  const locale = getLocale();
  const store = localEngine();
  const { ask, question } = useInlineConfirm();
  const [deleting, setDeleting] = useState(false);
  // A click on Download here IS the consent: a partial download shows as paused.
  const view = modelStateView(engine, entry.state, true);
  const size = formatBytes(entry.sizeBytes, locale);
  const downloadLabel = t('dictation.catalog.download', { size });
  const memory = entry.peakRamBytes ?? entry.ramBytes;

  const remove = async () => {
    if (!store) return;
    const yes = await ask({
      title: t('dictation.catalog.deleteConfirm', { model: entry.label }), confirmLabel: t('dictation.catalog.delete'), destructive: true,
    });
    if (!yes) return;
    setDeleting(true);
    await store.remove(entry.id).finally(() => setDeleting(false));
  };
  const downloadLarge = async () => {
    const yes = await ask({
      title: memory
        ? t('dictation.catalog.confirmLarge', { model: entry.label, size, memory: formatBytes(memory, locale) })
        : t('dictation.catalog.confirmLargeSize', { model: entry.label, size }),
      confirmLabel: downloadLabel,
    });
    if (yes) void store?.download(entry.id);
  };

  const status = view.phase !== 'consent' && view.phase !== 'ready' ? <ModelStatusLine view={view} /> : null;
  const asked = question();
  return (
    // `segmented` for its layout: the button goes under the text on a phone.
    <KitSettingsRow variant="segmented" title={entry.label} description={<ModelDescription entry={entry} usedFor={usedFor} />}
      below={status || asked ? <div className="flex flex-col gap-2">{status ? <div className="px-2">{status}</div> : null}{asked}</div> : undefined}
      control={() => view.phase === 'ready' && store ? (
        <KitButton size="sm" loading={deleting} onClick={() => { void remove(); }}>{t('dictation.catalog.delete')}</KitButton>
      ) : view.phase === 'consent' && confirmsDownload(entry) ? (
        // A large model asks once more before its first byte; a resume or a retry does not.
        <KitButton size="sm" onClick={() => { void downloadLarge(); }}>{downloadLabel}</KitButton>
      ) : <ModelActions view={view} modelId={entry.id} downloadLabel={downloadLabel} />} />
  );
}

/** Codes whose sentence the pane says itself; `declined` is the user's own answer, said by nothing. */
const PACK_ERROR_KEYS: Partial<Record<PackErrorCode, string>> = {
  invalid: 'invalid', 'unknown-family': 'unknownFamily', exists: 'exists', busy: 'busy',
  'engine-unavailable': 'engineUnavailable', 'not-found': 'notFound', unavailable: 'unavailable',
};

/** A plugin's model the desktop does not have yet: Add opens the desktop's box, which reads the entry again. */
function PackOfferRow({ entry }: { entry: ModelListing }): ReactElement {
  const store = localEngine();
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<PackErrorCode | null>(null);
  const errorKey = error ? PACK_ERROR_KEYS[error] : undefined;
  const add = () => {
    if (!store || entry.origin.kind !== 'pack') return;
    setAdding(true);
    setError(null);
    void store.proposePack(entry.origin.pluginId, entry.id)
      .then((result) => { if (result && !result.ok) setError(result.code); else if (!result) setError('unavailable'); })
      .finally(() => setAdding(false));
  };
  return (
    <KitSettingsRow variant="segmented" title={entry.label} description={<ModelDescription entry={entry} usedFor={[]} />}
      error={errorKey ? t(`dictation.catalog.packErrors.${errorKey}`) : undefined}
      control={() => store && entry.origin.kind === 'pack' ? (
        <KitButton size="sm" loading={adding} onClick={add}>
          {t('dictation.catalog.addPack', { size: formatBytes(entry.sizeBytes, getLocale()) })}
        </KitButton>
      ) : <></>} />
  );
}

type Group = { key: 'installed' | 'available' | 'plugins' | 'local'; entries: ModelListing[]; offers: readonly ModelListing[] };

export function catalogGroups(models: readonly ModelListing[], offers: readonly ModelListing[] = []): Group[] {
  const groups: Group[] = [
    { key: 'installed', entries: models.filter((entry) => entry.origin.kind !== 'local' && entry.state.status === 'ready'), offers: [] },
    { key: 'available', entries: models.filter((entry) => entry.origin.kind === 'builtin' && entry.state.status !== 'ready'), offers: [] },
    { key: 'plugins', entries: models.filter((entry) => entry.origin.kind === 'pack' && entry.state.status !== 'ready'), offers },
    { key: 'local', entries: models.filter((entry) => entry.origin.kind === 'local'), offers: [] },
  ];
  return groups.filter((group) => group.entries.length > 0 || group.offers.length > 0);
}

export function ModelCatalog({
  models,
  offers = [],
  engine,
  usedFor,
}: {
  models: readonly ModelListing[];
  /** The plugins' entries not in the catalog yet. */
  offers?: readonly ModelListing[];
  engine: EngineAvailability;
  /** Model id → the languages it dictates now. */
  usedFor: ReadonlyMap<string, string[]>;
}): ReactElement {
  const groups = catalogGroups(models, offers);
  const local = groups.find(({ key }) => key === 'local')?.entries ?? [];
  const row = (entry: ModelListing) => <ModelRow key={entry.id} entry={entry} engine={engine} usedFor={usedFor.get(entry.id) ?? []} />;
  return (
    <>
      {groups.filter(({ key }) => key !== 'local').map((group) => (
        <SettingsSection key={group.key} title={t(`dictation.catalog.groups.${group.key}`)}>
          {group.entries.map(row)}
          {group.offers.map((entry) => <PackOfferRow key={entry.id} entry={entry} />)}
        </SettingsSection>
      ))}
      {/* Always there: this is where one is added. */}
      <SettingsSection title={t('dictation.catalog.groups.local')}>
        {local.map(row)}
        <ModelImport />
      </SettingsSection>
    </>
  );
}
