/** Annotating an image from the viewer, as a person does it, up to the attachment that waits in the message. */
import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { act, createElement as h, useRef, useState } from 'react';

import { mount } from '@/components/kit/test-support';
import type { ChatMediaBlock } from '@/lib/chat-media';
import {
  attachmentsForTurn, depositAttachment, listPendingAttachments, MAX_BOX_ITEMS, removePendingAttachments, resetPendingAttachmentsForTests, usePendingAttachments,
} from '@/lib/pending-attachments';
import { AnnotationTargetContext } from './image-annotator';
import { ChatMediaViewer } from './media-viewer';
import { PendingAttachmentRow } from './pending-attachment-row';

const image = (n: number, caption: string): ChatMediaBlock => ({ file: `aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeee${n}.png`, kind: 'image', mime: 'image/png', source: 'file', caption });
const video: ChatMediaBlock = { file: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee.mp4', kind: 'video', mime: 'video/mp4', source: 'file', caption: 'Tour' };
const BOX = 'demo:m-1';

function Chat({ items, canWrite = true }: { items: readonly ChatMediaBlock[]; canWrite?: boolean }) {
  const [open, setOpen] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  const waiting = usePendingAttachments(BOX);
  return h(AnnotationTargetContext.Provider, { value: canWrite ? { box: BOX, focusComposer: () => field.current?.focus() } : null },
    h('button', { id: 'opener', type: 'button', onClick: () => setOpen(true) }, 'Open'),
    h(ChatMediaViewer, { open, onClose: () => setOpen(false), items, missionId: 'm-1' }),
    h(PendingAttachmentRow, { box: BOX, items: waiting }),
    h('textarea', { id: 'composer', ref: field }));
}

async function chat(t: TestContext, items: readonly ChatMediaBlock[] = [image(0, 'Home page')], canWrite = true) {
  resetPendingAttachmentsForTests();
  const page = await mount(h(Chat, { items, canWrite }));
  t.after(() => page.unmount());
  const { document } = page;
  const win = document.defaultView!;
  // jsdom has no canvas: what is drawn on it is the matter of image-marks.test.ts.
  Object.assign(win.HTMLCanvasElement.prototype, {
    getContext: () => new Proxy({}, { get: () => () => {}, set: () => true }),
    toBlob: (done: (blob: Blob) => void) => done(new Blob(['flat'], { type: 'image/png' })),
  });

  const open = async () => { page.get('#opener').focus(); await page.click(page.get('#opener')); };
  const button = (name: string) => Array.from(document.querySelectorAll<HTMLButtonElement>('dialog button'))
    .find((node) => (node.getAttribute('aria-label') ?? node.textContent) === name);
  const press = (name: string) => page.click(button(name)!);
  /** The image shows, 400 x 200 at the top left of the window. */
  const load = (selector: string) => act(async () => {
    const shown = page.get<HTMLImageElement>(selector);
    Object.defineProperties(shown, { naturalWidth: { value: 400, configurable: true }, naturalHeight: { value: 200, configurable: true }, offsetWidth: { value: 400, configurable: true }, offsetHeight: { value: 200, configurable: true } });
    shown.getBoundingClientRect = () => {
      const scale = Number.parseFloat(shown.parentElement!.style.width) / 400 || 1;
      return { left: 0, top: 0, width: 400 * scale, height: 200 * scale } as DOMRect;
    };
    shown.dispatchEvent(new win.Event('load'));
  });
  const annotate = async () => {
    await load('[data-media-stage] [style*="left"]:not([inert]) img');
    await press('Annotate');
    await load('[data-annotated-image] img');
  };
  let prevented = false;
  const pointer = (type: string, x: number, y: number, { on = '[data-annotated-image] img', id = 1, kind = 'mouse' } = {}) => act(async () => {
    const event = new win.MouseEvent(type, { bubbles: true, cancelable: true, button: 0, clientX: x, clientY: y });
    Object.defineProperties(event, { pointerId: { value: id }, pointerType: { value: kind }, isPrimary: { value: id === 1 } });
    page.get(on).dispatchEvent(event);
    prevented = event.defaultPrevented;
  });
  const drag = async (from: readonly [number, number], to: readonly [number, number], on?: string, kind?: string) => {
    await pointer('pointerdown', ...from, { on, kind });
    await pointer('pointermove', ...to, { kind });
    await pointer('pointerup', ...to, { kind });
  };
  const marks = () => Array.from(document.querySelectorAll<HTMLElement>('[data-mark]'), ({ style }) => [style.left, style.top, style.width, style.height].map((side) => Math.round(Number.parseFloat(side))).join(' '));
  const write = (note: string) => act(async () => {
    const field = document.activeElement as HTMLTextAreaElement;
    Object.getOwnPropertyDescriptor(win.HTMLTextAreaElement.prototype, 'value')!.set!.call(field, note);
    field.dispatchEvent(new win.Event('input', { bubbles: true }));
  });
  const addToMessage = async () => {
    await press('Add to message');
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 20)); });
  };
  const title = () => page.get('dialog h2').textContent;
  return { page, document, open, button, press, annotate, pointer, drag, marks, write, addToMessage, title, wasPrevented: () => prevented };
}

