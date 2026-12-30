/**
 * The blank widgets on the screen (package `blank-widget`), in jsdom against a
 * stand-in for the daemon: one card per widget, the page of an agent in the
 * sandboxed frame, what the person may do to it, and nothing left of one
 * account for the next.
 */
import assert from 'node:assert/strict';
import test, { after, before, beforeEach } from 'node:test';
import type { ComponentType } from 'react';
import type * as Widgets from '../../../plugins/blank-widget/src/widgets';
import type { WidgetProps } from '@/components/widget-host/widget-props';
import type { WidgetOptions } from '@/lib/plugin-host/slots';

const REPORT = '0b6f3c1e-2a4d-4e8f-9a1b-3c5d7e9f1a2b';
const PLAN = '1c7a4d2f-3b5e-4f90-8b2c-4d6e8f0a2b3c';
const ADDED = '2d8b5e30-4c6f-4a01-9c3d-5e7f901b3c4d';

type Row = { id: string; title: string; status: string; author: string | null; revision: number; createdAt: number; updatedAt: number | null };
const blank = (id: string, title: string): Row => ({ id, title, status: 'blank', author: null, revision: 0, createdAt: 1, updatedAt: null });
const filled = (id: string, title: string, revision = 1): Row => ({ ...blank(id, title), status: 'filled', author: 'atlas.helper', revision, updatedAt: Date.now() - 5 * 60_000 });

type Card = { key: string; widget: WidgetOptions; Component: ComponentType<WidgetProps> };
type Module = typeof Widgets & { apply(ctx: unknown): void };

let React: typeof import('react');
let module: Module;
let closeDom: () => void;
let rows: Row[] = [];
let calls: string[] = [];
let status = 200;

before(async () => {
  const { JSDOM } = await import('jsdom');
  const dom = new JSDOM('<!doctype html><body></body>', { url: 'http://localhost/', pretendToBeVisual: true });
  const install = (key: string, value: unknown) => { Object.defineProperty(globalThis, key, { value, configurable: true, writable: true }); };
  install('window', dom.window);
  for (const key of ['document', 'navigator', 'HTMLElement', 'HTMLIFrameElement', 'HTMLInputElement', 'Element', 'Node', 'Event', 'MouseEvent', 'KeyboardEvent',
    'FocusEvent', 'MessageEvent', 'MutationObserver', 'getComputedStyle', 'requestAnimationFrame', 'cancelAnimationFrame']) {
    install(key, (dom.window as unknown as Record<string, unknown>)[key]);
  }
  install('IS_REACT_ACT_ENVIRONMENT', true);
  Object.defineProperty(dom.window, 'matchMedia', { configurable: true, value: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }) });
  install('fetch', async () => Response.json({ agents: [{ name: 'atlas.helper', display_name: 'Atlas' }] }));
  React = await import('react');
  install('React', React);
  const { packagePart } = await import('./package-client-test-dom');
  module = await packagePart<Module>('blank-widget', ['client.tsx', 'widgets.ts']);
  closeDom = () => dom.window.close();
});
after(() => { closeDom(); });
beforeEach(() => { rows = []; calls = []; status = 200; });

/** The routes of the package, as the daemon answers a person. */
async function api(path: string, init: RequestInit = {}): Promise<Response> {
  const method = init.method ?? 'GET';
  calls.push(`${method} ${path}`);
  if (status !== 200) return Response.json({ error: 'too_many_widgets' }, { status });
  if (path === 'widgets' && method === 'GET') return Response.json({ widgets: rows });
  const body = init.body ? JSON.parse(String(init.body)) as { title?: string } : {};
  if (path === 'widgets') {
    const row = blank(ADDED, body.title ?? '');
    rows = [...rows, row];
    return Response.json({ widget: row }, { status: 201 });
  }
  const [, id, action] = path.split('/');
  const row = rows.find((candidate) => candidate.id === id);
  if (!row) return Response.json({ error: 'not_found' }, { status: 404 });
  if (method === 'DELETE') { rows = rows.filter((candidate) => candidate !== row); return Response.json({ ok: true }); }
  const next = action === 'empty' ? { ...blank(row.id, row.title), revision: row.revision + 1 } : { ...row, title: body.title ?? row.title };
  rows = rows.map((candidate) => (candidate === row ? next : candidate));
  return Response.json({ widget: next });
}

