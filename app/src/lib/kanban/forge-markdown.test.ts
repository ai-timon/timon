/** The raw HTML of a text written on the forge: its words, readable and never active. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { forgeMarkdownHtml } from './forge-markdown';

/** The rendered text as it reads on screen, white space collapsed. */
function shown(md: string): string {
  const body = new JSDOM(`<div>${forgeMarkdownHtml(md)}</div>`).window.document.body;
  return (body.textContent ?? '').replace(/\s+/g, ' ').trim();
}

/** The names of the elements the text creates. */
function elements(md: string): string[] {
  const holder = new JSDOM(`<div>${forgeMarkdownHtml(md)}</div>`).window.document.querySelector('div')!;
  return Array.from(holder.querySelectorAll('*'), (el) => el.tagName.toLowerCase());
}

test('an entity in a block of raw HTML is escaped once', () => {
  const html = forgeMarkdownHtml('<p>A &amp; B &lt; C</p>');
  assert.match(html, /A &amp; B &lt; C/);
  assert.doesNotMatch(html, /&amp;(?:amp|lt);/);
  assert.equal(shown('<p>&quot;a&quot; &#39;b&#39; &#x27;c&#X27; &apos;d&apos; e&nbsp;f &#8212; &mdash; &copy;</p>'), '"a" \'b\' \'c\' \'d\' e f \u2014 \u2014 \u00a9');
});

test('a bare ampersand in raw HTML stays an ampersand', () => {
  assert.equal(shown('<p>R&D, a && b, ?q=1&x=2, &; &#; &#xZZ;</p>'), 'R&D, a && b, ?q=1&x=2, &; &#; &#xZZ;');
});

test('an entity escaped twice by its author is decoded once', () => {
  const md = '<p>&amp;lt;script&amp;gt; &amp;amp;lt;</p>';
  assert.match(forgeMarkdownHtml(md), /&amp;lt;script&amp;gt; &amp;amp;lt;/);
  assert.equal(shown(md), '&lt;script&gt; &amp;lt;');
});

test('raw HTML never becomes an element, written plainly, as entities or in pieces', () => {
  for (const md of [
    '<script>alert(1)</script>',
    '<img src=x onerror=alert(1)>',
    '<div><script>alert(1)</script><img src=x onerror=alert(1)></div>',
    '<p>&lt;script&gt;alert(1)&lt;/script&gt; &lt;img src=x onerror=alert(1)&gt;</p>',
    '<p>&#60;img src=x onerror=alert(1)&#62; &#x3c;script&#x3e;alert(1)&#x3C;/script&#x3E;</p>',
    '<div><<!-- -->script>alert(1)<<!-- -->/script></div>',
    '<div><scr<b>ipt>alert(1)</scr</b>ipt></div>',
    '<div><img src=x onerror=alert(1)',
  ]) {
    assert.deepEqual(elements(md).filter((name) => name !== 'p'), [], md);
  }
  // Written as entities, a tag is text to read.
  assert.equal(shown('<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>'), '<script>alert(1)</script>');
});

test('cells and blocks of raw HTML do not run together', () => {
  assert.equal(shown('<table><tr><td>Alpha</td><td>Beta</td></tr><tr><th>Gamma</th><td>Delta</td></tr></table>'), 'Alpha Beta Gamma Delta');
  assert.equal(shown('<p>First</p><p>Second</p>'), 'First Second');
  assert.equal(shown('<details><summary>Info</summary><p>Line 1</p><p>Line 2</p></details>'), 'Info Line 1 Line 2');
  assert.equal(shown('<div class="a"><h2>Title</h2><ul><li>One</li><li>Two</li></ul>end<br>of<hr/>it</div>'), 'Title One Two end of it');
});

test('inline tags leave the word they cut whole', () => {
  assert.equal(shown('<p><b>he</b>llo <code>foo</code>, <picture>x</picture>y</p>'), 'hello foo, xy');
  assert.equal(shown('<b>he</b>llo &amp; <i>bye</i>'), 'hello & bye');
});