test('only an image can be annotated, and only where the person can write', async (t) => {
  const { page, open, button } = await chat(t, [video, image(0, 'Home page')]);
  await open();
  assert.equal(button('Annotate'), undefined);
  await page.key('ArrowRight');
  assert.ok(button('Annotate'));
  const readOnly = await chat(t, [image(0, 'Home page')], false);
  await readOnly.open();
  assert.equal(readOnly.button('Annotate'), undefined);
});

test('areas are drawn, moved, resized and removed, each with its note', async (t) => {
  const { page, document, open, annotate, drag, marks, write, press, title, button } = await chat(t, [image(0, 'Home page'), image(1, 'Cart')]);
  await open();
  await annotate();
  assert.equal(title(), 'Annotate Home page');
  assert.ok(button('Add to message')!.disabled);

  await drag([300, 150], [100, 50], undefined, 'touch');
  assert.deepEqual(marks(), ['25 25 50 50'], 'drawn backwards, with a finger');
  assert.equal(title(), 'Annotate Home page', 'a swipe draws, it does not change the image');
  assert.equal(document.activeElement?.getAttribute('aria-label'), 'Note 1');
  await write('Shorter title');
  await drag([10, 10], [15, 12]);
  assert.equal(marks().length, 1, 'a click draws nothing');

  await drag([200, 100], [240, 100], '[data-mark]');
  assert.deepEqual(marks(), ['35 25 50 50']);
  await drag([340, 150], [300, 130], '[data-handle]');
  assert.deepEqual(marks(), ['35 25 40 40']);

  await drag([0, 0], [40, 40]);
  assert.deepEqual(marks(), ['35 25 40 40', '0 0 10 20']);
  await press('Remove area 1');
  assert.deepEqual(marks(), ['0 0 10 20']);
  assert.equal(page.get('[data-mark-number]').textContent, '1', 'the others are numbered again');
});

test('a tap on an area opens its note, and the focus stays there', async (t) => {
  const { document, open, annotate, drag, pointer, press, wasPrevented } = await chat(t);
  await open();
  await annotate();
  await drag([100, 50], [300, 150]);
  await press('Add an area');
  const tap = { on: '[data-mark]', kind: 'touch' };
  await pointer('pointerdown', 200, 100, tap);
  assert.ok(wasPrevented(), 'no mouse event follows, which would move the focus to the area');
  await pointer('pointerup', 200, 100, tap);
  assert.equal(document.activeElement?.getAttribute('aria-label'), 'Note 1');
  await pointer('pointerdown', 200, 100, { on: '[data-mark]' });
  assert.ok(!wasPrevented(), 'a mouse keeps its own');
});

test('everything can be done with the keyboard', async (t) => {
  const { page, document, open, annotate, marks, press } = await chat(t);
  await open();
  await annotate();
  assert.ok(document.activeElement?.hasAttribute('data-add-area'));
  await press('Add an area');
  assert.deepEqual(marks(), ['30 30 30 24']);
  assert.equal(document.activeElement?.getAttribute('aria-label'), 'Area 1');
  await page.key('ArrowRight');
  await page.key('ArrowDown');
  await page.key('ArrowRight', { shiftKey: true });
  await page.key('ArrowUp', { shiftKey: true });
  assert.deepEqual(marks(), ['31 31 31 23']);
  await page.key('Enter');
  assert.equal(document.activeElement?.getAttribute('aria-label'), 'Note 1');
  await page.key('Delete');
  assert.equal(marks().length, 1, 'a key typed in a note is for the note');
  page.get('[data-mark]').focus();
  await page.key('Delete');
  assert.deepEqual(marks(), []);
  assert.ok(document.activeElement?.hasAttribute('data-add-area'), 'the focus is not lost');
});

