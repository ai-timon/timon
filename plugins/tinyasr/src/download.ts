/** One pinned file, from its address to the disk: hashed as it arrives, and named only once it is the file expected. */
import { createHash } from 'node:crypto';
import { open, rename, rm } from 'node:fs/promises';
import type { Asset } from './assets.js';

export type DownloadErrorCode = 'network' | 'http' | 'stalled' | 'integrity' | 'disk-full' | 'io';

export class DownloadError extends Error {
  constructor(readonly code: DownloadErrorCode, options?: ErrorOptions) {
    super(code, options);
  }
}

/** No byte for this long: the connection is gone, whatever the socket says. */
const STALL_MS = 60_000;

async function onDisk<T>(write: () => Promise<T>): Promise<T> {
  try {
    return await write();
  } catch (error) {
    const code = error instanceof Error && 'code' in error ? error.code : null;
    throw new DownloadError(code === 'ENOSPC' ? 'disk-full' : 'io', { cause: error });
  }
}

/**
 * Downloads `asset` to `path`. Rejects with a `DownloadError`, or whatever the
 * abort of `signal` rejects with; either way nothing is left behind.
 */
export async function download(asset: Asset, path: string, signal: AbortSignal, onBytes: (count: number) => void): Promise<void> {
  const part = `${path}.part`;
  const stall = new AbortController();
  let timer = setTimeout(() => stall.abort(), STALL_MS);
  const either = AbortSignal.any([signal, stall.signal]);
  const onNetwork = async <T>(read: () => Promise<T>): Promise<T> => {
    try {
      return await read();
    } catch (error) {
      if (signal.aborted) throw error;
      throw new DownloadError(stall.signal.aborted ? 'stalled' : 'network', { cause: error });
    }
  };
  try {
    const response = await onNetwork(() => fetch(asset.url, {
      signal: either,
      // The bytes as they are published: the size and the hash are of those.
      headers: { 'accept-encoding': 'identity' },
    }));
    if (!response.ok || !response.body) {
      void response.body?.cancel().catch(() => {});
      throw new DownloadError('http');
    }
    const reader = response.body.getReader();
    const hash = createHash('sha256');
    let received = 0;
    const file = await onDisk(() => open(part, 'w'));
    try {
      for (;;) {
        const { done, value } = await onNetwork(() => reader.read());
        if (done) break;
        clearTimeout(timer);
        timer = setTimeout(() => stall.abort(), STALL_MS);
        received += value.byteLength;
        // Longer than the file expected: not it, and no reason to fill the disk.
        if (received > asset.bytes) throw new DownloadError('integrity');
        hash.update(value);
        await onDisk(() => file.writeFile(value));
        onBytes(value.byteLength);
      }
    } finally {
      void reader.cancel().catch(() => {});
      await file.close();
    }
    if (received !== asset.bytes || hash.digest('hex') !== asset.sha256) throw new DownloadError('integrity');
    signal.throwIfAborted();
    await onDisk(() => rename(part, path));
  } finally {
    clearTimeout(timer);
    await rm(part, { force: true }).catch(() => {});
  }
}
