/** The recognizer's events (`include/tinyasr.h`) as the text a dictation shows. Read field by field: the module is not ours. */

export type Transcript = {
  /** Sentences that will not change any more, in order. */
  finals: string[];
  /** The sentence being said; null when this batch says nothing of it. */
  partial: string | null;
};

function textOf(words: unknown): string {
  if (!Array.isArray(words)) return '';
  let text = '';
  for (const word of words as unknown[]) {
    if (word === null || typeof word !== 'object') continue;
    const { text: said, join } = word as { text?: unknown; join?: unknown };
    if (typeof said !== 'string' || !said) continue;
    // `join`: written without a space before it.
    text += text && join !== true ? ` ${said}` : said;
  }
  // The recognizer ends a sentence it believes unfinished with an ellipsis:
  // nobody dictated it, and the next words follow in the same message.
  return text.replace(/\s*(?:\.{3}|…)$/, '');
}

export function transcriptOf(events: unknown): Transcript {
  const out: Transcript = { finals: [], partial: null };
  if (!Array.isArray(events)) return out;
  for (const event of events as unknown[]) {
    if (event === null || typeof event !== 'object') continue;
    const { type, words, open, tail } = event as { type?: unknown; words?: unknown; open?: unknown; tail?: unknown };
    if (type === 'commit') {
      const text = textOf(words);
      if (text) out.finals.push(text);
      // What was provisional is now in the sentence above.
      out.partial = null;
    } else if (type === 'partial') {
      out.partial = textOf([...(Array.isArray(open) ? open as unknown[] : []), ...(Array.isArray(tail) ? tail as unknown[] : [])]);
    }
  }
  return out;
}
