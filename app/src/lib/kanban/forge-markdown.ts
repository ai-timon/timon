/** The markdown of a text written on the forge, as safe HTML: anyone may have written it. */
import { Marked, type Tokens } from 'marked';
import { escapeHtml, sanitizeMarkdownHtml } from '@/lib/markdown';

/** The tags that set their text apart on screen: dropped alone, they would run two cells or paragraphs together. */
const BLOCK_TAG = new RegExp(
  '</?(?:address|article|aside|blockquote|br|caption|center|dd|details|div|dl|dt|figcaption|figure|footer|h[1-6]|header|hr'
  + '|li|main|nav|ol|p|pre|section|summary|table|tbody|td|tfoot|th|thead|tr|ul)(?=[\\s/>])[^>]*>',
  'gi',
);

/** What is left of a piece of raw HTML: its text, without a tag or a comment, its entities as written. */
export function htmlText(html: string): string {
  return html
    .replace(/<!--[\s\S]*?(?:-->|$)/g, '')
    .replace(BLOCK_TAG, ' ')
    .replace(/<\/?[A-Za-z][^>]*>/g, '');
}

/**
 * Escaped, except that an entity the author wrote stays that entity: escaped
 * again, `&amp;` would read `&amp;` on screen. Only an ampersand is given
 * back, so `&lt;` stays text and can never open a tag.
 */
function escapeHtmlText(text: string): string {
  return escapeHtml(text).replace(/&amp;(?=(?:#\d+|#x[\da-f]+|[a-z][\da-z]*);)/gi, '&');
}

// A markdown engine of its own: a text from the forge keeps no raw HTML (its
// tags and comments are dropped, their text kept, escaped: GitHub's bots
// write `<sub>` and `<br/>`), and only an http(s) link stays a link, opened
// apart from the app.
const forgeMarked = new Marked({ gfm: true, breaks: false });
forgeMarked.use({
  renderer: {
    html({ text }: Tokens.HTML | Tokens.Tag): string {
      return escapeHtmlText(htmlText(text));
    },
    link(this: { parser: { parseInline: (tokens: Tokens.Link['tokens']) => string } }, token: Tokens.Link): string {
      const label = this.parser.parseInline(token.tokens);
      if (!/^https?:\/\//i.test(token.href)) return label;
      // `target` and `rel` are set after the sanitizer, which drops the first.
      return `<a href="${escapeHtml(token.href)}">${label}</a>`;
    },
  },
});

/** A text written on the forge, as safe HTML. */
export function forgeMarkdownHtml(md: string): string {
  if (!md.trim()) return '';
  const raw = forgeMarked.parse(md, { async: false }) as string;
  return sanitizeMarkdownHtml(raw, { linksApart: true });
}
