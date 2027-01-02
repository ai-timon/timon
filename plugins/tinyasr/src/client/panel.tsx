/**
 * The engine's settings, painted by Settings › Voice › Dictation under the
 * engine's own row: the language to dictate in, then one row per model with its
 * size, where its download stands, and the one thing to do with it.
 */
import { createElement, useEffect, useReducer, useState, type ReactElement } from 'react';
import { SettingsSection, useInlineConfirm } from '@timon/system';
import { getLocale, KitButton, KitProgress, KitSelect, KitSettingsRow } from '@timon/ui';
import { languageName, megabytes } from './format.js';
import { effectiveLanguage, isLanguage, type ModelState, type Store } from './store.js';
import { t } from './strings.js';

const UPSTREAM = 'https://huggingface.co/TelegramMessenger/TinyASR';

const ERRORS: Record<NonNullable<ModelState['error']>, string> = {
  network: 'errors.network', http: 'errors.http', stalled: 'errors.stalled', integrity: 'errors.integrity', 'disk-full': 'errors.diskFull', io: 'errors.io',
};

export function panelOf(store: Store): () => ReactElement {
  return function TinyAsrSettings() {
    const [, repaint] = useReducer((n: number) => n + 1, 0);
    useEffect(() => store.subscribe(repaint), []);
    const known = store.snapshot();
    return (
      <div className="flex flex-col gap-2">
        {/* i18n-exempt: the engine's name, the same in every language */}
        <SettingsSection title="TinyASR">
          <KitSettingsRow variant="select" title={t('language')}
            control={(p) => (
              <KitSelect {...p} size="sm" value={effectiveLanguage(store, getLocale())}
                onValueChange={(next) => { if (isLanguage(next)) store.setLanguage(next); }}
                options={(['en', 'fr'] as const).map((code) => ({ value: code, label: languageName(code) }))} />
            )} />
          {store.failed() ? <p role="alert" className="px-4 py-3 text-kit-ui text-kit-destructive">{t('unreachable')}</p> : null}
          {known?.models.map((model) => <ModelRow key={model.language} model={model} editable={known.editable} store={store} />)}
        </SettingsSection>
        <p className="px-4 text-kit-small text-kit-muted-foreground">
          {/* i18n-exempt: the engine's name and its licence identifier, the same in every language */}
          <a href={UPSTREAM} target="_blank" rel="noreferrer noopener" className="underline-offset-2 hover:underline">TinyASR · Apache-2.0</a>
        </p>
      </div>
    );
  };
}

function ModelRow({ model, editable, store }: { model: ModelState; editable: boolean; store: Store }): ReactElement {
  const [removing, setRemoving] = useState(false);
  const { ask, question } = useInlineConfirm();
  const name = t('model', { language: languageName(model.language, true) });
  const total = megabytes(model.totalBytes);
  const remove = () => {
    setRemoving(true);
    void store.remove(model.language).finally(() => setRemoving(false));
  };
  const removeIfSure = async () => {
    if (await ask({ title: t('deleteConfirm', { language: languageName(model.language, true) }), confirmLabel: t('delete'), destructive: true })) remove();
  };
  const downloading = model.status === 'downloading';
  const label = downloading ? t('cancel') : model.status === 'ready' ? t('delete') : model.status === 'error' ? t('retry') : t('download');
  const asked = question();
  return (
    <KitSettingsRow variant="action" title={name}
      error={model.error ? t(ERRORS[model.error], { size: total }) : undefined}
      description={model.error || downloading ? undefined : (
        <span role="status" className="tabular-nums">{t(model.status === 'ready' ? 'downloaded' : 'notDownloaded', { size: total })}</span>
      )}
      below={asked ?? (downloading ? (
        <div className="px-2">
          <KitProgress className="text-kit-small tabular-nums" value={model.receivedBytes} max={model.totalBytes}
            label={t('downloading', { received: megabytes(model.receivedBytes), total })} />
        </div>
      ) : undefined)}
      control={() => (
        <KitButton size="sm" aria-label={`${label} (${name})`} loading={removing} disabled={!editable} title={editable ? undefined : t('notAllowed')}
          onClick={downloading ? remove : model.status === 'ready' ? () => { void removeIfSure(); } : () => { void store.add(model.language); }}>
          {label}
        </KitButton>
      )} />
  );
}
