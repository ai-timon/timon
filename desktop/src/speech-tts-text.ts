/**
 * Prepares an answer to be said: what is written for the eye is dropped, and
 * the text is cut into pieces the engine synthesizes one after another, so
 * the first one is heard while the next is computed.
 */

/** One piece of an answer; `pauseMs` is the silence that follows it. */
export type SpokenPiece = { text: string; pauseMs: number };

/** Upper bound of a piece: a cut answer wastes at most one, and its audio stays small. */
export const MAX_PIECE_CHARS = 200;
/** A sentence shorter than this is said with the next: alone, a voice model says it badly. */
const MIN_PIECE_CHARS = 8;
/** The first sentence is cut at a comma when it is longer than this, so that it starts sooner. */
const FIRST_PIECE_CHARS = 45;
const FIRST_CLAUSE_MIN_CHARS = 14;

const SENTENCE_PAUSE_MS = 260;
const CLAUSE_PAUSE_MS = 110;

/** Written forms whose full stop does not end a sentence. */
const ABBREVIATIONS = new Set(['m', 'mm', 'mr', 'mrs', 'ms', 'dr', 'st', 'etc', 'ex', 'vs', 'cf', 'p', 'no', 'art', 'env', 'min', 'max']);

/** Markdown, links, pictographs and control characters: none of them is a word. */
export function spokenText(text: string): string {
  return text
    .normalize('NFC')
    .replace(/```[\s\S]*?(```|$)/g, ' ')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/^\s{0,3}(#{1,6}|[-*+>](?!\s*\d+(?:[.,]\d+)?\s))\s+/gm, '')
    // The numbers of a list are not said; a number alone at the start ("12. Shall I…") is the answer itself.
    .replace(/(?:^\s{0,3}\d+[.)]\s+.*(?:\r?\n|$)){2,}/gm, (list) => list.replace(/^\s{0,3}\d+[.)]\s+/gm, ''))
    .replace(/[*_`~#|<>\\]+/g, ' ')
    .replace(/[\p{Extended_Pictographic}\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufe0f\ufeff]/gu, '')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u00ab\u00bb\u201c\u201d\u201e]/g, ' ')
    .replace(/\s*[\u2013\u2014]\s*/g, ', ')
    .replace(/…/g, '...')
    // A line break ends what came before it, as a full stop would.
    .replace(/([^\s.!?:;,])[ \t]*[\r\n]+/g, '$1. ')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ')
    .replace(/\s+([,.])/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

function sentences(text: string): string[] {
  const out: string[] = [];
  let from = 0;
  // A mark followed by a space ("3.5" and "v1.2" have none), or a full-width one.
  for (const mark of text.matchAll(/[.!?]+["')\]]*(?=\s)|[。！？]+/g)) {
    const end = mark.index + mark[0].length;
    const before = /([\p{L}\p{N}]+)$/u.exec(text.slice(from, mark.index))?.[1] ?? '';
    // "M. Dupont", "p. 3", an initial: the sentence goes on.
    if (mark[0] === '.' && (ABBREVIATIONS.has(before.toLowerCase()) || /^\p{Lu}$/u.test(before))) continue;
    out.push(text.slice(from, end).trim());
    from = end;
  }
  out.push(text.slice(from).trim());
  return out.filter(Boolean);
}

/** Cuts a sentence over the bound at its last comma or space, never inside a word when it has one. */
function bounded(sentence: string): string[] {
  const out: string[] = [];
  let rest = sentence;
  while (rest.length > MAX_PIECE_CHARS) {
    const head = rest.slice(0, MAX_PIECE_CHARS);
    const comma = Math.max(...[', ', '; ', ': ', '、', '，'].map((mark) => head.lastIndexOf(mark)));
    let at = comma > MAX_PIECE_CHARS / 3 ? comma + 1 : head.lastIndexOf(' ');
    if (at <= 0) {
      // No space at all: cut between two characters, never inside a surrogate pair.
      const code = head.charCodeAt(MAX_PIECE_CHARS - 1);
      at = code >= 0xd800 && code <= 0xdbff ? MAX_PIECE_CHARS - 1 : MAX_PIECE_CHARS;
    }
    out.push(rest.slice(0, at).trim());
    rest = rest.slice(at).trim();
  }
  if (rest) out.push(rest);
  return out;
}

/** The pieces of `text`, in order; empty when it holds nothing to say. */
export function spokenPieces(text: string): SpokenPiece[] {
  const pieces: SpokenPiece[] = [];
  let short = '';
  const whole = sentences(spokenText(text));
  whole.forEach((sentence, index) => {
    const joined = short ? `${short} ${sentence}` : sentence;
    if (joined.length < MIN_PIECE_CHARS && index < whole.length - 1) { short = joined; return; }
    short = '';
    const parts = bounded(joined);
    const first = parts[0];
    if (pieces.length === 0 && first && first.length > FIRST_PIECE_CHARS) {
      const clause = [...first.matchAll(/[,;:](?=\s)/g)].map((mark) => mark.index + 1).find((at) => at >= FIRST_CLAUSE_MIN_CHARS);
      // What stays after the cut must be worth a piece of its own.
      if (clause && first.length - clause >= FIRST_CLAUSE_MIN_CHARS) parts.splice(0, 1, first.slice(0, clause), first.slice(clause).trim());
    }
    parts.forEach((part, i) => pieces.push({ text: part, pauseMs: i === parts.length - 1 ? SENTENCE_PAUSE_MS : CLAUSE_PAUSE_MS }));
  });
  const speakable = pieces.filter((piece) => /[\p{L}\p{N}]/u.test(piece.text));
  const last = speakable.at(-1);
  if (last) last.pauseMs = 0;
  return speakable;
}
