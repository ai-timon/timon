/**
 * The gallery panel: what it lists and in which group, what a click opens and
 * where it leads back to, and what it says with nothing to show.
 */
import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { act, createElement as h } from 'react';

import type { ChatRailValue } from '@/components/chat/chat-rails';
import { mount } from '@/components/kit/test-support';
import type { MessageReveal } from '@/lib/message-reveal';

const DOCUMENT = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const shown = (event: number, name: string | null, more: object = {}) => ({
  event_id: event, timestamp: event * 1_000, name, kind: 'image', mime: 'image/png', source: 'file', file: `aaaaaaaa-bbbb-4ccc-8ddd-${String(event).padStart(12, '0')}.png`, ...more,
});
const opened = (event: number, name: string | null, more: object = {}) => shown(event, name, { source: 'tool', file: `tool-images/${event + 1}/0/0`, tool: 'Read', ...more });
const document_ = (event: number, name: string) => ({ event_id: event, timestamp: event * 1_000, name, mime: 'text/html', id: DOCUMENT, status: 'shown' });

type Served = { status?: number; created?: object[]; viewed?: object[]; documents?: object[]; truncated?: boolean; card?: 'found' | 'expired' | 'down'; slow?: Promise<void> };
const FULL: Served = {
  created: [shown(3, 'Home page'), shown(5, 'Tour', { kind: 'video', mime: 'video/mp4', file: 'aaaaaaaa-bbbb-4ccc-8ddd-000000000005.mp4' }), opened(7, 'draft.png')],
  viewed: [opened(1, 'photo.png'), opened(9, null, { tool: 'mcp__timon-browser__take_screenshot' })],
  documents: [document_(11, 'Delivery costs')],
};

/** As the card of a page whose chat shows `mission`, `null` for a page without a chat. */
async function panel(t: TestContext, served: Served, mission: string | null = 'm1') {
  const [{ Gallery }, { ChatRailProvider }, { markConversationShown }, { forgetAllChatMissions }, { setLocale }, reveals, capabilities] = await Promise.all([
    import('./gallery'), import('@/components/chat/chat-rails'), import('@/lib/load-priority'), import('@/lib/chat-mission-cache'),
    import('@/lib/i18n'), import('@/lib/message-reveal'), import('@/lib/plugin-host/slots'),
  ]);
  forgetAllChatMissions();
  setLocale('en');
  markConversationShown();
  const reads: string[] = [];
  Object.defineProperty(globalThis, 'fetch', { configurable: true, writable: true, value: async (url: string) => {
    if (url.endsWith('/gallery')) {
      reads.push(url);
      await served.slow;
      if (served.status) return new Response('{}', { status: served.status });
      return Response.json({ mission_id: 'm1', agent_name: 'indigo', created: [], viewed: [], documents: [], limit: 500, truncated: false, ...served });
    }
    if (url.includes(`/ui-documents/${DOCUMENT}`)) {
      if (served.card === 'expired') return new Response('{}', { status: 404 });
      if (served.card === 'down') return new Response('{}', { status: 502 });
      return Response.json({ document: { id: DOCUMENT, title: 'Delivery costs', status: 'shown', origin: { kind: 'agent', id: null }, bridge: 'timon', height: null, expectsReply: false } });
    }
    return Response.json({ agents: [{ name: 'indigo', display_name: 'Indigo' }] });
  } });
  capabilities.resetSlotsForTests();
  capabilities.register({ slot: 'chat.document', pluginId: 'fixture' }, () => h('p', { id: 'card' }, 'the card'));
  let asked: MessageReveal | null = null;
  function Chat() { asked = reveals.useMessageReveal(); return null; }
  const page = await mount(h('div', null, h(Chat), h(ChatRailProvider, {
    value: mission === null ? null : { currentMissionId: mission } as ChatRailValue, info: null, children: h(Gallery),
  })));
  t.after(async () => {
    await act(async () => { if (asked) reveals.settleMessageReveal(asked); });
    await page.unmount();
    capabilities.resetSlotsForTests();
  });
  const settle = async () => { for (let i = 0; i < 4; i++) await act(async () => { await new Promise((resolve) => setTimeout(resolve, 5)); }); };
  await settle();
  const pictures = () => Array.from(page.document.querySelectorAll('button[aria-haspopup="dialog"][aria-label]'), (el) => el.getAttribute('aria-label'));
  const button = (text: string) => Array.from(page.document.querySelectorAll('button')).find((el) => el.textContent === text);
  const click = async (target: Element | null | undefined) => {
    assert.ok(target, 'it is there');
    await page.click(target);
    await settle();
  };
  const open = (name: string) => click(page.document.querySelector(`button[aria-haspopup="dialog"][aria-label="${name}"]`));
  return { page, reads, settle, pictures, button, click, open, text: () => page.document.body.textContent ?? '', asked: () => asked };
}