const settle = () => React.act(async () => { for (let i = 0; i < 4; i++) await new Promise((resolve) => setTimeout(resolve, 0)); });

/** One mount of the package: the cards it registered, and the signal of the daemon. */
async function mountPackage() {
  const cards = new Map<string, Card>();
  const leave: Array<() => void> = [];
  let changed = () => {};
  module.apply({
    id: 'blank-widget',
    api,
    effect: (setup: () => void | (() => void)) => { const stop = setup(); if (stop) leave.push(stop); },
    realtime: { subscribe: (topic: string, handler: () => void) => { assert.equal(topic, 'changed'); changed = handler; return () => { changed = () => {}; }; } },
    slots: {
      register: (options: { key: string; widget: WidgetOptions }, Component: ComponentType<WidgetProps>) => {
        const card = { ...options, Component };
        cards.set(options.key, card);
        return () => { if (cards.get(options.key) === card) cards.delete(options.key); };
      },
    },
  });
  await settle();
  return {
    cards,
    announce: async () => { changed(); await settle(); },
    stop: () => { for (const dispose of leave.reverse()) dispose(); },
  };
}

async function paint(card: Card, props: Partial<WidgetProps> = {}) {
  const { createRoot } = await import('react-dom/client');
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  await React.act(async () => { root.render(React.createElement(card.Component, { handle: null, className: 'h-full', ...props })); });
  await settle();
  const button = (name: string) => {
    const found = Array.from(host.querySelectorAll('button')).find((candidate) => candidate.getAttribute('aria-label') === name || candidate.textContent === name);
    return found ?? assert.fail(`no button "${name}"`);
  };
  return {
    host,
    click: async (name: string) => { await React.act(async () => { button(name).click(); }); await settle(); },
    type: async (value: string) => {
      const field = host.querySelector('input') ?? assert.fail('no field');
      await React.act(async () => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(field, value);
        field.dispatchEvent(new Event('input', { bubbles: true }));
      });
    },
    close: async () => { await React.act(async () => { root.unmount(); }); host.remove(); },
  };
}

test('one card per widget, each with its own place, next to the one that adds another', async () => {
  rows = [filled(REPORT, 'Morning report'), blank(PLAN, 'Trip plan')];
  const page = await mountPackage();
  assert.deepEqual([...page.cards.keys()].sort(), [REPORT, PLAN, 'new'].sort());
  assert.equal(page.cards.get(REPORT)?.widget.title, 'Morning report');
  rows = [{ ...rows[0]!, title: 'Evening report' }];
  await page.announce();
  assert.deepEqual([...page.cards.keys()].sort(), [REPORT, 'new'].sort(), 'a widget deleted elsewhere takes its card away');
  assert.equal(page.cards.get(REPORT)?.widget.title, 'Evening report');
  page.stop();
  assert.equal(page.cards.has(REPORT), false);
});

test('adding a widget names it, and gives it the place of the card that added it', async () => {
  const page = await mountPackage();
  const placed: string[] = [];
  const card = await paint(page.cards.get('new')!, { onReplace: (id) => placed.push(id) });
  assert.deepEqual(calls, ['GET widgets'], 'painting the card creates nothing');
  await card.type('Morning report');
  await card.click('Add widget');
  assert.deepEqual(placed, [`plugin:blank-widget:${ADDED}`]);
  assert.equal(page.cards.get(ADDED)?.widget.title, 'Morning report', 'registered before it takes the place');
  await card.close();
  page.stop();
});

test('a refusal is said on the card, in words', async () => {
  const page = await mountPackage();
  const card = await paint(page.cards.get('new')!, { onReplace: () => assert.fail('nothing was created') });
  status = 409;
  await card.click('Add widget');
  assert.match(card.host.querySelector('[role="alert"]')?.textContent ?? '', /limit of 50/);
  await card.close();
  page.stop();
});

test('an empty widget says how to ask an agent, with its own name in the request', async () => {
  rows = [blank(PLAN, 'Trip plan')];
  const page = await mountPackage();
  const card = await paint(page.cards.get(PLAN)!);
  assert.match(card.host.textContent ?? '', /Ask any of your agents.*Fill my “Trip plan” widget/s);
  assert.ok(!card.host.querySelector('iframe'), 'an empty widget shows no page');
  await card.close();
  page.stop();
});

