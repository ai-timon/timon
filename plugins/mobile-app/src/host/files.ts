/**
 * Read-only gateway to an agent's files. The phone's session is the only
 * authority. Never answers an absolute path, the configuration or the daemon's
 * errors.
 */
import { constants, realpath as realpathCallback } from 'node:fs';
import { open, stat } from 'node:fs/promises';
import type { IncomingHttpHeaders } from 'node:http';
import { isAbsolute, join, normalize } from 'node:path';
import { promisify } from 'node:util';
import type { Router } from 'express';
import type { Context } from '../timon.js';
import { sessionCookie } from './presence.js';
import { isRecord, statusOf } from './terminal.js';

const PREFIX = '/api/plugins/timon-remote-phone/files/';
const ACTIONS = ['scope', 'browse', 'zip'] as const;
const MAX_BYTES = 16 * 1024 * 1024;

/**
 * Same resolution as the daemon's own listing (`realpathSync`), to compare the
 * two. The one of `node:fs/promises` asks the system instead: on Windows it also
 * rewrites a short name, a `subst` drive or the case, and refused real files.
 */
const realpath = promisify(realpathCallback);

export interface FileRequest {
  action: (typeof ACTIONS)[number];
  agent: string;
  path: string;
}
export type VisibleFile =
  | { kind: 'dir'; path: string; entries: { name: string; kind: 'dir' | 'file'; size: number }[] }
  | { kind: 'file'; path: string; size: number; binary: boolean; truncated: boolean; content: string };

/** What this file reads of the daemon's answer (`IncomingMessage`). */
export type LocalReply = AsyncIterable<Uint8Array> & {
  statusCode?: number | undefined;
  headers: IncomingHttpHeaders;
  resume: () => unknown;
};
/** The loopback call of `bridge.ts`, received rather than imported: the bridge imports this file. */
export type LocalDaemon = (
  port: number,
  request: { method: string; path: string; token?: string },
  timeout: number,
  cookie?: string,
) => Promise<LocalReply>;

export const validAgent = (agent: unknown): agent is string =>
  typeof agent === 'string' && /^[a-zA-Z0-9_-][a-zA-Z0-9_.-]{0,199}$/.test(agent) && !agent.includes('..');

