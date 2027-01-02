/**
 * The images an agent opened while it worked: a file it read, a screenshot it
 * took. They already sit, whole, in the `tool_result` blocks of the stored
 * `user` events; this module serves one of them at a time, lists those of a
 * row, and says which ones the agent made, so that a thread only has to hold
 * references.
 *
 * An image is named by where it is stored: its event, the position of the
 * `tool_result` in `message.content`, the position of the image in that
 * result's `content`. Both positions are the raw array indexes, so erasing one
 * result (Google's 30 days) never moves the images of another.
 */
import { statSync } from 'node:fs';
import { z } from 'zod';
import { MediaError, parseMediaPath, sniffMedia, type SniffedMedia } from './chat-media.js';
import { dbApi, type EventRow } from './db.js';
import { GOOGLE_CONTENT_FIELD, googleResultAccess, googleRetentionMs, isGoogleContentMark } from './google-content.js';

/** Set to `true` on a `tool_result` whose image comes from a file created or changed during the turn. */
export const PRODUCED_FIELD = 'timon_produced';

type Block = Record<string, unknown>;

function isBlock(value: unknown): value is Block {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function messageContent(payload: unknown): unknown[] {
  const content = (payload as { message?: { content?: unknown } } | null)?.message?.content;
  return Array.isArray(content) ? content : [];
}

function holdsImage(block: unknown): block is Block {
  return isBlock(block) && block.type === 'tool_result' && Array.isArray(block.content)
    && block.content.some((part) => isBlock(part) && part.type === 'image');
}

/** The base64 text of an image of a tool result, or null for anything else. */
function imageData(part: unknown): string | null {
  const source = isBlock(part) && part.type === 'image' && isBlock(part.source) ? part.source : null;
  return source?.type === 'base64' && typeof source.data === 'string' ? source.data : null;
}

/** The bytes decide, never the declared `media_type`: SVG and HTML are not recognised. */
function rasterOf(bytes: Buffer): SniffedMedia | null {
  const media = sniffMedia(bytes.subarray(0, 32));
  return media?.kind === 'image' ? media : null;
}

/** The file a `Read` call opened, from the trace span of the call; null for any other tool. */
function fileRead(missionId: string, toolUseId: unknown): string | null {
  if (typeof toolUseId !== 'string') return null;
  const span = dbApi.getSpan(missionId, toolUseId);
  if (span?.name !== 'Read' || !span.input) return null;
  // A cut input does not parse: the caller then leaves the image unmarked.
  const path = (JSON.parse(span.input) as { file_path?: unknown } | null)?.file_path;
  return typeof path === 'string' ? path : null;
}

function isProduced(missionId: string, block: Block, turnStartedAt: number): boolean {
  try {
    if (block.is_error === true) return false;
    const path = fileRead(missionId, block.tool_use_id);
    if (path === null) return false;
    // Same refusals as a media an agent shows, network paths first of all.
    const st = statSync(parseMediaPath(path));
    // Creation counts too: a copy may keep the modification date of its source.
    return st.isFile() && Math.max(st.mtimeMs, st.birthtimeMs) >= turnStartedAt;
  } catch {
    return false;
  }
}

/**
 * Marks the results of a `user` event whose image the agent produced: read from
 * a file created or changed since `turnStartedAt` (null outside a turn).
 * Everything else, doubt included, stays unmarked and reads as an image the
 * agent consulted. Returns the same object when nothing is marked. Never throws.
 */
export function markProducedImages(missionId: string, payload: unknown, turnStartedAt: number | null): unknown {
  if (turnStartedAt === null) return payload;
  const blocks = messageContent(payload);
  if (!blocks.some(holdsImage)) return payload;
  let changed = false;
  const content = blocks.map((block) => {
    if (!holdsImage(block) || !isProduced(missionId, block, turnStartedAt)) return block;
    changed = true;
    return { ...block, [PRODUCED_FIELD]: true };
  });
  if (!changed) return payload;
  const p = payload as { message: Record<string, unknown> } & Record<string, unknown>;
  return { ...p, message: { ...p.message, content } };
}

const ToolImageRefSchema = z.object({
  eventId: z.coerce.number().int().positive(),
  block: z.coerce.number().int().nonnegative(),
  index: z.coerce.number().int().nonnegative(),
});

export type ToolImage = {
  bytes: Buffer;
  media: SniffedMedia;
  /** Whether a browser may keep a copy: never one of Google content, which has a deadline. */
  cacheable: boolean;
};

/**
 * Reads one image of a mission's tool results. Every miss is the same 404: an
 * event of another mission, one a rewind hid, a position that holds no image,
 * expired Google content, bytes that are not a raster image.
 */
export function readToolImage(missionId: string, ref: unknown, now: number = Date.now()): ToolImage {
  const missing = new MediaError(404, 'image not found');
  const parsed = ToolImageRefSchema.safeParse(ref);
  if (!parsed.success) throw missing;
  const [row] = dbApi.scanMissionEvents(missionId, {
    where: `id = ? AND type = 'user'`, params: [parsed.data.eventId], order: 'ASC', limit: 1,
  }) as EventRow[];
  if (!row) throw missing;
  const block = messageContent(JSON.parse(row.payload))[parsed.data.block];
  if (!holdsImage(block)) throw missing;
  const google = googleResultAccess(missionId, block, row.timestamp, now);
  if (google === 'expired') throw missing;
  const data = imageData((block.content as unknown[])[parsed.data.index]);
  if (data === null) throw missing;
  const bytes = Buffer.from(data, 'base64');
  // Node skips what is not base64 instead of refusing it: only an exact round trip is valid.
  if (bytes.toString('base64') !== data) throw missing;
  const media = rasterOf(bytes);
  if (!media) throw missing;
  return { bytes, media, cacheable: google === 'none' };
}

/* ── Listing them ──────────────────────────────────────────────────────── */

/** Base64 characters that hold the bytes `sniffMedia` looks at. */
const HEAD_CHARS = 44;
const TAIL_CHARS = 128;

/** SQL condition of the `user` rows that hold some: a tool result and an image, outside a sub-agent and what the CLI writes itself, as in the thread. */
export const TOOL_IMAGE_ROW_SQL = `type = 'user' AND instr(payload, '"tool_result"') > 0 AND instr(payload, '"type":"image"') > 0
  AND json_extract(payload, '$.parent_tool_use_id') IS NULL AND json_extract(payload, '$.isSynthetic') IS NOT 1`;

export type ListedToolImage = {
  block: number;
  index: number;
  /** The call the result answers. */
  toolUseId: string;
  mime: string;
  produced: boolean;
  /** Two images of the same file with the same mark are the same image, opened again. */
  mark: string;
  /** When Google content stops being served, in Unix ms. */
  expiresAt?: number;
};

/** Its length and its end tell two versions of a file apart. Copied: a slice would keep the whole image in memory. */
function markOf(data: string): string {
  return `${data.length} ${Buffer.from(data.slice(-TAIL_CHARS)).toString('latin1')}`;
}

/** The images of a row that `readToolImage` serves, without their bytes. */
export function listToolImages(missionId: string, row: Pick<EventRow, 'timestamp' | 'payload'>, now: number = Date.now()): ListedToolImage[] {
  return messageContent(JSON.parse(row.payload)).flatMap((block, at): ListedToolImage[] => {
    if (!holdsImage(block) || typeof block.tool_use_id !== 'string') return [];
    const google = googleResultAccess(missionId, block, row.timestamp, now);
    if (google === 'expired') return [];
    const toolUseId = block.tool_use_id;
    const mark = block[GOOGLE_CONTENT_FIELD];
    const expiresAt = isGoogleContentMark(mark) ? mark.expires_at : row.timestamp + googleRetentionMs();
    return (block.content as unknown[]).flatMap((part, index): ListedToolImage[] => {
      const data = imageData(part);
      const media = data === null ? null : rasterOf(Buffer.from(data.slice(0, HEAD_CHARS), 'base64'));
      if (data === null || !media) return [];
      return [{
        block: at, index, toolUseId, mime: media.mime,
        produced: block[PRODUCED_FIELD] === true,
        mark: markOf(data),
        ...(google === 'live' ? { expiresAt } : {}),
      }];
    });
  });
}