test('two fingers zoom without drawing, and the areas follow the image', async (t) => {
  const { page, open, annotate, drag, marks, pointer } = await chat(t);
  await open();
  await annotate();
  await drag([100, 50], [300, 150]);
  const touch = { kind: 'touch' };
  await pointer('pointerdown', 10, 20, touch);
  await pointer('pointermove', 20, 20, touch);
  await pointer('pointerdown', 120, 20, { ...touch, id: 2 });
  await pointer('pointermove', 220, 20, { ...touch, id: 2 });
  await pointer('pointerup', 220, 20, { ...touch, id: 2 });
  await pointer('pointerup', 20, 20, touch);
  assert.equal(page.get('[data-annotated-image]').style.width, '800px');
  assert.deepEqual(marks(), ['25 25 50 50'], 'same part of the image, and no second area');
  await drag([0, 0], [80, 80]);
  assert.deepEqual(marks(), ['25 25 50 50', '0 0 10 20'], 'drawn on what is on screen');
});

test('going back to the image, or closing the window, keeps the areas', async (t) => {
  const { page, document, open, annotate, drag, marks, press, title, write } = await chat(t);
  await open();
  await annotate();
  await drag([100, 50], [300, 150]);
  await write('Shorter title');
  await page.key('Escape');
  assert.equal(title(), 'Home page');
  assert.ok(document.activeElement?.hasAttribute('data-media-stage'), 'the keys of the viewer work at once');
  assert.match(page.get('dialog').textContent ?? '', /Annotate1/);
  await page.key('Escape');
  assert.equal(document.querySelectorAll('dialog').length, 0);
  await open();
  await act(async () => { page.get('[data-media-stage] img').dispatchEvent(new document.defaultView!.Event('load')); });
  await press('Annotate1');
  assert.deepEqual(marks(), ['25 25 50 50']);
  assert.equal(page.get<HTMLTextAreaElement>('[data-note]').value, 'Shorter title');
  await press('Back to image');
  assert.equal(title(), 'Home page');
});

test('the image and its notes wait in the message as one attachment, sent together and removed together', async (t) => {
  const { page, document, open, annotate, drag, write, addToMessage, button } = await chat(t);
  await open();
  await annotate();
  await drag([100, 50], [300, 150]);
  await write('Shorter title');
  await drag([0, 0], [40, 40]);
  await addToMessage();
  assert.equal(document.querySelectorAll('dialog').length, 0);
  assert.equal(document.activeElement?.id, 'composer');

  const waiting = listPendingAttachments(BOX);
  assert.equal(waiting.length, 1);
  assert.match(page.get('[data-pending-attachment]').textContent ?? '', /Home page.*2 notes/);
  const turn = attachmentsForTurn('Please fix', waiting);
  assert.equal(turn.images.length, 1);
  assert.equal(turn.text, `Please fix\n\nNotes on the image: Home page (${image(0, '').file})\n1. Shorter title\n2. Area marked, without a note.`);

  await open();
  await annotate();
  assert.ok(button('Add to message')!.disabled, 'what was added is not waiting here any more');
  await page.click(page.get('[data-pending-attachment] button'));
  assert.deepEqual(attachmentsForTurn('', listPendingAttachments(BOX)), { text: '', textBytes: 0, images: [] });
});

test('a full message says so, and the notes are still there to add once there is room', async (t) => {
  const { page, document, open, annotate, drag, write, addToMessage, marks } = await chat(t);
  await act(async () => {
    for (let i = 0; i < MAX_BOX_ITEMS; i += 1) depositAttachment(BOX, { kind: 'text', label: `n${i}`, text: 'x' });
  });
  await open();
  await annotate();
  await drag([100, 50], [300, 150]);
  await write('Shorter title');
  await addToMessage();
  assert.match(page.get('dialog [role="alert"]').textContent ?? '', /already holds 20 attachments/);
  assert.equal(marks().length, 1);
  assert.equal(page.get<HTMLTextAreaElement>('[data-note]').value, 'Shorter title');
  await act(async () => { removePendingAttachments(BOX); });
  await addToMessage();
  assert.equal(document.querySelectorAll('dialog').length, 0);
  assert.equal(listPendingAttachments(BOX).length, 1);
});