/** A path as the API writes it on every system: relative, with forward slashes, nothing hidden. */
export const validPath = (path: unknown): path is string =>
  typeof path === 'string'
  && path.length <= 512
  && !path.includes('..')
  && /^[\p{L}\p{M}\p{N} _.,()/+'@[\]-]+$/u.test(path)
  && path.split('/').every((s) => s !== '' && s === s.trim() && !s.startsWith('.') && s.length <= 200);

const failure = (status: number): Error & { status: number } =>
  Object.assign(new Error('files_unavailable'), { status });

export function fileRequest(url: string): FileRequest | undefined {
  if (!url.startsWith(PREFIX)) return undefined;
  const m = /^(scope|browse|zip)\?agent=([^&]+)(?:&path=([^&]+))?$/.exec(url.slice(PREFIX.length));
  const action = ACTIONS.find((a) => a === m?.[1]);
  const agent = m?.[2];
  const value = m?.[3];
  if (!action || !validAgent(agent)) return undefined;
  try {
    const path = value ? decodeURIComponent(value) : '';
    // One spelling per path: what was checked is what the daemon will read.
    if (value && (!validPath(path) || encodeURIComponent(path) !== value)) return undefined;
    if ((action === 'scope' && path) || (action === 'zip' && !/\.zip$/i.test(path))) return undefined;
    return { action, agent, path };
  } catch {
    return undefined;
  }
}

export function visibleFile(result: unknown, path: string): VisibleFile {
  if (!isRecord(result) || result.path !== path) throw failure(403);
  if (result.kind === 'dir' && Array.isArray(result.entries)) {
    const entries: { name: string; kind: 'dir' | 'file'; size: number }[] = [];
    for (const e of result.entries as unknown[]) {
      if (!isRecord(e) || (e.kind !== 'dir' && e.kind !== 'file') || typeof e.name !== 'string' || e.name.includes('/')) continue;
      if (!validPath(path ? [path, e.name].join('/') : e.name)) continue;
      entries.push({ name: e.name, kind: e.kind, size: Number(e.size) || 0 });
    }
    return { kind: 'dir', path, entries };
  }
  if (path && result.kind === 'file' && typeof result.content === 'string') {
    return {
      kind: 'file',
      path,
      size: Number(result.size) || 0,
      binary: !!result.binary,
      truncated: !!result.truncated,
      content: result.binary ? '' : result.content,
    };
  }
  throw failure(502);
}

/** Two spellings of a folder. Windows does not tell apart the case of a path. */
function folderKey(cwd: string): string {
  const key = normalize(cwd).replace(/[\\/]$/, '');
  return process.platform === 'win32' ? key.toLowerCase() : key;
}

export async function fileScope(agent: string, get: (path: string) => Promise<unknown>): Promise<{ agent: string; project: boolean }> {
  const answer = await get('/api/agents');
  const agents = (isRecord(answer) && Array.isArray(answer.agents) ? answer.agents as unknown[] : []).filter(isRecord);
  const current = agents.find((a) => a.name === agent);
  if (!current) throw failure(403);
  const fallback = { agent, project: false };
  const project = current.project;
  if (!validAgent(project)) return fallback;
  const found = await get(`/api/projects/${project}/meta`).catch((error: unknown) => {
    if (statusOf(error) === 400 || statusOf(error) === 404) return {};
    throw error;
  });
  const cwd = isRecord(found) && isRecord(found.meta) ? found.meta.cwd : undefined;
  if (typeof cwd !== 'string' || !isAbsolute(cwd)) return fallback;
  // Only an agent of the same project for which Timon exposes this root can serve the folder.
  const matches = (a: Record<string, unknown>): boolean =>
    validAgent(a.name) && a.project === project && typeof a.cwd === 'string' && folderKey(a.cwd) === folderKey(cwd);
  const root = matches(current) ? current : agents.find(matches);
  return root && validAgent(root.name) ? { agent: root.name, project: true } : fallback;
}

/**
 * Timon does not serve generic ZIPs on `/files/raw`. Requires an ordinary entry
 * of the parent's authenticated list, under the canonical root of the same agent.
 * Nothing is extracted on the computer, and no absolute path comes from the client.
 */
export async function readArchive(path: string, browse: (rel: string) => Promise<unknown>): Promise<Buffer> {
  if (!validPath(path) || !/\.zip$/i.test(path)) throw failure(400);
  const parts = path.split('/');
  const name = parts.pop() ?? '';
  const parent = parts.join('/');
  const root = await browse('');
  const dir = parent ? await browse(parent) : root;
  if (!isRecord(root) || root.kind !== 'dir' || root.path !== '' || typeof root.abs !== 'string' || !isAbsolute(root.abs)
    || !isRecord(dir) || dir.kind !== 'dir' || dir.path !== parent || dir.abs !== join(root.abs, ...parts)
    || !Array.isArray(dir.entries)) throw failure(403);
  const target = join(root.abs, ...parts, name);
  const entry = (dir.entries as unknown[]).filter(isRecord).find((e) => e.kind === 'file' && e.name === name);
  if (!entry || entry.abs !== target || (await realpath(target)) !== target) throw failure(403);
  // Windows has neither flag: there the path and the identity checked below stand alone.
  const file = await open(target, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    // As bigints: a file number of Windows does not fit in a double.
    const opened = await file.stat({ bigint: true });
    if (!opened.isFile() || opened.nlink !== 1n || Number(opened.size) !== entry.size || (await realpath(target)) !== target) {
      throw failure(403);
    }
    const current = await stat(target, { bigint: true });
    if (opened.dev !== current.dev || opened.ino !== current.ino) throw failure(403);
    if (opened.size > MAX_BYTES) throw failure(413);
    const data = Buffer.alloc(Number(opened.size));
    let offset = 0;
    while (offset < data.length) {
      const { bytesRead } = await file.read(data, offset, data.length - offset, offset);
      if (!bytesRead) throw failure(409);
      offset += bytesRead;
    }
    // The signatures of a ZIP: its first file, or the end record of an empty one.
    if (data.length < 22 || ![0x04034b50, 0x06054b50].includes(data.readUInt32LE(0))) throw failure(422);
    return data;
  } finally {
    await file.close();
  }
}

export function registerFiles(
  router: Pick<Router, 'get'>,
  ctx: Pick<Context, 'user' | 'caller'>,
  port: number,
  daemon: LocalDaemon,
): void {
  for (const action of ACTIONS) {
    router.get(`/files/${action}`, async (req, res) => {
      res.setHeader('cache-control', 'no-store');
      const request = fileRequest(PREFIX + action + req.url.slice(req.url.indexOf('?')));
      if (!request || request.action !== action) {
        res.status(400).json({ error: 'bad_path' });
        return;
      }
      const { agent, path } = request;
      const auth = req.headers.authorization;
      const token = auth?.match(/^Bearer (tdev_[^\s]+)$/i)?.[1];
      const cookie = sessionCookie(req.headers.cookie);
      if (ctx.caller()?.kind !== 'person' || !ctx.user()?.id || !(auth ? token : cookie)) {
        res.status(403).json({ error: 'person_required' });
        return;
      }
      const get = async (target: string): Promise<unknown> => {
        const response = await daemon(port, { method: 'GET', path: target, token }, 15_000, token ? undefined : cookie);
        const { statusCode = 502 } = response;
        if (statusCode !== 200 || !response.headers['content-type']?.startsWith('application/json')) {
          response.resume();
          throw failure([400, 401, 403, 404, 413].includes(statusCode) ? statusCode : 502);
        }
        const chunks: Uint8Array[] = [];
        let length = 0;
        for await (const chunk of response) {
          if ((length += chunk.length) > MAX_BYTES) throw failure(413);
          chunks.push(chunk);
        }
        return JSON.parse(Buffer.concat(chunks).toString());
      };
      const browse = (rel: string): Promise<unknown> =>
        get(`/api/agents/${agent}/files${rel ? `?path=${encodeURIComponent(rel)}` : ''}`);
      try {
        if (action === 'scope') {
          res.json(await fileScope(agent, get));
        } else if (action === 'browse') {
          res.json(visibleFile(await browse(path), path));
        } else {
          const bytes = await readArchive(path, browse);
          res.setHeader('content-type', 'application/zip');
          res.setHeader('content-disposition', 'attachment');
          res.end(bytes);
        }
      } catch (error) {
        res.status(statusOf(error) ?? 502).json({ error: 'files_unavailable' });
      }
    });
  }
}
