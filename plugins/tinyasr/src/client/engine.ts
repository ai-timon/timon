/** TinyASR behind the public dictation contract (`DictationEngine`): the same calls and the same checks as any plugin's engine. */
import { toast } from '@timon/system';
import { getLocale } from '@timon/ui';
import type {
  DictationAvailability, DictationEngine, DictationErrorCode, DictationSession, DictationStartOptions,
} from '@/lib/dictation/contract';
import { languageName } from './format.js';
import { supported, type Recognizer, type Run } from './recognizer.js';
import { effectiveLanguage, type Store } from './store.js';
import { t } from './strings.js';

export const ENGINE_ID = 'tinyasr';

export function createEngine(store: Store, recognizer: Recognizer): DictationEngine {
  /** Ends the dictation in progress when another surface starts one: the latest wins, as with the desktop's engine. */
  let takeOver: (() => void) | null = null;

  return {
    id: ENGINE_ID,
    get label() { return t('engine'); },
    languages: { codes: ['en', 'fr'], mode: 'required' },
    interim: 'live',

    async availability(): Promise<DictationAvailability> {
      if (!supported()) return { state: 'unavailable', reason: t('unsupported') };
      const known = await store.refresh();
      if (!known) return { state: 'unavailable', reason: t('unreachable') };
      const language = effectiveLanguage(store, getLocale());
      return known.models.some((model) => model.language === language && model.status === 'ready') ? { state: 'ready' } : { state: 'needs-setup' };
    },

    async start({ language: surface, signal, onEvent }: DictationStartOptions): Promise<DictationSession> {
      let ended = false;
      const end = (): void => {
        if (ended) return;
        ended = true;
        signal.removeEventListener('abort', abort);
        if (takeOver === replaced) takeOver = null;
        recognizer.rest();
        onEvent({ type: 'stopped' });
      };
      const fail = (code: DictationErrorCode, message: string): void => {
        if (ended) return;
        onEvent({ type: 'error', code, message, fatal: true });
        end();
      };
      let run: Run | null = null;
      const abort = (): void => { run?.cancel(); end(); };
      const replaced = (): void => { run?.cancel(); fail('busy', ''); };

      const language = effectiveLanguage(store, surface);
      const model = (await store.refresh())?.models.find((one) => one.language === language);
      if (model?.status !== 'ready') {
        // An empty message: said here, with the language, which the product cannot name.
        toast.error(model?.status === 'downloading'
          ? t('stillDownloading', { language: languageName(language, true) })
          : t('missingModel', { language: languageName(language, true) }));
        fail('needs-setup', '');
        throw new Error('the model is not downloaded');
      }
      if (signal.aborted) { end(); throw new Error('aborted'); }

      takeOver?.();
      takeOver = replaced;
      signal.addEventListener('abort', abort, { once: true });
      try {
        run = await recognizer.start(language, {
          onTranscript({ finals, partial }) {
            if (ended) return;
            for (const text of finals) onEvent({ type: 'final', text });
            if (partial !== null) onEvent({ type: 'partial', text: partial });
          },
          onCrash: (message) => { if (run) fail('crashed', message); },
        });
      } catch (error) {
        fail('crashed', error instanceof Error ? error.message : '');
        throw error;
      }
      // Cancelled or replaced while the model loaded.
      if (ended) { run.cancel(); throw new Error('aborted'); }
      recognizer.hold();
      const started = run;
      return {
        feed(pcm) { if (!ended) started.feed(pcm); },
        async stop() {
          await started.stop();
          end();
        },
        cancel: abort,
      };
    },
  };
}
