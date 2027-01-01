/**
 * The images an agent opened while it worked (a file it read, a screenshot),
 * and the ones of them it made. They sit whole in the stored tool results: the
 * thread only keeps where each one is, and the browser asks the daemon for
 * those it shows (`orchestrator/src/tool-images.ts`).
 *
 * Computed when the thread is drawn, from what it holds, like the packs of
 * `media-pack.ts`: live and after a reload the result is the same.
 */
import type { ChatMediaBlock } from './chat-media';
import { computerCommandOf } from './computer-card';
import { googleContentGone, type GoogleContentMark } from './google-content';
import { t } from './i18n';
import { SHOW_MEDIA } from './media-pack';
import { toolLabel } from './tool-label';

/** Set by the daemon on a `tool_result` whose image comes from a file created or changed during the turn. */
const PRODUCED_FIELD = 'timon_produced';

export type ToolImage = {
  /** The `user` event that holds it, then its two raw positions there, as the daemon's route takes them. */
  eventId: number;
  block: number;
  index: number;
  created: boolean;
  /** Same file and same mark: the same image, opened again. */
  mark: number;
  /** The file it was read from, when the call names one. */
  path?: string;
  /** The call it answers, which names it when no file does. */
  tool?: string;
  title?: string;
  google?: GoogleContentMark;
};

type Call = { name?: string; title?: string; filePath?: string };
type ResultBlock = { content?: unknown; [PRODUCED_FIELD]?: unknown };

/**
 * A few characters and the length tell two versions of a file apart. A number,
 * never a piece of the text: a slice would keep the whole image in memory.
 */
function markOf(data: string): number {
  let hash = data.length;
  for (let i = Math.max(0, data.length - 128); i < data.length; i += 1) hash = (Math.imul(hash, 31) + data.charCodeAt(i)) | 0;
  return hash;
}

/** The images of one `tool_result`, or undefined. The computer's screenshots have their own card. */
export function readToolImages(result: ResultBlock, at: { eventId: number | undefined; block: number }, call: Call, google: GoogleContentMark | null): ToolImage[] | undefined {
  const { eventId, block } = at;
  if (eventId === undefined || !Array.isArray(result.content) || computerCommandOf(call.name) !== null) return undefined;
  const images = result.content.flatMap((part: { type?: unknown; source?: { type?: unknown; data?: unknown } } | null, index): ToolImage[] => {
    const data = part?.type === 'image' && part.source?.type === 'base64' ? part.source.data : null;
    if (typeof data !== 'string') return [];
    return [{
      eventId, block, index,
      created: result[PRODUCED_FIELD] === true,
      mark: markOf(data),
      ...(call.filePath ? { path: call.filePath } : {}),
      ...(call.name ? { tool: call.name } : {}),
      ...(call.title ? { title: call.title } : {}),
      ...(google ? { google } : {}),
    }];
  });
  return images.length ? images : undefined;
}

/** What a screenshot of the browser is taken with, whichever server drives it. */
const BROWSER_SCREENSHOT = /(^|[_.:/])take_screenshot$/;

function imageName({ path, tool, title }: ToolImage): string {
  return path?.split(/[\\/]/).pop()
    || (BROWSER_SCREENSHOT.test(tool ?? '') ? t('chatMedia.browserScreenshot') : toolLabel(tool, title));
}

/** What the viewer shows of it. */
export function toolImageBlock(image: ToolImage, agent: string): ChatMediaBlock {
  return {
    file: `tool-images/${image.eventId}/${image.block}/${image.index}`,
    kind: 'image',
    mime: 'image/*',
    source: 'tool',
    caption: imageName(image),
    origin: t(image.created ? 'chatMedia.createdBy' : 'chatMedia.viewedBy', { agent }),
  };
}

type Bubble = {
  id: string;
  role: string;
  turn?: number;
  tools?: readonly { name?: string; input?: Record<string, unknown>; result?: { isError: boolean }; images?: readonly ToolImage[] }[];
};

export type TurnImages = { viewed: readonly ToolImage[]; created: readonly ToolImage[] };

export type ThreadImages = {
  /** The line of images of a turn, by the bubble that carries it: its last one. */
  lines: ReadonlyMap<string, TurnImages>;
  /** The bubbles of the turn in progress: what they viewed is on its line, not with their calls yet. */
  working: ReadonlySet<string>;
};

export const NO_THREAD_IMAGES: ThreadImages = { lines: new Map(), working: new Set() };

/** Windows writes a path with either slash and in any case. */
function samePath(path: string): string {
  return /^[a-z]:[\\/]/i.test(path) ? path.replace(/\\/g, '/').toLowerCase() : path;
}

function turnImages(bubbles: readonly Bubble[], working: boolean): TurnImages | null {
  const tools = bubbles.flatMap((bubble) => bubble.tools ?? []);
  const images = tools.flatMap((tool) => tool.images ?? []);
  if (!images.length) return null;
  const shown = new Set(tools.flatMap((tool) =>
    SHOW_MEDIA.test(tool.name ?? '') && !tool.result?.isError && typeof tool.input?.src === 'string' ? [samePath(tool.input.src)] : []));
  const seen = new Set<string>();
  const kept = images.filter((image) => {
    if (googleContentGone(image.google, Date.now())) return false;
    if (image.path === undefined) return true;
    const path = samePath(image.path);
    const key = `${image.mark} ${path}`;
    if ((image.created && shown.has(path)) || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const line = { viewed: working ? kept.filter((image) => !image.created) : [], created: kept.filter((image) => image.created) };
  return line.viewed.length || line.created.length ? line : null;
}

const same = (a: readonly ToolImage[], b: readonly ToolImage[]) => a.length === b.length && a.every((image, i) => image === b[i]);

/**
 * The images of every turn of `messages`. `working`: the agent's turn is open,
 * and is the last one unless the person wrote since. A line equal to the one in
 * `before` is that one, so its bubble is not drawn again.
 */
export function threadImages(messages: readonly Bubble[], working: boolean, before: ThreadImages = NO_THREAD_IMAGES): ThreadImages {
  if (!messages.some((m) => m.tools?.some((tool) => tool.images))) return NO_THREAD_IMAGES;
  const lines = new Map<string, TurnImages>();
  let turn: Bubble[] = [];
  const close = (live: boolean) => {
    const last = turn[turn.length - 1];
    const line = last && turnImages(turn, live);
    if (!line) return;
    const known = before.lines.get(last.id);
    lines.set(last.id, known && same(known.viewed, line.viewed) && same(known.created, line.created) ? known : line);
  };
  for (const m of messages) {
    if (m.role === 'user') {
      close(false);
      turn = [];
    } else if (m.role === 'agent' && m.turn !== undefined) {
      const last = turn[turn.length - 1];
      // Each page of the history counts its turns from 0: that one goes on with the turn the page before left open.
      if (last && m.turn !== last.turn && m.turn !== 0) {
        close(false);
        turn = [];
      }
      turn.push(m);
    }
  }
  close(working);
  return { lines, working: new Set(working ? turn.filter((m) => m.tools?.some((tool) => tool.images)).map((m) => m.id) : []) };
}