test('the images the agent created come first, those it viewed stay folded, and each tab has its number', async (t) => {
  const { page, pictures, button, click, text } = await panel(t, FULL);
  assert.ok(button('Images 5'));
  assert.ok(button('Documents 1'));
  assert.deepEqual(pictures(), ['Home page', 'Tour', 'draft.png']);
  assert.equal(page.get('h3').textContent, 'Created 3');
  const viewed = button('Viewed 2');
  assert.equal(viewed?.getAttribute('aria-expanded'), 'false');
  await click(viewed);
  assert.deepEqual(pictures().slice(3), ['photo.png', 'Browser screenshot']);

  await click(button('Documents 1'));
  assert.deepEqual(pictures(), []);
  assert.match(text(), /Delivery costs/);
});

test('a click opens the images of its group, and "See in conversation" closes them and asks for the message', async (t) => {
  const { page, button, click, open, asked } = await panel(t, FULL);
  await open('draft.png');
  assert.equal(page.get('dialog h2').textContent, 'draft.png');
  assert.match(page.get('dialog').textContent ?? '', /Created by Indigo/);
  assert.match(page.get('dialog').textContent ?? '', /3 of 3/, 'the two groups are not browsed together');
  await page.key('ArrowLeft');
  await page.key('ArrowLeft');
  await click(button('See in conversation'));
  assert.ok(!page.document.querySelector('dialog'));
  assert.deepEqual(asked(), { missionId: 'm1', eventId: 3, image: 'aaaaaaaa-bbbb-4ccc-8ddd-000000000003.png' }, 'the one on screen, not the one clicked');
});

test('the viewer opened from the thread has no such button', async () => {
  const { ChatMediaViewer } = await import('@/components/chat/media-viewer');
  const page = await mount(h(ChatMediaViewer, {
    open: true, onClose() {}, missionId: 'm1', items: [{ file: 'aaaaaaaa-bbbb-4ccc-8ddd-000000000003.png', kind: 'image', mime: 'image/png', source: 'file' }],
  }));
  try { assert.doesNotMatch(page.get('dialog').textContent ?? '', /See in conversation/); } finally { await page.unmount(); }
});

test('a document opens as in the thread and leads back to it; one that is gone, or not read, says so', async (t) => {
  const served: Served = { documents: FULL.documents };
  const { page, button, click, text, asked } = await panel(t, served);
  const row = () => page.document.querySelector('li button');
  await click(row());
  assert.equal(page.get('dialog #card').textContent, 'the card', 'with no image, the documents show first');
  await click(button('See in conversation'));
  assert.ok(!page.document.querySelector('dialog'));
  assert.deepEqual([asked()?.eventId, asked()?.image], [11, undefined]);

  served.card = 'expired';
  await click(row());
  assert.ok(!page.document.querySelector('#card'));
  assert.equal(button('Retry loading'), undefined);
  await page.key('Escape');
  served.card = 'down';
  await click(row());
  served.card = 'found';
  await click(button('Retry loading'));
  assert.ok(page.document.querySelector('#card'), text());
});

