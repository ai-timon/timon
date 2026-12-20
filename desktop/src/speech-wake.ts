import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { modelPathProblem } from './speech-catalog/schema.js';

/**
 * The wake-word detector of a Live call (Timon Live): a small keyword
 * spotter that listens for "Timon" while the call is on standby, so the
 * name is heard even when the dictation writes it wrong ("Simon", "Dimon").
 *
 * Kept apart from the dictation models on purpose: its own folder, its own
 * download and its own process (`speech-wake-worker.mts`). Nothing here
 * changes what the dictation downloads, lists or loads.
 *
 * The files are pinned like a dictation model's (revision, size, sha256).
 * The repository is a copy of the official sherpa-onnx release
 * (`kws-models/sherpa-onnx-kws-zipformer-gigaspeech-3.3M-2024-01-01.tar.bz2`
 * on GitHub): the four files below were checked byte for byte against that
 * archive on 20/12/2026, so the hashes are the release's. The archive itself
 * cannot be read without a bzip2 decoder, which the desktop does not ship.
 */

export type WakeFile = { role: 'encoder' | 'decoder' | 'joiner' | 'tokens'; path: string; sizeBytes: number; sha256: string };

export type WakeModel = {
  id: string;
  label: string;
  repository: string;
  revision: string;
  files: readonly WakeFile[];
  /**
   * "Timon" in the model's own units, one spelling per line, with the tag the
   * worker reports. Written by this code into the model folder: no keyword
   * ever comes from the renderer.
   */
  keywords: readonly string[];
  /** Below this score a candidate is not reported; 0.1 and 0.2 heard the same calls in the measures. */
  threshold: number;
  license: { spdx: string; attribution: string; url: string };
};

export const GIGASPEECH_KWS: WakeModel = Object.freeze({
  id: 'kws-zipformer-gigaspeech-3.3m',
  label: 'Keyword spotter (zipformer, GigaSpeech, 3.3M)',
  repository: 'mobilebytesensei/sherpa-onnx-kws-zipformer-gigaspeech-3.3M',
  revision: 'e8ca74a794ce66e38a100e7c60c0214189ff4100',
  files: Object.freeze([
    { role: 'encoder', path: 'encoder-epoch-12-avg-2-chunk-16-left-64.int8.onnx', sizeBytes: 4_807_159, sha256: '1e721676515bcd42a186979733981213c66c80db680e1cc582dfedf3be76e678' },
    { role: 'decoder', path: 'decoder-epoch-12-avg-2-chunk-16-left-64.onnx', sizeBytes: 1_063_189, sha256: 'f61ebd3eed3773a44d088d53dfae92dbb6aec4839f4dcaee2d402414741663a3' },
    { role: 'joiner', path: 'joiner-epoch-12-avg-2-chunk-16-left-64.int8.onnx', sizeBytes: 163_380, sha256: 'eae9da0c7e1e6c6a3f4cc42d167899c388f6c6701b94cb96320e4f55df79624c' },
    { role: 'tokens', path: 'tokens.txt', sizeBytes: 5_006, sha256: 'fd2ded4050a55d2b1578870ba8697d02371980217806b7558bd0a5cc60f3ba53' },
  ] as const),
  // The English model hears the French "Timon" as one of these spellings.
  keywords: Object.freeze(['▁T IM ON @TIMON', '▁T E E MO N @TIMON', '▁TEA MO N @TIMON']),
  threshold: 0.2,
  license: {
    spdx: 'Apache-2.0',
    attribution: 'k2-fsa, sherpa-onnx keyword spotter (zipformer, GigaSpeech)',
    url: 'https://github.com/k2-fsa/sherpa-onnx',
  },
});

export const KEYWORDS_FILE = 'keywords.txt';
const MARKER = 'wake.json';
/** The folder of the wake models, inside the dictation models folder: no model id can start with "_". */
export const WAKE_FOLDER = '_wake';

export type WakeStatus = 'absent' | 'downloading' | 'ready' | 'error';
export type WakeErrorCode = 'network' | 'http' | 'integrity' | 'io';
export type WakeState = { modelId: string; status: WakeStatus; receivedBytes: number; totalBytes: number; error: WakeErrorCode | null };

