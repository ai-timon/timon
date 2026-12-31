/** The viewer of the media an agent showed, as a person uses it. */
import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { act, createElement as h, useState } from 'react';

import { mount, type Mounted } from '@/components/kit/test-support';
import type { ChatMediaBlock } from '@/lib/chat-media';
import { ChatMediaViewer } from './media-viewer';

const image = (n: number, caption?: string): ChatMediaBlock => ({
  file: `aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeee${n}.png`, kind: 'image', mime: 'image/png', source: 'file', ...(caption ? { caption } : {}),
});
const video: ChatMediaBlock = { file: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee.mp4', kind: 'video', mime: 'video/mp4', source: 'file', caption: 'Tour' };
const FOUR = [image(0, 'Home page'), image(1, 'Blue vase'), image(2, 'Cart'), image(3, 'Lamp')];

function Host({ items, start }: { items: readonly ChatMediaBlock[]; start?: number }) {
  const [open, setOpen] = useState(false);
  return h('div', null,
    h('button', { id: 'opener', type: 'button', onClick: () => setOpen(true) }, 'Open'),
    h(ChatMediaViewer, { open, onClose: () => setOpen(false), items, start, missionId: 'm-1' }));
}

async function openViewer(t: TestContext, items: readonly ChatMediaBlock[], start?: number) {
  const page = await mount(h(Host, { items, start }));
  t.after(() => page.unmount());
  page.get('#opener').focus();
  await page.click(page.get('#opener'));
  return { page, ...hands(page) };
}

function hands(page: Mounted) {
  const { document } = page;
  const win = document.defaultView!;
  const stage = () => page.get('[data-media-stage]');
  /** The image on screen, its neighbours being inert. */
  const shown = () => page.get<HTMLImageElement>('[data-media-stage] [style*="left"]:not([inert]) img');
  const title = () => page.get('dialog h2').textContent;
  const buttons = (name: string) => Array.from(document.querySelectorAll<HTMLButtonElement>(`dialog button[aria-label="${name}"]`));
  const settle = (type: 'load' | 'error') => act(async () => { shown().dispatchEvent(new win.Event(type)); });
  const zoomOf = () => /scale\(([\d.]+)\)/.exec(shown().style.transform)?.[1];
  /** Loads the image on screen, 400 x 200 on a 400 x 400 stage: jsdom lays nothing out. */
  const load = async () => {
    await settle('load');
    for (const [node, name, value] of [[shown(), 'offsetWidth', 400], [shown(), 'offsetHeight', 200], [stage(), 'clientWidth', 400], [stage(), 'clientHeight', 400]] as const) {
      Object.defineProperty(node, name, { value, configurable: true });
    }
  };
  const pointer = (type: string, x: number, y = 0, id = 1, kind = 'touch') => act(async () => {
    const event = new win.MouseEvent(type, { bubbles: true, cancelable: true, button: 0, clientX: x, clientY: y });
    Object.defineProperties(event, { pointerId: { value: id }, pointerType: { value: kind } });
    stage().dispatchEvent(event);
  });
  const drag = async (dx: number, kind = 'touch') => {
    await pointer('pointerdown', 0, 0, 1, kind);
    await pointer('pointermove', dx, 0, 1, kind);
    await pointer('pointerup', dx, 0, 1, kind);
  };
  return { stage, shown, title, buttons, settle, zoomOf, load, pointer, drag };
}

test('one image has no arrows, no position and no thumbnails; Escape gives the focus back', async (t) => {
  const { page, stage, title, buttons, drag } = await openViewer(t, [image(0, 'Home page')]);
  assert.equal(title(), 'Home page');
  assert.equal(page.document.activeElement, stage(), 'the keys work at once');
  assert.deepEqual([buttons('Next').length, buttons('Previous').length], [0, 0]);
  assert.doesNotMatch(page.get('dialog').textContent ?? '', /1 of 1/);
  await page.key('ArrowRight');
  await drag(-200);
  assert.equal(title(), 'Home page');

  await page.key('Escape');
  assert.equal(page.document.querySelectorAll('dialog').length, 0);
  assert.equal(page.document.activeElement?.id, 'opener');
});

test('the arrows, the buttons, the thumbnails and a swipe change the image, and stop at both ends', async (t) => {
  const { page, stage, title, buttons, drag } = await openViewer(t, FOUR, 1);
  assert.equal(title(), 'Blue vase');
  assert.match(page.get('dialog').textContent ?? '', /2 of 4/);
  await page.key('ArrowLeft');
  await page.key('ArrowLeft');
  assert.equal(title(), 'Home page');
  assert.equal(buttons('Previous')[0]!.getAttribute('aria-disabled'), 'true');
  await page.click(buttons('Next')[0]!);
  assert.equal(title(), 'Blue vase');
  await drag(-120);
  assert.equal(title(), 'Cart');
  await drag(120);
  assert.equal(title(), 'Blue vase');
  await drag(-120, 'mouse');
  assert.equal(title(), 'Blue vase', 'a mouse does not swipe');
  await page.click(page.get('button[aria-label="Lamp, 4 of 4"]'));
  assert.equal(title(), 'Lamp');
  assert.equal(page.get('button[aria-current]').getAttribute('aria-label'), 'Lamp, 4 of 4');
  await page.key('ArrowRight');
  assert.equal(title(), 'Lamp');

  buttons('Previous')[0]!.focus();
  for (let i = 0; i < 3; i += 1) await page.click(buttons('Previous')[0]!);
  assert.equal(title(), 'Home page');
  assert.equal(page.document.activeElement, stage(), 'the arrow that has nowhere to go gives the focus back');
});

test('only the image on screen and its neighbours load in full', async (t) => {
  const { page } = await openViewer(t, FOUR, 0);
  const full = () => Array.from(page.document.querySelectorAll('[data-media-stage] img'), (img) => img.getAttribute('alt'));
  assert.deepEqual(full(), ['Home page', 'Blue vase']);
  await page.key('ArrowRight');
  await page.key('ArrowRight');
  assert.deepEqual(full(), ['Blue vase', 'Cart', 'Lamp']);
});

test('zooming waits for the image, then goes by button and by key, and back to fit', async (t) => {
  const { page, buttons, zoomOf, load } = await openViewer(t, [image(0)]);
  await page.key('+');
  assert.equal(zoomOf(), '1');
  await load();
  await page.click(buttons('Zoom in')[0]!);
  assert.equal(zoomOf(), '1.5');
  assert.equal(page.get('output').textContent, '150%');
  await page.key('=');
  assert.equal(zoomOf(), '2.25');
  await page.key('-');
  assert.equal(zoomOf(), '1.5');
  await page.key('+', { ctrlKey: true });
  assert.equal(zoomOf(), '1.5', 'the browser keeps its own zoom');
  await page.click(buttons('Fit to window')[0]!);
  assert.equal(zoomOf(), '1');
});

test('the wheel zooms and never scrolls the page', async (t) => {
  const { page, stage, zoomOf, load } = await openViewer(t, [image(0)]);
  await load();
  const event = new page.document.defaultView!.WheelEvent('wheel', { deltaY: -100, bubbles: true, cancelable: true });
  await act(async () => { stage().dispatchEvent(event); });
  assert.ok(Number(zoomOf()) > 1);
  assert.ok(event.defaultPrevented);
});

test('a zoomed image moves under the keys, the mouse and the finger instead of changing', async (t) => {
  const { page, shown, title, buttons, load, zoomOf, drag } = await openViewer(t, FOUR, 1);
  await load();
  await page.key('+');
  await page.key('+');
  await page.key('ArrowRight');
  assert.equal(title(), 'Blue vase');
  assert.match(shown().style.transform, /translate\(-80px, 0px\)/);
  await drag(50, 'mouse');
  assert.match(shown().style.transform, /translate\(-30px, 0px\)/);
  await drag(-300);
  assert.equal(title(), 'Blue vase');
  assert.match(shown().style.transform, /translate\(-250px, 0px\)/, 'held at its edge');

  await page.click(buttons('Next')[0]!);
  assert.equal(title(), 'Cart');
  assert.equal(zoomOf(), '1');
  await page.key('ArrowLeft');
  assert.equal(title(), 'Blue vase');
  assert.equal(zoomOf(), '1', 'back at the fitted size');
});

test('two fingers zoom, and the one that stays moves the image', async (t) => {
  const { shown, title, load, pointer, zoomOf } = await openViewer(t, FOUR);
  await load();
  await pointer('pointerdown', -50, 0, 1);
  await pointer('pointerdown', 50, 0, 2);
  await pointer('pointermove', 150, 0, 2);
  assert.equal(zoomOf(), '2');
  await pointer('pointerup', 150, 0, 2);
  await pointer('pointermove', -150, 0, 1);
  await pointer('pointerup', -150, 0, 1);
  assert.equal(title(), 'Home page');
  assert.match(shown().style.transform, /translate\(-50px, 0px\) scale\(2\)/, '50 with the pinch, then -100 with the finger left');
});

test('a file that does not load says so, can be tried again, and lets the person go on', async (t) => {
  const { page, stage, title, buttons, settle, shown } = await openViewer(t, FOUR);
  await settle('error');
  assert.match(stage().textContent ?? '', /File not available.*may have been deleted/);
  assert.equal(page.document.querySelectorAll('a[download]').length, 0);
  assert.equal(buttons('Zoom in')[0]!.getAttribute('aria-disabled'), 'true');
  await page.key('ArrowRight');
  assert.equal(title(), 'Blue vase');
  await page.key('ArrowLeft');
  const retry = Array.from(page.document.querySelectorAll<HTMLButtonElement>('[data-media-stage] button')).find((b) => b.textContent === 'Retry')!;
  retry.focus();
  await page.click(retry);
  assert.equal(shown().alt, 'Home page');
  assert.equal(page.document.activeElement, stage(), 'the keys still work');
});

test('a video plays without zoom, and stops when the person moves on', async (t) => {
  const { page, stage } = await openViewer(t, [video, image(1, 'Blue vase')]);
  let paused = 0;
  const player = page.get<HTMLVideoElement>('dialog video');
  player.pause = () => { paused += 1; };
  assert.ok(player.controls);
  assert.ok(page.get('output').parentElement!.classList.contains('invisible'));
  await page.key('ArrowRight');
  assert.equal(paused, 1);
  assert.equal(page.document.activeElement, stage());
});

test('download asks for the file of the image on screen', async (t) => {
  const { page } = await openViewer(t, FOUR);
  await page.key('ArrowRight');
  const link = page.get<HTMLAnchorElement>('a[download]');
  assert.equal(link.getAttribute('href'), `/api/ui/missions/m-1/media/${FOUR[1]!.file}?download=1`);
  assert.equal(link.getAttribute('aria-label'), 'Download');

  const press = new page.document.defaultView!.MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 0 });
  await act(async () => { link.dispatchEvent(press); });
  assert.ok(press.defaultPrevented, 'a click on it leaves the focus, and the keys, on the image');
});
