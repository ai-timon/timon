/** The media of a bubble as a person uses them: a card for one, a pack for several. */
import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { act, createElement as h } from 'react';

import { mount } from '@/components/kit/test-support';
import { chatMediaUrl, type ChatMediaBlock } from '@/lib/chat-media';
import { register, resetSlotsForTests } from '@/lib/plugin-host/slots';
import { ChatMediaCard, ChatMediaList, useChatMedia } from './media-block';

const image = (n: number, caption: string, more: Partial<ChatMediaBlock> = {}): ChatMediaBlock =>
  ({ file: `aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeee${n}.png`, kind: 'image', mime: 'image/png', source: 'file', caption, ...more });
const video: ChatMediaBlock = { file: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee.mp4', kind: 'video', mime: 'video/mp4', source: 'file', caption: 'Tour' };
const FOUR = [image(0, 'Home page'), image(1, 'Blue vase'), image(2, 'Cart'), image(3, 'Lamp')];

async function show(t: TestContext, blocks: readonly ChatMediaBlock[], card = ChatMediaCard) {
  resetSlotsForTests();
  register({ slot: 'chat.media', pluginId: '@timon/missions', fallback: true }, ChatMediaCard);
  if (card !== ChatMediaCard) register({ slot: 'chat.media', pluginId: 'acme-media' }, card);
  const list = (items: readonly ChatMediaBlock[]) => h(ChatMediaList, { blocks: items, missionId: 'm-1' });
  const page = await mount(list(blocks));
  t.after(() => page.unmount());
  const { document } = page;
  const win = document.defaultView!;
  const stage = () => page.get('[data-media-pack] > div');
  const pointer = (type: string, x: number, y = 0, kind = 'touch') => act(async () => {
    const event = new win.MouseEvent(type, { bubbles: true, cancelable: true, button: 0, clientX: x, clientY: y });
    Object.defineProperties(event, { pointerId: { value: 1 }, pointerType: { value: kind }, isPrimary: { value: true } });
    stage().dispatchEvent(event);
  });
  return {
    page,
    stage,
    pointer,
    grow: (items: readonly ChatMediaBlock[]) => page.render(list(items)),
    button: (name: string) => page.get<HTMLButtonElement>(`[data-media-pack] button[aria-label="${name}"]`),
    /** What the pack says it shows. */
    said: () => page.get('[data-media-pack] [aria-live]').textContent,
    loaded: () => Array.from(document.querySelectorAll('[data-media-pack] img, [data-media-pack] video'), (el) => el.getAttribute('src')),
    fire: (selector: string, type: string) => act(async () => {
      page.get(selector).dispatchEvent(new win.Event(type));
      await new Promise((done) => setTimeout(done, 0));
    }),
    swipe: async (dx: number, dy = 0, kind = 'touch') => {
      await pointer('pointerdown', 0, 0, kind);
      await pointer('pointermove', dx, dy, kind);
      await pointer('pointerup', dx, dy, kind);
    },
  };
}

test('one media keeps its card, and its viewer', async (t) => {
  const { page } = await show(t, [FOUR[0]!]);
  assert.equal(page.document.querySelectorAll('[data-media-pack]').length, 0);
  await page.click(page.get('figure .chat-media-frame'));
  assert.equal(page.get('dialog h2').textContent, 'Home page');
});

test('buttons, arrow keys and a swipe browse the pack, and stop at both ends', async (t) => {
  const { page, button, said, swipe } = await show(t, FOUR);
  assert.equal(said(), 'Home page, 1 of 4');
  assert.equal(button('Previous').getAttribute('aria-disabled'), 'true');
  await page.click(button('Next'));
  assert.equal(said(), 'Blue vase, 2 of 4');
  button('Next').focus();
  await page.key('ArrowRight');
  await page.key('ArrowRight');
  await page.key('ArrowRight');
  assert.equal(said(), 'Lamp, 4 of 4');
  assert.equal(page.document.activeElement, button('Next'), 'the keys keep working at the end');
  await page.key('ArrowLeft', { altKey: true });
  assert.equal(said(), 'Lamp, 4 of 4', 'the browser keeps its history keys');
  await swipe(120);
  assert.equal(said(), 'Cart, 3 of 4');
  await swipe(-120);
  assert.equal(said(), 'Lamp, 4 of 4');
  await swipe(120, 0, 'mouse');
  assert.equal(said(), 'Lamp, 4 of 4', 'a mouse does not swipe');
});

test('a sideways move is the pack\'s, a vertical one the thread\'s', async (t) => {
  const { stage, pointer, said, swipe } = await show(t, FOUR);
  assert.ok(stage().classList.contains('touch-pan-y'));
  await swipe(-80, 200);
  assert.equal(said(), 'Home page, 1 of 4');
  // The browser scrolls and takes the finger away.
  await pointer('pointerdown', 0);
  await pointer('pointermove', -90);
  await pointer('pointercancel', -90);
  assert.equal(said(), 'Home page, 1 of 4');
});

test('only the current media and its neighbours load', async (t) => {
  const { page, button, loaded } = await show(t, FOUR);
  const url = (n: number) => chatMediaUrl('m-1', FOUR[n]!.file);
  assert.deepEqual(loaded(), [url(0), url(1)]);
  await page.click(button('Next'));
  await page.click(button('Next'));
  assert.deepEqual(loaded(), [url(1), url(2), url(3)]);
});

test('a click opens the viewer on the current media with the whole list, and the pack follows it', async (t) => {
  const { page, stage, button, said, swipe } = await show(t, FOUR);
  await page.click(button('Next'));
  await page.click(stage());
  assert.equal(page.get('dialog h2').textContent, 'Blue vase');
  assert.match(page.get('dialog').textContent ?? '', /2 of 4/);
  await page.key('ArrowRight');
  await page.key('ArrowRight');
  await page.key('Escape');
  assert.equal(page.document.querySelectorAll('dialog').length, 0);
  assert.equal(said(), 'Lamp, 4 of 4');
  assert.equal(page.document.activeElement, button('Enlarge'), 'the focus comes back to the pack');

  await swipe(120);
  await page.click(stage());
  assert.equal(page.document.querySelectorAll('dialog').length, 0, 'the click that ends a swipe opens nothing');
});

test('an image that arrives while the first is enlarged does not close it', async (t) => {
  const { page, grow, said } = await show(t, [FOUR[0]!]);
  await page.click(page.get('figure .chat-media-frame'));
  await grow(FOUR.slice(0, 2));
  assert.equal(page.get('dialog h2').textContent, 'Home page');
  await page.key('ArrowRight');
  await page.key('Escape');
  assert.equal(said(), 'Blue vase, 2 of 2');
  await grow(FOUR);
  assert.equal(said(), 'Blue vase, 2 of 4', 'a longer pack stays where the person is');
});

test('a video goes on where it was when the next media makes a pack, and is left alone when the pack grows', async (t) => {
  const { page, grow } = await show(t, [video]);
  // jsdom plays nothing: what a player holds, and whether it was told to play.
  const state = { currentTime: 12.5, volume: 0.3, muted: true, playbackRate: 1.5 };
  const played: Element[] = [];
  page.document.defaultView!.HTMLMediaElement.prototype.play = async function play() { played.push(this); };
  const alone = page.get<HTMLVideoElement>('figure video');
  for (const [key, value] of Object.entries({ ...state, paused: false })) Object.defineProperty(alone, key, { value });

  await grow([video, FOUR[1]!]);
  const player = page.get<HTMLVideoElement>('[data-media-pack] video');
  const { currentTime, volume, muted, playbackRate } = player;
  assert.deepEqual({ currentTime, volume, muted, playbackRate }, state);
  assert.ok(played.length === 1 && played[0] === player);

  await grow([video, ...FOUR.slice(1)]);
  // `ok`, not `equal`: printing the difference of two DOM nodes runs out of memory.
  assert.ok(page.get('[data-media-pack] video') === player);
  assert.equal(played.length, 1);
});

test('a stopped video keeps its place and stays stopped', async (t) => {
  const { page, grow } = await show(t, [video]);
  page.document.defaultView!.HTMLMediaElement.prototype.play = async () => { assert.fail('nobody asked for it'); };
  Object.defineProperty(page.get('figure video'), 'currentTime', { value: 7 });
  await grow([video, FOUR[1]!]);
  assert.equal(page.get<HTMLVideoElement>('[data-media-pack] video').currentTime, 7);
});

for (const [where, property, enter, leave] of [
  ['in its own window', 'pictureInPictureElement', 'enterpictureinpicture', 'leavepictureinpicture'],
  ['in full screen', 'fullscreenElement', 'fullscreenchange', 'fullscreenchange'],
  // An iPhone only says it through its own events.
  ['in full screen on an iPhone', null, 'webkitbeginfullscreen', 'webkitendfullscreen'],
] as const) {
  test(`a video ${where} keeps its player, and the pack forms when it comes back`, async (t) => {
    const { page, grow, fire, said } = await show(t, [video]);
    const { document } = page;
    const alone = page.get<HTMLVideoElement>('figure video');
    const holder = (element: Element | null) => {
      if (property) Object.defineProperty(document, property, { value: element, configurable: true });
    };
    const played: Element[] = [];
    document.defaultView!.HTMLMediaElement.prototype.play = async function play() { played.push(this); };
    Object.defineProperty(alone, 'paused', { value: false });

    holder(alone);
    await fire('figure video', enter);
    await grow([video, ...FOUR.slice(1)]);
    assert.ok(page.get('figure video') === alone);
    assert.equal(document.querySelectorAll('[data-media-pack]').length, 0);
    assert.ok(!played.length);

    holder(null);
    await fire('figure video', leave);
    assert.equal(said(), 'Tour, 1 of 4');
    assert.equal(document.querySelectorAll('video').length, 1);
    assert.ok(played.length === 1 && played[0] === page.get('[data-media-pack] video'));
  });
}

test('a video that fails while it is held lets the pack form', async (t) => {
  const { page, grow, fire, said } = await show(t, [video]);
  Object.defineProperty(page.document, 'pictureInPictureElement', { value: page.get('figure video'), configurable: true });
  await fire('figure video', 'enterpictureinpicture');
  await grow([video, FOUR[1]!]);
  await fire('figure video', 'error');
  assert.equal(said(), 'Tour, 1 of 2');
});

test('a video that had the focus keeps it in the pack', async (t) => {
  const { page, grow } = await show(t, [video]);
  const { HTMLElement, HTMLVideoElement } = page.document.defaultView!;
  // jsdom does not count a player among what takes the focus; browsers do.
  HTMLVideoElement.prototype.focus = function focus(options) {
    this.tabIndex = 0;
    HTMLElement.prototype.focus.call(this, options);
  };
  page.get('figure video').focus();
  await grow([video, FOUR[1]!]);
  assert.ok(page.document.activeElement === page.get('[data-media-pack] video'));
});

test('the focus follows the card into the pack, and closing the viewer gives it back there', async (t) => {
  for (const selector of ['figure .chat-media-frame', 'figure button.chat-media-action', 'figure a[download]']) {
    const { page, grow, button } = await show(t, [FOUR[0]!]);
    page.get(selector).focus();
    await grow(FOUR.slice(0, 2));
    assert.ok(page.document.activeElement === button('Enlarge'), selector);
  }
  const { page, grow, button } = await show(t, [FOUR[0]!]);
  await page.click(page.get('figure .chat-media-frame'));
  await grow(FOUR.slice(0, 2));
  assert.ok(page.document.activeElement?.closest('dialog'), 'the viewer keeps it while it is open');
  await page.key('Escape');
  assert.ok(page.document.activeElement === button('Enlarge'));
});

test('the last thing used, pointer or key, says whether the focus ring shows, from the card to the pack and the viewer', async (t) => {
  // jsdom paints no ring: this is the rule that hides it, not what a browser draws.
  const { page, grow, stage } = await show(t, [FOUR[0]!]);
  const { document } = page;
  const win = document.defaultView!;
  const hidden = (selector: string) => page.get(selector).classList.contains('[&_:focus-visible]:!outline-0');
  // On the page, before any handler of the card: what was used elsewhere counts too.
  const press = () => act(async () => { document.body.dispatchEvent(new win.MouseEvent('pointerdown', { bubbles: true })); });

  assert.ok(!hidden('figure'));
  await press();
  assert.ok(hidden('figure'));
  await grow(FOUR);
  assert.ok(hidden('[data-media-pack]'), 'a pack that forms after a click');
  await page.click(stage());
  assert.equal(document.querySelectorAll('dialog [class*=":!outline-0"] [data-media-stage]').length, 1);
  await page.key('c', { ctrlKey: true });
  assert.ok(hidden('[data-media-pack]'), 'a shortcut is not a move of the keyboard');
  await page.key('ArrowRight');
  assert.ok(!hidden('[data-media-pack]'));
  assert.equal(document.querySelectorAll('[class*=":!outline-0"]').length, 0, 'nor in the viewer');
  await press();
  assert.ok(hidden('[data-media-pack]'));
});

test('a pack that forms never takes the focus from somewhere else', async (t) => {
  const { page, grow } = await show(t, [FOUR[0]!]);
  const composer = page.document.createElement('textarea');
  page.document.body.append(composer);
  composer.focus();
  await grow(FOUR.slice(0, 2));
  assert.ok(page.document.activeElement === composer);
  composer.blur();
  await grow(FOUR);
  assert.ok(page.document.activeElement === page.document.body);
});

test('a pack that forms with the focus nowhere leaves it there', async (t) => {
  const { page, grow } = await show(t, [FOUR[0]!]);
  await grow(FOUR.slice(0, 2));
  assert.ok(page.document.activeElement === page.document.body);
});

test('a video plays in place, keeps its keys, and stops when the pack moves on or is enlarged', async (t) => {
  const { page, stage, button, said } = await show(t, [video, FOUR[1]!]);
  const player = page.get<HTMLVideoElement>('[data-media-pack] video');
  let paused = 0;
  player.pause = () => { paused += 1; };
  assert.ok(player.controls);
  await page.click(player);
  assert.equal(page.document.querySelectorAll('dialog').length, 0, 'a click on it is the player\'s');
  player.tabIndex = 0;
  player.focus();
  await page.key('ArrowRight');
  assert.equal(said(), 'Tour, 1 of 2');
  await page.click(button('Next'));
  assert.equal(paused, 1);
  assert.ok(!player.controls);
  assert.equal(page.document.activeElement, button('Enlarge'), 'the focus does not stay on what left');
  await page.click(button('Previous'));
  await page.click(button('Enlarge'));
  assert.equal(paused, 2);
  assert.ok(page.get('dialog video'));
  assert.ok(stage());
});

test('a video the browser cannot read can be downloaded, in the pack and in the viewer; a deleted one says so', async (t) => {
  const { page, stage, button, fire } = await show(t, [video, FOUR[1]!]);
  const real = globalThis.fetch;
  t.after(() => { globalThis.fetch = real; });
  const download = `${chatMediaUrl('m-1', video.file)}?download=1`;

  globalThis.fetch = async () => new Response('x', { status: 206 });
  await fire('[data-media-pack] video', 'error');
  assert.match(stage().textContent ?? '', /cannot be played here/);
  assert.equal(page.get('[data-media-pack] a[download]').getAttribute('href'), download);
  await page.click(button('Enlarge'));
  await fire('dialog video', 'error');
  assert.match(page.get('[data-media-stage]').textContent ?? '', /cannot be played here/);
  assert.doesNotMatch(page.get('dialog').textContent ?? '', /deleted/);
  assert.equal(page.document.querySelectorAll(`dialog a[href="${download}"]`).length, 2);

  globalThis.fetch = async () => new Response(null, { status: 404 });
  await fire('[data-media-pack] video', 'error');
  assert.match(stage().textContent ?? '', /could not be loaded/);
  assert.equal(page.document.querySelectorAll('[data-media-pack] a[download]').length, 0);
});

test('a missing image says so without stopping the pack, and is tried again when enlarged', async (t) => {
  const { page, stage, button, said, fire } = await show(t, FOUR);
  await fire('[data-media-pack] img', 'error');
  assert.match(stage().textContent ?? '', /could not be loaded/);
  await page.click(button('Enlarge'));
  assert.equal(page.get<HTMLImageElement>('[data-media-pack] img').alt, 'Home page');
  await page.key('Escape');
  await page.click(button('Next'));
  assert.equal(said(), 'Blue vase, 2 of 4');
});

test('an image from a site still says which one', async (t) => {
  const { page } = await show(t, [image(0, 'Chart', { source: 'url', host: 'example.com' }), FOUR[1]!]);
  assert.match(page.get('[data-media-pack]').textContent ?? '', /From example\.com/);
});

test('a plugin that holds the slot gets every media, one by one', async (t) => {
  const seen = () => h('p', { 'data-acme': '' }, useChatMedia()?.block.file);
  const { page } = await show(t, FOUR, seen);
  assert.deepEqual(Array.from(page.document.querySelectorAll('[data-acme]'), (el) => el.textContent), FOUR.map((b) => b.file));
  assert.equal(page.document.querySelectorAll('[data-media-pack]').length, 0);
});