export type WakeFetch = (url: string, init: { signal: AbortSignal }) => Promise<Response>;

export function wakeModelSize(model: WakeModel): number {
  return model.files.reduce((total, file) => total + file.sizeBytes, 0);
}

/** Public, unauthenticated URL at the pinned revision. */
export function wakeFileUrl(model: WakeModel, file: WakeFile): string {
  // portability: URL, not a filesystem path
  return `https://huggingface.co/${model.repository}/resolve/${model.revision}/${encodeURIComponent(file.path)}`;
}

/** Why the entry cannot be installed, or null: checked once, in tests first. */
export function wakeModelProblem(model: WakeModel): string | null {
  if (!/^[a-z0-9][a-z0-9.-]{0,63}$/.test(model.id)) return 'id';
  if (!/^[0-9a-f]{40}$/.test(model.revision)) return 'revision';
  const roles = new Set(model.files.map((file) => file.role));
  if (roles.size !== 4 || model.files.length !== 4) return 'files';
  for (const file of model.files) {
    if (file.path.includes('/') || modelPathProblem(file.path)) return `path ${file.path}`;
    if (!/^[0-9a-f]{64}$/.test(file.sha256) || file.sizeBytes <= 0 || file.sizeBytes > 64 * 1024 * 1024) return `file ${file.path}`;
  }
  if (model.keywords.length === 0 || model.keywords.some((line) => !/^[^\s@]+( [^\s@]+)* @[A-Z]+$/u.test(line))) return 'keywords';
  if (!(model.threshold > 0 && model.threshold < 1)) return 'threshold';
  return null;
}

export class WakeDownloadError extends Error {
  constructor(readonly code: WakeErrorCode, message: string) {
    super(message);
  }
}

export type WakeStoreOptions = {
  /** The dictation models folder, prepared (ASCII path, locked down): the wake folder lives inside it. */
  modelsDir: () => Promise<string>;
  fetch: WakeFetch;
  model?: WakeModel;
  log?: (message: string) => void;
};

/**
 * Downloads, checks and finds the wake model. Small (6 MB): each file is read
 * whole, its size capped as it arrives, then hashed; the folder is moved into
 * place only once every file matched.
 */
export class WakeModelStore {
  readonly model: WakeModel;
  private readonly options: WakeStoreOptions;
  private downloading: Promise<WakeState> | null = null;
  private lastError: WakeErrorCode | null = null;
  private readonly listeners = new Set<(state: WakeState) => void>();

  constructor(options: WakeStoreOptions) {
    this.options = options;
    this.model = options.model ?? GIGASPEECH_KWS;
    const problem = wakeModelProblem(this.model);
    if (problem) throw new Error(`Invalid wake model entry (${problem}).`);
  }

  onState(listener: (state: WakeState) => void): () => void {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }

  private emit(state: WakeState): void {
    for (const listener of this.listeners) {
      try { listener({ ...state }); } catch { /* a listener never breaks a download */ }
    }
  }

  private dir: string | null = null;

  /** Prepared once; a failed preparation is tried again on the next call. */
  private async folder(): Promise<string> {
    this.dir ??= join(await this.options.modelsDir(), WAKE_FOLDER);
    return this.dir;
  }

  /** The installed model folder when its marker matches this entry, else null. */
  async ready(): Promise<{ dir: string; model: WakeModel } | null> {
    try {
      const dir = join(await this.folder(), this.model.id);
      const marker: unknown = JSON.parse(await readFile(join(dir, MARKER), 'utf8'));
      return markerMatches(marker, this.model) ? { dir, model: this.model } : null;
    } catch {
      return null;
    }
  }

  async state(): Promise<WakeState> {
    const total = wakeModelSize(this.model);
    if (this.downloading) return { modelId: this.model.id, status: 'downloading', receivedBytes: 0, totalBytes: total, error: null };
    if (await this.ready()) return { modelId: this.model.id, status: 'ready', receivedBytes: total, totalBytes: total, error: null };
    return { modelId: this.model.id, status: this.lastError ? 'error' : 'absent', receivedBytes: 0, totalBytes: total, error: this.lastError };
  }