test('a filled one shows the page in the sandboxed frame, its author and its date, and follows a new content', async () => {
  rows = [filled(REPORT, 'Morning report')];
  const page = await mountPackage();
  const card = await paint(page.cards.get(REPORT)!);
  const frame = () => card.host.querySelector('iframe') ?? assert.fail('no page');
  assert.equal(frame().getAttribute('sandbox'), 'allow-scripts allow-forms');
  assert.equal(frame().getAttribute('src'), `/api/ui/blank-widgets/${REPORT}/document?v=1`);
  assert.equal(frame().style.height, '100%', 'the page has the height of its card');
  assert.match(card.host.textContent ?? '', /Atlas·5 min/);
  assert.ok(card.host.querySelector('time')?.getAttribute('title'), 'the exact date is one hover away');
  const first = frame();
  await page.announce();
  assert.equal(frame(), first, 'the same content is not loaded again');
  rows = [filled(REPORT, 'Morning report', 2)];
  await React.act(async () => { await page.announce(); });
  assert.notEqual(frame(), first);
  assert.equal(frame().getAttribute('src'), `/api/ui/blank-widgets/${REPORT}/document?v=2`);
  await card.close();

  // A phone hands the card no height: the page says its own.
  const phone = await paint(page.cards.get(REPORT)!, { className: undefined });
  assert.equal(phone.host.querySelector('iframe')?.style.height, '160px');
  await phone.close();
  page.stop();
});

test('the person renames it, empties it and deletes it, the last two after a confirmation', async () => {
  const { answerConfirmsForTests: answerWith } = await import('@/components/confirm-dialog/confirm-dialog-context');
  const asked: string[] = [];
  let yes = false;
  answerWith((request) => { asked.push(request.title); return yes; });
  rows = [filled(REPORT, 'Morning report')];
  const page = await mountPackage();
  const placed: string[] = [];
  // The place is given back while the card is still there to hold it.
  const card = await paint(page.cards.get(REPORT)!, { onReplace: (id) => { placed.push(id); assert.ok(page.cards.has(REPORT)); } });
  await card.click('Edit this widget');
  await card.type('Evening report');
  await card.click('Save');
  assert.equal(rows[0]?.title, 'Evening report');
  assert.ok(!card.host.querySelector('form'), 'the settings fold back once saved');

  await card.click('Edit this widget');
  await card.click('Empty');
  await card.click('Delete for good');
  assert.deepEqual(asked, ['Empty “Evening report”?', 'Delete “Evening report”?']);
  assert.equal(rows[0]?.status, 'filled', 'a no changes nothing');

  yes = true;
  await card.click('Empty');
  assert.ok(!card.host.querySelector('iframe'), 'an empty widget shows no page');
  assert.match(card.host.textContent ?? '', /This widget is empty/);
  await card.click('Edit this widget');
  await card.click('Delete for good');
  assert.deepEqual(rows, []);
  assert.equal(card.host.textContent, '');
  assert.equal(page.cards.has(REPORT), false);
  assert.deepEqual(placed, ['plugin:blank-widget:new'], 'the card that adds a widget takes the place');
  assert.equal((await module.deleteWidget(REPORT)).ok, true, 'already gone is done');
  answerWith(null);
  await card.close();
  page.stop();
});

test('another person signing in on the page finds none of the previous one\'s cards', async () => {
  rows = [filled(REPORT, 'Morning report')];
  const page = await mountPackage();
  assert.ok(page.cards.has(REPORT));
  module.forgetWidgets();
  assert.deepEqual([...page.cards.keys()], ['new']);
  page.stop();
});

test('an answer that is not a widget is left out', () => {
  assert.equal(module.readWidget({ ...blank('../../secrets', 'x') }), null);
  assert.equal(module.readWidget(null), null);
  assert.equal(module.readWidget({ id: REPORT }), null);
});

test('the frame refuses an address outside the app\'s own routes', async () => {
  const { SandboxedDocument } = await import('@/components/chat/ui-document-block');
  const { renderToStaticMarkup } = await import('react-dom/server');
  for (const src of ['https://example.com/', '//example.com/api/ui/', 'javascript:alert(1)']) {
    assert.equal(renderToStaticMarkup(React.createElement(SandboxedDocument, { id: REPORT, title: 'x', src })), '');
  }
});
