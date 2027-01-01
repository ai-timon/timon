import assert from 'node:assert/strict';
import test from 'node:test';
import { act, createElement as h, createRef } from 'react';
import { mount, type Mounted } from '../test-support';
import { AnchorNav } from './anchor-nav';

const anchors = [{ id: 'a', label: 'One' }, { id: 'b', label: 'Two' }, { id: 'c', label: 'Three' }];
const tops: Record<string, number> = { a: 20, b: 420, c: 820 };

async function open(target?: string) {
  const scroller = createRef<HTMLDivElement>();
  const seen: string[] = [];
  let top = 0;
  const view = (to?: string) => h('div', null,
    h(AnchorNav, { label: 'Parts', anchors, scroller, target: to, onAnchorChange: (id) => seen.push(id) }),
    h('div', { ref: scroller }, anchors.map((a) => h('section', { key: a.id, id: a.id }))));
  const page = await mount(view());
  const body = scroller.current!;
  Object.defineProperties(body, {
    scrollHeight: { value: 1000 }, clientHeight: { value: 400 },
    scrollTop: { get: () => top, set: (v: number) => { top = Math.min(600, v); } },
  });
  for (const a of anchors) page.get('#' + a.id).getBoundingClientRect = () => ({ top: tops[a.id]! - top }) as DOMRect;
  if (target) await page.render(view(target));
  const scroll = (to: number, byReader = true) => act(async () => {
    if (byReader) body.dispatchEvent(new Event('wheel'));
    top = to; body.dispatchEvent(new Event('scroll'));
  });
  return { page, seen, scroll, view, at: () => top };
}
const lit = (page: Mounted) => page.get('[aria-current=location]').textContent;

test('the lit anchor follows the reading, down to the last part', async () => {
  const { page, seen, scroll } = await open();
  assert.equal(lit(page), 'One');
  await scroll(400);
  assert.equal(lit(page), 'Two');
  await scroll(600);
  assert.equal(lit(page), 'Three');
  assert.deepEqual(seen, ['b', 'c']);
  await page.unmount();
});

test('a click goes to its part and keeps it lit until the reader scrolls', async () => {
  const { page, scroll, at } = await open();
  await page.click(page.get('a[href="#c"]'));
  assert.equal(at(), 600);
  await scroll(450, false);
  assert.equal(lit(page), 'Three');
  await scroll(450);
  assert.equal(lit(page), 'Two');
  await page.click(page.get('a[href="#a"]'));
  assert.equal(at(), 0);
  await page.unmount();
});

test('a target opens its part, and mirroring the reading does not move the page', async () => {
  const { page, scroll, view, at } = await open('b');
  assert.equal(at(), 400);
  assert.equal(lit(page), 'Two');
  await scroll(100);
  await page.render(view('a'));
  assert.equal(at(), 100);
  await page.unmount();
});

test('opened on a body the host already scrolled, it stays there', async () => {
  const { page, scroll, view, at } = await open();
  await scroll(100);
  await page.render(view('b'));
  assert.equal(at(), 100);
  assert.equal(lit(page), 'One');
  await page.unmount();
});