  /** One download at a time; a second call waits for the first. */
  download(): Promise<WakeState> {
    this.downloading ??= this.run().finally(() => { this.downloading = null; });
    return this.downloading;
  }

  private async run(): Promise<WakeState> {
    const model = this.model;
    const total = wakeModelSize(model);
    const state = (status: WakeStatus, receivedBytes: number, error: WakeErrorCode | null = null): WakeState => (
      { modelId: model.id, status, receivedBytes, totalBytes: total, error }
    );
    if (await this.ready()) return state('ready', total);
    const root = await this.folder();
    const staging = join(root, `${model.id}.partial`);
    try {
      await rm(staging, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
      await mkdir(staging, { recursive: true });
      let received = 0;
      this.emit(state('downloading', 0));
      for (const file of model.files) {
        const bytes = await fetchPinned(this.options.fetch, wakeFileUrl(model, file), file);
        await writeFile(join(staging, file.path), bytes);
        received += file.sizeBytes;
        this.emit(state('downloading', received));
      }
      await writeFile(join(staging, KEYWORDS_FILE), `${model.keywords.join('\n')}\n`, 'utf8');
      await writeFile(join(staging, MARKER), JSON.stringify(markerFor(model)));
      const final = join(root, model.id);
      await rm(final, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
      await rename(staging, final);
      this.lastError = null;
      const done = state('ready', total);
      this.emit(done);
      return done;
    } catch (error) {
      await rm(staging, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => undefined);
      const code = error instanceof WakeDownloadError ? error.code : 'io';
      // Never the raw error text: a redirect URL can carry a signed query.
      (this.options.log ?? console.warn)(`[speech] wake model download failed (${code})`);
      this.lastError = code;
      const failed = state('error', 0, code);
      this.emit(failed);
      return failed;
    }
  }
}

function markerFor(model: WakeModel): Record<string, unknown> {
  return { version: 1, id: model.id, revision: model.revision, files: model.files.map((file) => ({ path: file.path, sha256: file.sha256 })), keywords: model.keywords };
}

function markerMatches(marker: unknown, model: WakeModel): boolean {
  if (!marker || typeof marker !== 'object') return false;
  return JSON.stringify(marker) === JSON.stringify(markerFor(model));
}

const FETCH_TIMEOUT_MS = 120_000;

/** The file's bytes, refused when the size or the sha256 differ from the entry. */
export async function fetchPinned(fetch: WakeFetch, url: string, file: WakeFile): Promise<Uint8Array> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    let response: Response;
    try {
      response = await fetch(url, { signal: controller.signal });
    } catch {
      throw new WakeDownloadError('network', `Network error while downloading ${file.path}.`);
    }
    if (response.status !== 200 || !response.body) {
      await response.body?.cancel().catch(() => undefined);
      throw new WakeDownloadError('http', `The model server answered ${response.status} for ${file.path}.`);
    }
    const out = new Uint8Array(file.sizeBytes);
    let position = 0;
    const reader = response.body.getReader();
    for (;;) {
      let chunk: ReadableStreamReadResult<Uint8Array>;
      try {
        chunk = await reader.read();
      } catch {
        throw new WakeDownloadError('network', `The connection dropped while downloading ${file.path}.`);
      }
      if (chunk.done) break;
      if (position + chunk.value.byteLength > file.sizeBytes) {
        await reader.cancel().catch(() => undefined);
        throw new WakeDownloadError('integrity', `The server sent more bytes than expected for ${file.path}.`);
      }
      out.set(chunk.value, position);
      position += chunk.value.byteLength;
    }
    if (position !== file.sizeBytes) throw new WakeDownloadError('network', `The connection ended before ${file.path} was complete.`);
    if (createHash('sha256').update(out).digest('hex') !== file.sha256) {
      throw new WakeDownloadError('integrity', `The downloaded ${file.path} does not match its expected checksum.`);
    }
    return out;
  } finally {
    clearTimeout(timer);
  }
}
