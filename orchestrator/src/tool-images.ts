/**
 * The images an agent opened while it worked: a file it read, a screenshot it
 * took. They already sit, whole, in the `tool_result` blocks of the stored
 * `user` events; this module serves one of them at a time and says which ones
 * the agent made, so that a thread only has to hold references.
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
import { googleResultAccess } from './google-content.js';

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
  const image = (block.content as unknown[])[parsed.data.index];
  const source = isBlock(image) && image.type === 'image' && isBlock(image.source) ? image.source : null;
  if (source?.type !== 'base64' || typeof source.data !== 'string') throw missing;
  const bytes = Buffer.from(source.data, 'base64');
  // Node skips what is not base64 instead of refusing it: only an exact round trip is valid.
  if (bytes.toString('base64') !== source.data) throw missing;
  // The bytes decide, never the declared `media_type`: SVG and HTML are not recognised.
  const media = sniffMedia(bytes.subarray(0, 32));
  if (media?.kind !== 'image') throw missing;
  return { bytes, media, cacheable: google === 'none' };
}
