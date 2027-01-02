/**
 * What an agent did in a turn, as the judge reads it: its words, the calls it made
 * and what the tools answered. Kept in memory while the turn runs, and bounded.
 */
const ESC = String.fromCharCode(27);
/** Colours and cursor moves of a terminal: a model never quotes them back. */
const ANSI = new RegExp(`${ESC}\\[[0-9;?]*[ -/]*[@-~]`, 'g');

const WORDS_MAX = 4_000;
const CALL_MAX = 600;
/** The verdict of a test run is at its end: that is the part kept. */
const OUTPUT_HEAD = 600;
const OUTPUT_TAIL = 3_400;
const TURN_MAX = 60_000;

type Entry = { kind: 'agent' | 'call' | 'output'; text: string };

export type Turn = {
  entries: Entry[];
  size: number;
  /** The agent did something since the turn opened. */
  active: boolean;
  /** What the turn ended on, when it ended on an error. */
  error: string | null;
};

export const newTurn = (): Turn => ({ entries: [], size: 0, active: false, error: null });

const record = (value: unknown): Record<string, unknown> | null =>
  (typeof value === 'object' && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : null);

const clean = (text: string): string => text.replace(ANSI, '').replace(/\r\n?/g, '\n').trim();

function ends(text: string, head: number, tail: number): string {
  return text.length <= head + tail ? text : `${text.slice(0, head)}\n[… ${text.length - head - tail} characters left out …]\n${text.slice(-tail)}`;
}

function textOf(content: unknown): string {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  return content.map(record).flatMap((block) => (block?.type === 'text' && typeof block.text === 'string' ? [block.text] : [])).join('\n');
}

/** The words of a `user` row: a message, whoever sent it. A tool's answer has none. */
export const userText = (payload: unknown): string => textOf(record(record(payload)?.message)?.content);

function add(turn: Turn, kind: Entry['kind'], text: string): void {
  if (!text) return;
  turn.entries.push({ kind, text });
  turn.size += text.length;
  // The end of a turn is where its proof is.
  while (turn.size > TURN_MAX && turn.entries.length > 1) turn.size -= turn.entries.shift()!.text.length;
}

/** Takes in a row of the transcript. */
export function note(turn: Turn, type: string, payload: unknown): void {
  const row = record(payload);
  if (type === 'result') {
    const failed = row?.is_error === true || (typeof row?.subtype === 'string' && row.subtype.startsWith('error'));
    const words = [row?.error, row?.result].find((value): value is string => typeof value === 'string' && value.trim() !== '');
    turn.error = failed ? clean(words ?? 'the turn ended on an error').slice(0, 300) : null;
    return;
  }
  if (type !== 'assistant' && type !== 'user') return;
  const content = record(row?.message)?.content;
  if (type === 'assistant') {
    turn.active = true;
    add(turn, 'agent', ends(clean(textOf(content)), 0, WORDS_MAX));
  }
  if (!Array.isArray(content)) return;
  for (const block of content.map(record)) {
    if (type === 'assistant' && block?.type === 'tool_use') {
      add(turn, 'call', `${String(block.name ?? 'tool')} ${JSON.stringify(block.input ?? {})}`.slice(0, CALL_MAX));
    } else if (type === 'user' && block?.type === 'tool_result') {
      const text = typeof block.content === 'string' ? block.content : textOf(block.content) || JSON.stringify(block.content ?? '');
      add(turn, 'output', ends(clean(text), OUTPUT_HEAD, OUTPUT_TAIL));
    }
  }
}

/** One turn out of two: a message that could not go out gives back what it had set aside. */
export function joined(before: Turn, after: Turn): Turn {
  const turn: Turn = { ...newTurn(), active: before.active || after.active, error: after.error ?? before.error };
  for (const { kind, text } of [...before.entries, ...after.entries]) add(turn, kind, text);
  return turn;
}

const TITLES = { agent: 'AGENT SAYS', call: 'TOOL CALL', output: 'TOOL OUTPUT' } as const;

export const transcriptOf = (turn: Turn): string => turn.entries.map(({ kind, text }) => `### ${TITLES[kind]}\n${text}`).join('\n\n');

const spaced = (text: string): string => text.replace(/\s+/g, ' ').trim();

/**
 * Is `quote` in what a tool answered this turn? Spaces and line breaks aside, it must
 * be there word for word. A few letters are in any output, so a short quote must be a
 * whole line.
 */
export function proven(turn: Turn, quote: string | null | undefined): boolean {
  const wanted = spaced(clean(quote ?? ''));
  if (!wanted) return false;
  const outputs = turn.entries.filter(({ kind }) => kind === 'output').map(({ text }) => text);
  return wanted.length >= 8
    ? outputs.some((text) => spaced(text).includes(wanted))
    : outputs.some((text) => text.split('\n').some((line) => spaced(line) === wanted));
}
