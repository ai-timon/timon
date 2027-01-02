/**
 * `GET /api/missions/:id/gallery`: every image and document of a conversation,
 * the history the chat has not loaded included.
 *
 * It lists what the thread shows, by the thread's own rules
 * (`app/src/lib/tool-images.ts`): an image opened twice in a turn counts once,
 * one the agent opened then showed is only the one shown, those of a
 * sub-agent and of the computer-use card are left out. An entry names where
 * its content is served, never the content nor a path of the disk.
 *
 * The pictures a person sent are not listed: the thread draws them from the
 * event itself and no route serves them.
 */
import { setImmediate as nextTurn } from 'node:timers/promises';
import { z } from 'zod';
import { isStoredMediaFile, keptMediaFiles, type MediaKind } from './chat-media.js';
import { dbApi, type EventRow, type UiDocumentRow } from './db.js';
import { CHAT_VIEW_SQL } from './mission-events-view.js';
import { TOOL_IMAGE_ROW_SQL, listToolImages } from './tool-images.js';
import { UI_DOCUMENT_EVENT } from './ui-documents/model.js';

/** Entries of one answer, all groups together: the newest ones. */
export const GALLERY_MAX = 500;

type GalleryEntry = {
  /** The event of the message that shows it: for a viewed image, the one holding the call. */
  event_id: number;
  timestamp: number;
  /** Null when nothing names it: the reader words it from `source` or `tool`. */
  name: string | null;
  mime: string;
};

export type GalleryImage = GalleryEntry & {
  kind: MediaKind;
  /** The file name for `/api/missions/<id>/media/<file>`, or `tool-images/<event>/<block>/<index>` after `/api/missions/<id>/`: the `file` of the thread's blocks. */
  file: string;
  source: 'file' | 'url' | 'data' | 'generated' | 'tool';
  host?: string;
  /** Of an image of a tool call: the tool, and its display title when it has one. */
  tool?: string;
  title?: string;
  /** When it stops being served (Google content), in Unix ms. */
  expires_at?: number;
};

/** An HTML card, served by `/api/ui-documents/<id>`. */
export type GalleryDocument = GalleryEntry & { id: string; status: UiDocumentRow['status'] };

export type MissionGallery = {
  created: GalleryImage[];
  viewed: GalleryImage[];
  documents: GalleryDocument[];
  limit: number;
  /** Older entries exist and were left out. */
  truncated: boolean;
};

const MediaFields = z.object({
  file: z.string().refine(isStoredMediaFile),
  kind: z.enum(['image', 'video']),
  mime: z.string(),
});
const MediaPayload = MediaFields.extend({
  source: z.enum(['file', 'url', 'data']),
  caption: z.string().optional(),
  host: z.string().optional(),
});
const GeneratedPayload = z.object({ generated_media: z.array(z.unknown()) });
const CallsPayload = z.object({
  parent_tool_use_id: z.unknown().optional(),
  message: z.object({ content: z.array(z.unknown()) }),
});
const ToolUse = z.object({
  type: z.literal('tool_use'),
  id: z.string(),
  name: z.string(),
  input: z.record(z.string(), z.unknown()).catch({}),
  title: z.string().optional().catch(undefined),
  annotations: z.object({ title: z.string().optional() }).optional().catch(undefined),
});

/** The same tool names as the thread: `SHOW_MEDIA` in `media-pack.ts`, `computerCommandOf` in `computer-card.ts`. */
const SHOW_MEDIA = /(^|[_.:/])chat_show_media$/;
const COMPUTER_TOOL = /^(?:mcp__[A-Za-z0-9_-]*computer[A-Za-z0-9_-]*__)?computer_[a-z0-9_]+$/;

type Call = { eventId: number; tool: string; title?: string; path?: string };
type Found = { group: 'created' | 'viewed'; entry: GalleryImage } | { group: 'documents'; entry: GalleryDocument };
/** `seen`: the images of files already listed, by file and version. */
type Turn = { calls: Map<string, Call>; shown: Set<string>; seen: Map<string, Found> };

/** Windows writes a path with either slash and in any case. */
function samePath(path: string): string {
  return /^[a-z]:[\\/]/i.test(path) ? path.replace(/\\/g, '/').toLowerCase() : path;
}

