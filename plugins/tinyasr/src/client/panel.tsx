/**
 * The engine's settings, painted by Settings › Interface › Voice under the
 * engine's menu: the language to dictate in, then one line per model with its
 * size, where its download stands, and the one thing to do with it.
 */
import { createElement, useEffect, useId, useReducer, useState, type ReactElement } from 'react';
import { Button, getLocale, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@timon/ui';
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
    const languageId = useId();
    useEffect(() => store.subscribe(repaint), []);
    const known = store.snapshot();
    const language = effectiveLanguage(store, getLocale());
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <label htmlFor={languageId} className="text-[13px] font-medium">{t('language')}</label>
          <Select value={language} onValueChange={(next) => { if (isLanguage(next)) store.setLanguage(next); }}>
            <SelectTrigger id={languageId} className="h-7 w-40 max-w-[60%] shrink-0 text-[12px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              {(['en', 'fr'] as const).map((code) => <SelectItem key={code} value={code}>{languageName(code)}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        {store.failed() ? <p role="alert" className="text-xs text-destructive">{t('unreachable')}</p> : null}
        {known?.models.map((model) => <ModelRow key={model.language} model={model} editable={known.editable} store={store} />)}
        <p className="text-xs text-muted-foreground">
          {/* i18n-exempt: the engine's name and its licence identifier, the same in every language */}
          <a href={UPSTREAM} target="_blank" rel="noreferrer noopener" className="underline-offset-2 hover:underline">TinyASR · Apache-2.0</a>
        </p>
      </div>
    );
  };
}

function ModelRow({ model, editable, store }: { model: ModelState; editable: boolean; store: Store }): ReactElement {
  const [removing, setRemoving] = useState(false);
  const name = t('model', { language: languageName(model.language, true) });
  const total = megabytes(model.totalBytes);
  const remove = () => {
    setRemoving(true);
    void store.remove(model.language).finally(() => setRemoving(false));
  };
  const downloading = model.status === 'downloading';
  const label = downloading ? t('cancel') : model.status === 'ready' ? t('delete') : model.status === 'error' ? t('retry') : t('download');
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[13px] font-medium leading-snug">{name}</p>
          <p role={model.error ? 'alert' : 'status'} className={`mt-0.5 break-words text-xs tabular-nums ${model.error ? 'text-destructive' : 'text-muted-foreground'}`}>
            {downloading ? t('downloading', { received: megabytes(model.receivedBytes), total })
              : model.status === 'ready' ? t('downloaded', { size: total })
                : model.error ? t(ERRORS[model.error], { size: total })
                  : t('notDownloaded', { size: total })}
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-7 shrink-0 text-xs"
          aria-label={`${label} (${name})`}
          disabled={!editable || removing}
          title={editable ? undefined : t('notAllowed')}
          onClick={downloading || model.status === 'ready' ? remove : () => { void store.add(model.language); }}
        >
          {label}
        </Button>
      </div>
      {downloading ? (
        <div
          role="progressbar"
          aria-label={name}
          aria-valuemin={0}
          aria-valuemax={model.totalBytes}
          aria-valuenow={model.receivedBytes}
          className="h-1.5 overflow-hidden rounded-full bg-muted"
        >
          <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${model.totalBytes ? (model.receivedBytes / model.totalBytes) * 100 : 0}%` }} />
        </div>
      ) : null}
    </div>
  );
}
