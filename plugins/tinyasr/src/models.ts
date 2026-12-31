/** What is downloaded, what is on its way, and how to add or remove a language. */
import { statSync } from 'node:fs';
import { mkdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { assetsOf, LANGUAGES, MODELS, SHARED, type Asset, type Language } from './assets.js';
import { download, DownloadError, type DownloadErrorCode } from './download.js';

export type ModelState = {
  language: Language;
  status: 'absent' | 'downloading' | 'ready' | 'error';
  receivedBytes: number;
  /** What this language needs: only what is still missing until it is downloaded. */
  totalBytes: number;
  error: DownloadErrorCode | null;
};

type Job = { controller: AbortController; received: number; total: number; running: Promise<void> | null };

const sum = (assets: readonly Asset[]): number => assets.reduce((total, asset) => total + asset.bytes, 0);

export function createModels(dir: string) {
  const jobs = new Map<Language, Job>();
  const errors = new Map<Language, DownloadErrorCode>();
  /** One download at a time: two languages share files, and the second finds them there. */
  let queue: Promise<void> = Promise.resolve();

  const pathOf = (asset: Asset): string => join(dir, asset.file);
  // A file gets its name once its hash was checked; the size catches one cut short since.
  const installed = (asset: Asset): boolean => statSync(pathOf(asset), { throwIfNoEntry: false })?.size === asset.bytes;
  const missing = (language: Language): Asset[] => assetsOf(language).filter((asset) => !installed(asset));

  async function run(language: Language, job: Job): Promise<void> {
    const { signal } = job.controller;
    try {
      const wanted = missing(language);
      job.total = sum(wanted);
      await mkdir(dir, { recursive: true });
      for (const asset of wanted) await download(asset, pathOf(asset), signal, (count) => { job.received += count; });
    } catch (error) {
      if (signal.aborted) return;
      const code = error instanceof DownloadError ? error.code : 'io';
      errors.set(language, code);
      console.warn(`[tinyasr] the ${language} model could not be downloaded: ${code}`);
    } finally {
      if (jobs.get(language) === job) jobs.delete(language);
    }
  }

  function state(language: Language): ModelState {
    const job = jobs.get(language);
    if (job) return { language, status: 'downloading', receivedBytes: job.received, totalBytes: job.total, error: null };
    const left = missing(language);
    if (left.length === 0) {
      const total = sum(assetsOf(language));
      return { language, status: 'ready', receivedBytes: total, totalBytes: total, error: null };
    }
    const error = errors.get(language) ?? null;
    return { language, status: error ? 'error' : 'absent', receivedBytes: 0, totalBytes: sum(left), error };
  }

  return {
    states: (): ModelState[] => LANGUAGES.map(state),

    /** The path of a served file, or null while it is not there. */
    fileOf: (asset: Asset): string | null => (installed(asset) ? pathOf(asset) : null),

    /** Starts the download of a language; nothing when it is there or on its way. */
    add(language: Language): void {
      if (jobs.has(language) || missing(language).length === 0) return;
      errors.delete(language);
      const job: Job = { controller: new AbortController(), received: 0, total: sum(missing(language)), running: null };
      jobs.set(language, job);
      queue = queue.then(() => {
        // Cancelled while it waited its turn.
        if (job.controller.signal.aborted) return;
        job.running = run(language, job);
        return job.running;
      });
    },

    /** Cancels a language's download or deletes its model, and what no other language uses. */
    async remove(language: Language): Promise<void> {
      const job = jobs.get(language);
      jobs.delete(language);
      errors.delete(language);
      job?.controller.abort();
      await job?.running;
      const gone: Asset[] = [MODELS[language]];
      const others = LANGUAGES.filter((other) => other !== language);
      if (!others.some((other) => jobs.has(other) || installed(MODELS[other]))) gone.push(...Object.values(SHARED));
      // Windows refuses to delete a file a page is still reading: tried again for a moment.
      for (const asset of gone) await rm(pathOf(asset), { force: true, maxRetries: 5, retryDelay: 200 });
    },

    dispose(): void {
      for (const job of jobs.values()) job.controller.abort();
      jobs.clear();
    },
  };
}

export type Models = ReturnType<typeof createModels>;