test('an image read from Google leaves at its date, its enlarged view with it', async (t) => {
  const { page, pictures, open, settle } = await panel(t, { created: [shown(1, 'Kept'), opened(3, 'mail.png', { expires_at: Date.now() + 400 }), opened(5, 'old.png', { expires_at: Date.now() - 1 })] });
  assert.deepEqual(pictures(), ['Kept', 'mail.png'], 'never shown past it');
  await open('mail.png');
  assert.ok(page.document.querySelector('dialog'));
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 500)); });
  await settle();
  assert.ok(!page.document.querySelector('dialog'));
  assert.deepEqual(pictures(), ['Kept']);
});

test('a picture is only asked for on screen, and one that is missing says so without breaking the grid', async (t) => {
  const watched: { el: Element; see: () => void }[] = [];
  class Observer {
    constructor(private readonly notify: (entries: { target: Element; isIntersecting: boolean }[]) => void) {}
    observe(el: Element) { watched.push({ el, see: () => this.notify([{ target: el, isIntersecting: true }]) }); }
    unobserve() {}
    disconnect() {}
  }
  Object.defineProperty(globalThis, 'IntersectionObserver', { configurable: true, writable: true, value: Observer });
  t.after(() => { Reflect.deleteProperty(globalThis, 'IntersectionObserver'); });
  const { page } = await panel(t, { created: [shown(1, 'One'), shown(2, 'Two')] });
  assert.equal(page.document.querySelectorAll('img').length, 0);
  await act(async () => { watched[0]!.see(); });
  const image = page.get('img');
  assert.match(image.getAttribute('src')!, /^\/api\/ui\/missions\/m1\/media\//);
  await act(async () => { image.dispatchEvent(new (page.document.defaultView!.Event)('error')); });
  assert.equal(page.document.querySelectorAll('img').length, 0);
  assert.ok(page.document.querySelector('.lucide-image-off'));
});

test('it says what is missing: nothing yet, no conversation, no right to it, a failed read, older items left out', async (t) => {
  await t.test('empty', async (s) => {
    assert.match((await panel(s, {})).text(), /^The images and documents of this conversation will show here\.$/);
  });
  await t.test('one tab empty', async (s) => {
    const { button, click, text } = await panel(s, { created: FULL.created });
    await click(button('Documents 0'));
    assert.match(text(), /No documents in this conversation yet\./);
  });
  await t.test('no chat on the page', async (s) => {
    const { text, reads } = await panel(s, FULL, null);
    assert.equal(text(), 'Open a conversation to see its images and documents here.');
    assert.deepEqual(reads, []);
  });
  await t.test('refused', async (s) => {
    assert.match((await panel(s, { status: 404 })).text(), /You cannot see the gallery of this conversation\./);
  });
  await t.test('failed, then read', async (s) => {
    const served: Served = { ...FULL, status: 500 };
    const { page, text, button, click, pictures, settle } = await panel(s, served);
    assert.match(text(), /Could not load the gallery\./);
    delete served.status;
    let answer = () => {};
    served.slow = new Promise((resolve) => { answer = resolve; });
    const retry = button('Retry loading')!;
    retry.focus();
    await click(retry);
    assert.ok(page.document.querySelector('[aria-busy="true"]'), 'loading again');
    assert.doesNotMatch(text(), /Could not load/);
    assert.ok(page.document.activeElement?.contains(page.get('[aria-busy="true"]')), 'the panel has the focus of the button that left');
    assert.ok(page.document.activeElement !== page.document.body);
    answer();
    await settle();
    assert.equal(pictures().length, 3);
  });
  await t.test('over the limit', async (s) => {
    assert.match((await panel(s, { ...FULL, truncated: true })).text(), /Only the latest 500 items are shown\./);
  });
});

test('an entry that is not exactly one is left out, and no address of it is ever loaded', async (t) => {
  const { pictures } = await panel(t, { created: [
    shown(1, 'Good'), shown(2, 'Elsewhere', { file: 'https://example.com/a.png' }), opened(3, 'Climbs', { file: 'tool-images/../../users' }), shown(4, 'No type', { mime: 'text/html' }), { name: 'Nothing' },
  ] });
  assert.deepEqual(pictures(), ['Good']);
});