function callOf(eventId: number, use: z.infer<typeof ToolUse>): Call {
  const path = [use.input.file_path, use.input.path, use.input.notebook_path].find((value) => typeof value === 'string');
  const title = (use.title || use.annotations?.title)?.trim();
  return {
    eventId, tool: use.name,
    // Some agents title a call with the file it opens.
    ...(title && !/[\\/]/.test(title) ? { title } : {}),
    ...(typeof path === 'string' ? { path } : {}),
  };
}

/** The ids of the calls that failed, among the rows of a turn. */
function failedCalls(missionId: string, after: number, upTo: number): Set<string> {
  const rows = dbApi.scanMissionEvents(missionId, {
    columns: `id, (SELECT json_group_array(b.value ->> '$.tool_use_id') FROM json_each(payload, '$.message.content') b
      WHERE b.type = 'object' AND b.value ->> '$.is_error' = 1) AS failed`,
    where: `id > ? AND id <= ? AND type = 'user' AND instr(payload, '"is_error":true') > 0 AND ${CHAT_VIEW_SQL}`,
    params: [after, upTo], order: 'ASC',
  }) as { failed: string }[];
  return new Set(rows.flatMap((row) => JSON.parse(row.failed) as string[]));
}

/** The calls of the turn that ends with event `upTo`, and the files it showed with `chat_show_media`. */
function readTurn(missionId: string, after: number, upTo: number): Turn {
  const rows = dbApi.scanMissionEvents(missionId, {
    columns: 'id, payload',
    where: `id > ? AND id <= ? AND type = 'assistant' AND instr(payload, '"type":"tool_use"') > 0 AND ${CHAT_VIEW_SQL}`,
    params: [after, upTo], order: 'ASC',
  }) as { id: number; payload: string }[];
  const calls = new Map<string, Call>();
  const shows = new Map<string, string>();
  for (const row of rows) {
    const payload = CallsPayload.safeParse(JSON.parse(row.payload));
    if (!payload.success || payload.data.parent_tool_use_id) continue;
    for (const block of payload.data.message.content) {
      const use = ToolUse.safeParse(block);
      if (!use.success) continue;
      calls.set(use.data.id, callOf(row.id, use.data));
      if (SHOW_MEDIA.test(use.data.name) && typeof use.data.input.src === 'string') shows.set(use.data.id, samePath(use.data.input.src));
    }
  }
  const failed = shows.size ? failedCalls(missionId, after, upTo) : new Set<string>();
  return { calls, shown: new Set([...shows].flatMap(([id, path]) => (failed.has(id) ? [] : [path]))), seen: new Map() };
}

/** Gives the turn of each event asked for, in descending order; only those are read. */
function turnReader(missionId: string): (eventId: number) => Turn {
  // A turn a message steered goes on past its `result`, and so does one Timon
  // replays after its provider failed, until that replay is given up.
  const ends = (dbApi.scanMissionEvents(missionId, {
    columns: 'id',
    where: `(type = 'turn_retry_abandoned' OR (type = 'result' AND instr(payload, '"timon_steered":true') = 0
      AND instr(payload, '"timon_retry":{') = 0)) AND ${CHAT_VIEW_SQL}`,
    order: 'ASC',
  }) as { id: number }[]).map((row) => row.id);
  let at = ends.length;
  let turn: Turn | null = null;
  return (eventId) => {
    while (at > 0 && ends[at - 1]! >= eventId) {
      at -= 1;
      turn = null;
    }
    turn ??= readTurn(missionId, ends[at - 1] ?? 0, ends[at] ?? Number.MAX_SAFE_INTEGER);
    return turn;
  };
}

/** Rows looked up at once: finding them goes through their whole content, which holds the daemon. */
const PAGE_ROWS = 20;

/** `call`: the one a row answers, when it answers only one. */
type Candidate = { id: number; call: string | null };

/** The rows that may hold an entry, from the newest to the oldest, without their content. */
async function* candidates(missionId: string): AsyncGenerator<Candidate> {
  let before = Number.MAX_SAFE_INTEGER;
  for (;;) {
    const page = dbApi.scanMissionEvents(missionId, {
      columns: `id, CASE WHEN type = 'user' AND json_array_length(payload, '$.message.content') = 1
        THEN json_extract(payload, '$.message.content[0].tool_use_id') END AS call`,
      where: `id < ? AND (type IN ('media', '${UI_DOCUMENT_EVENT}') OR (type = 'result' AND instr(payload, '"generated_media"') > 0)
        OR (${TOOL_IMAGE_ROW_SQL})) AND ${CHAT_VIEW_SQL}`,
      params: [before], order: 'DESC', limit: PAGE_ROWS,
    }) as Candidate[];
    for (const row of page) {
      await nextTurn();
      yield row;
    }
    if (page.length < PAGE_ROWS) return;
    before = page[page.length - 1]!.id;
  }
}

