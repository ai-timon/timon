/**
 * Which media of a conversation are browsed together: those an agent showed
 * one after the other in a turn.
 *
 * An agent often shows its images one `chat_show_media` call at a time, and
 * each call lands in the thread between two images. Here those calls join the
 * pack they were cutting, under it. Anything else closes the pack: words,
 * another call, a card, a message.
 *
 * Computed when the thread is drawn, from what it holds: live and after a
 * reload the result is the same, and a plugin that draws the media itself
 * gets the thread as it came.
 */
import type { ChatMediaBlock } from './chat-media';
import { mergeThinking } from './thinking';

type Bubble = {
  role: string;
  content: string;
  text?: readonly string[];
  thinking?: string;
  tools?: readonly { name?: string }[];
  media?: readonly ChatMediaBlock[];
  turn?: number;
  endsTurn?: boolean;
};

/** Every form a backend writes the call in: `mcp__timon__chat_show_media`, `timon/chat_show_media`, `timon_chat_show_media`. */
export const SHOW_MEDIA = /(^|[_.:/])chat_show_media$/;

/** Its reasoning does not count as words: many agents think before every call. */
function onlyShowsMedia(m: Bubble): boolean {
  return m.role === 'agent' && !m.content.trim() && !m.text?.length && !m.media?.length
    && !!m.tools?.length && m.tools.every((tool) => SHOW_MEDIA.test(tool.name ?? ''));
}

/**
 * Where to draw the thread from so that no pack is cut: the first media of the
 * pack that `from` falls in, `from` itself anywhere else.
 */
export function packStart(messages: readonly Bubble[], from: number): number {
  const turn = messages[from]?.turn;
  const inRow = (m: Bubble | undefined) => m?.role === 'agent' && m.turn === turn && (!!m.media?.length || onlyShowsMedia(m));
  let next = from;
  while (inRow(messages[next]) && !messages[next]?.media?.length) next += 1;
  // Calls that no media follows are not part of the pack before them.
  if (!inRow(messages[next])) return from;
  let start = from;
  for (let i = from - 1; inRow(messages[i]); i -= 1) if (messages[i]?.media?.length) start = i;
  return start;
}

/** `messages` with the media shown in a row gathered in the bubble of the first; those before `from` are left alone. */
export function packShownMedia<M extends Bubble>(messages: readonly M[], from = 0): M[] {
  const out = messages.slice(0, from);
  /** Where the pack that can still grow is, -1 when there is none. */
  let at = -1;
  for (const m of messages.slice(from)) {
    const pack = out[at];
    const follows = pack !== undefined && m.role === 'agent' && m.turn === pack.turn;
    if (follows && m.media?.length) {
      const calls = out.splice(at + 1);
      const tools = [pack, ...calls].flatMap((bubble) => bubble.tools ?? []);
      out[at] = {
        ...pack,
        media: [...(pack.media ?? []), ...m.media],
        ...(tools.length ? { tools } : {}),
        ...(m.endsTurn ? { endsTurn: true } : {}),
        thinking: calls.reduce((all, call) => mergeThinking(all, call.thinking ?? ''), pack.thinking),
      };
      continue;
    }
    out.push(m);
    if (m.role === 'agent' && m.media?.length) at = out.length - 1;
    else if (!follows || !onlyShowsMedia(m)) at = -1;
  }
  return out;
}
