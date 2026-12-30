/**
 * Text put into a field at its selection, as typing or a paste would: it
 * replaces what is selected, or goes in at the caret, and the caret ends up
 * right after it. The selection is brought within the text first: a field
 * that changed since it was read may report a range past its end.
 */
export function spliceText(value: string, start: number, end: number, text: string): { value: string; caret: number } {
  const from = Math.max(0, Math.min(start, end, value.length));
  const to = Math.max(from, Math.min(Math.max(start, end), value.length));
  return { value: value.slice(0, from) + text + value.slice(to), caret: from + text.length };
}

/**
 * Text as a textarea holds it: its value only knows `\n`, so a clipboard's
 * `\r\n` or `\r` would put every offset computed on the raw text off by one
 * per line.
 */
export function asFieldText(text: string): string {
  return text.replace(/\r\n?/g, '\n');
}

/**
 * Plain text as markup for `execCommand('insertHTML')`, so a field gets it
 * back character for character: `<b>` stays `<b>`, `&amp;` stays `&amp;`.
 */
export function asInsertMarkup(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