/**
 * Goes back from the newest row until `limit` entries are kept, whatever is
 * left out on the way. Reads the rows one at a time: a screenshot weighs
 * megabytes, so they never sit in memory together, and the daemon answers
 * others between two of them.
 */
export async function readMissionGallery(missionId: string, limit = GALLERY_MAX, now: number = Date.now()): Promise<MissionGallery> {
  const files = keptMediaFiles(missionId);
  const documents = new Map(dbApi.listUiDocumentTitles(missionId).map((row) => [row.id, row]));
  const turnOf = turnReader(missionId);

  /** The newest first. */
  const found: Found[] = [];
  const addMedia = (row: EventRow, media: z.infer<typeof MediaFields>, rest: Pick<GalleryImage, 'name' | 'source' | 'host'>) => {
    if (!files.has(media.file)) return;
    found.push({ group: 'created', entry: { event_id: row.id, timestamp: row.timestamp, kind: media.kind, mime: media.mime, file: media.file, ...rest } });
  };

  for await (const { id, call: answered } of candidates(missionId)) {
    // One more than asked for tells that older ones exist.
    if (found.length > limit) break;
    // The computer's screenshots can be thousands: left out before their content is read.
    if (answered !== null && COMPUTER_TOOL.test(turnOf(id).calls.get(answered)?.tool ?? '')) continue;
    const [row] = dbApi.scanMissionEvents(missionId, { where: 'id = ?', params: [id], order: 'ASC', limit: 1 }) as EventRow[];
    if (!row) continue; // an edit or a purge took it meanwhile
    if (row.type === 'user') {
      for (const image of listToolImages(missionId, row, now).reverse()) {
        const turn = turnOf(row.id);
        const call = turn.calls.get(image.toolUseId);
        if (!call || COMPUTER_TOOL.test(call.tool)) continue;
        const item: Found = {
          group: image.produced ? 'created' : 'viewed',
          entry: {
            event_id: call.eventId, timestamp: row.timestamp,
            name: call.path?.split(/[\\/]/).pop() || null,
            kind: 'image', mime: image.mime, file: `tool-images/${row.id}/${image.block}/${image.index}`, source: 'tool',
            tool: call.tool,
            ...(call.title ? { title: call.title } : {}),
            ...(image.expiresAt === undefined ? {} : { expires_at: image.expiresAt }),
          },
        };
        if (call.path !== undefined) {
          const path = samePath(call.path);
          if (image.produced && turn.shown.has(path)) continue;
          // Opened again later in the turn: the first time is the one that counts.
          const key = `${image.mark} ${path}`;
          const again = turn.seen.get(key);
          if (again) found.splice(found.indexOf(again), 1);
          turn.seen.set(key, item);
        }
        found.push(item);
      }
      continue;
    }
    const payload: unknown = JSON.parse(row.payload);
    if (row.type === 'media') {
      const media = MediaPayload.safeParse(payload);
      if (media.success) addMedia(row, media.data, { name: media.data.caption || null, source: media.data.source, ...(media.data.host ? { host: media.data.host } : {}) });
    } else if (row.type === 'result') {
      for (const item of GeneratedPayload.safeParse(payload).data?.generated_media.reverse() ?? []) {
        const media = MediaFields.safeParse(item);
        if (media.success) addMedia(row, media.data, { name: null, source: 'generated' });
      }
    } else {
      const document = documents.get(String((payload as { id?: unknown } | null)?.id));
      if (document) found.push({ group: 'documents', entry: { event_id: row.id, timestamp: row.timestamp, name: document.title, mime: 'text/html', id: document.id, status: document.status } });
    }
  }

  const kept = found.slice(0, limit).reverse();
  return {
    created: kept.flatMap((f) => (f.group === 'created' ? [f.entry] : [])),
    viewed: kept.flatMap((f) => (f.group === 'viewed' ? [f.entry] : [])),
    documents: kept.flatMap((f) => (f.group === 'documents' ? [f.entry] : [])),
    limit,
    truncated: found.length > limit,
  };
}
