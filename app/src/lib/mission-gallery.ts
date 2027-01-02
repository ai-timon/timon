'use client';

/**
 * The images and the documents of a conversation, the history the chat has not
 * loaded included (`GET /api/missions/:id/gallery`). One copy per conversation,
 * read again when something joins it while a panel shows it.
 *
 * Every entry is checked with what checks it in the thread: a picture is never
 * loaded from an address the answer carries, only from a name of ours.
 */

import { useEffect } from 'react';
import { parseGeneratedMedia, parseMediaBlock, type ChatMediaBlock } from './chat-media';
import { conversationStore, type Read } from './conversation-store';
import { toolImageBlock, type ToolImage } from './tool-images';
import { UI_DOCUMENT_EVENT } from './ui-documents';

type Entry = {
  /** The event of the message that shows it. */
  eventId: number;
  at: number;
};

export type GalleryImage = Entry & {
  /** When it stops being served (an image read from Google), in Unix ms. */
  expiresAt?: number;
} & (
  /** Shown by the agent, or made by its backend. */
  | { media: ChatMediaBlock; tool?: never }
  /** Of a call: named in words, once the name of the agent is known. */
  | { tool: ToolImage; media?: never }
);

export type GalleryDocument = Entry & { id: string; name: string };

export type MissionGallery = {
  agent: string;
  /** In the order of the conversation, like the two others. */
  created: readonly GalleryImage[];
  viewed: readonly GalleryImage[];
  documents: readonly GalleryDocument[];
  /** Older entries exist and were left out: the newest `limit` are here. */
  truncated: boolean;
  limit: number;
};

const TOOL_IMAGE = /^tool-images\/(\d+)\/(\d+)\/(\d+)$/;

type Raw = Record<string, unknown>;
const list = (value: unknown): Raw[] => (Array.isArray(value) ? value.filter((item): item is Raw => typeof item === 'object' && item !== null) : []);
const text = (value: unknown): string | undefined => (typeof value === 'string' && value ? value : undefined);

function entryOf({ event_id: eventId, timestamp: at }: Raw): Entry | null {
  return typeof eventId === 'number' && typeof at === 'number' ? { eventId, at } : null;
}

function parseImage(raw: Raw, created: boolean): GalleryImage[] {
  const entry = entryOf(raw);
  if (!entry) return [];
  const name = text(raw.name);
  const place = raw.source === 'tool' && typeof raw.file === 'string' ? TOOL_IMAGE.exec(raw.file) : null;
  if (place) {
    const [eventId, block, index] = place.slice(1).map(Number) as [number, number, number];
    const expiresAt = typeof raw.expires_at === 'number' ? raw.expires_at : undefined;
    return [{ ...entry, expiresAt, tool: { eventId, block, index, created, mark: 0, path: name, tool: text(raw.tool), title: text(raw.title) } }];
  }
  const media = raw.source === 'generated' ? parseGeneratedMedia([raw])[0]
    : parseMediaBlock({ ...raw, type: 'media', caption: name });
  return media ? [{ ...entry, media }] : [];
}

function parseDocument(raw: Raw): GalleryDocument[] {
  const entry = entryOf(raw);
  const [id, name] = [text(raw.id), text(raw.name)];
  return entry && id && name ? [{ ...entry, id, name }] : [];
}

function parseGallery(body: unknown): MissionGallery | null {
  const { agent_name: agent, created, viewed, documents, truncated, limit } = (body ?? {}) as Raw;
  if (typeof agent !== 'string' || !Array.isArray(created) || !Array.isArray(viewed) || !Array.isArray(documents)) return null;
  return {
    agent,
    created: list(created).flatMap((raw) => parseImage(raw, true)),
    viewed: list(viewed).flatMap((raw) => parseImage(raw, false)),
    documents: list(documents).flatMap(parseDocument),
    truncated: truncated === true,
    limit: typeof limit === 'number' ? limit : 0,
  };
}

const store = conversationStore('gallery', parseGallery);
export const loadMissionGallery = store.load;

/** What the viewer shows of an image. `agent`: its name as displayed. */
export function galleryBlock(image: GalleryImage, agent: string): ChatMediaBlock {
  return image.media ?? toolImageBlock(image.tool, agent);
}

/** How many panels show each conversation. */
const watched = new Map<string, number>();

/** The gallery of a conversation, `null` while nobody read it, kept up to date for as long as it is shown. */
export function useMissionGallery(missionId: string | null): Read<MissionGallery> | null {
  useEffect(() => {
    if (missionId === null) return undefined;
    watched.set(missionId, (watched.get(missionId) ?? 0) + 1);
    return () => {
      const left = (watched.get(missionId) ?? 1) - 1;
      if (left > 0) watched.set(missionId, left);
      else watched.delete(missionId);
    };
  }, [missionId]);
  return store.use(missionId);
}

type ResultBlock = { type?: unknown; content?: unknown } | null;

/** A row of the conversation that may bring an image or a document. */
export function addsToGallery(type: string, payload: Raw): boolean {
  if (type === UI_DOCUMENT_EVENT || payload.type === 'media') return true;
  if (payload.type === 'result') return Array.isArray(payload.generated_media) && payload.generated_media.length > 0;
  if (payload.type !== 'user' || payload.parent_tool_use_id) return false;
  const content = (payload.message as { content?: unknown } | undefined)?.content;
  return Array.isArray(content) && content.some((block: ResultBlock) => block?.type === 'tool_result'
    && Array.isArray(block.content) && block.content.some((part: ResultBlock) => part?.type === 'image'));
}

/** An agent at work opens images in bursts: one read for all those of a second. */
const REFRESH_MS = 1_000;
const pending = new Set<string>();

/** Something joined or left the conversation: its gallery is read again, if a panel shows it. */
export function noteGalleryChange(missionId: string | null): void {
  if (missionId === null || pending.has(missionId) || !watched.has(missionId)) return;
  pending.add(missionId);
  setTimeout(() => {
    pending.delete(missionId);
    if (watched.has(missionId)) void store.load(missionId);
  }, REFRESH_MS);
}
