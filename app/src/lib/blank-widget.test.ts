/**
 * The blank widgets on the screen (package `blank-widget`), in jsdom against a
 * stand-in for the daemon: one card per widget, the page of an agent in the
 * sandboxed frame, what the person may do to it, and nothing left of one
 * account for the next.
 */
import assert from 'node:assert/strict';
import test, { after, before, beforeEach } from 'node:test';
import type { ComponentType } from 'react';
import type { Figures, Reading } from '../../../plugins/blank-widget/src/figures';
import type * as Widgets from '../../../plugins/blank-widget/src/widgets';
import type { WidgetProps } from '@/components/widget-host/widget-props';
import type { WidgetAbout, WidgetSelf } from '@/components/widget-host/widget-self';
import type { WidgetOptions } from '@/lib/plugin-host/slots';

const REPORT = '0b6f3c1e-2a4d-4e8f-9a1b-3c5d7e9f1a2b';
const PLAN = '1c7a4d2f-3b5e-4f90-8b2c-4d6e8f0a2b3c';
const ADDED = '2d8b5e30-4c6f-4a01-9c3d-5e7f901b3c4d';

type Row = { id: string; title: string; status: string; author: string | null; revision: number; createdAt: number; updatedAt: number | null; sources?: string[] };
type Live = { data: Figures; refreshSeconds: number | null };
const NO_FIGURES: Live = { data: { sources: {}, values: null, valuesAt: null }, refreshSeconds: null };
/** The figures of a widget bound to `readings`. */
const figures = (readings: Record<string, Partial<Reading>>, refreshSeconds = 60): Live => ({
  data: { ...NO_FIGURES.data, sources: Object.fromEntries(Object.entries(readings).map(([id, reading]) => [id, { status: 'live', title: id, at: Date.now(), value: null, ...reading }])) },
  refreshSeconds,
});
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
/** What `widgets/:id/data` answers; `null`: the daemon does not. */
let live: Live | null = NO_FIGURES;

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
beforeEach(() => { rows = []; calls = []; status = 200; live = NO_FIGURES; });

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
  if (action === 'data') return live ? Response.json(live) : Response.json({ error: 'internal' }, { status: 503 });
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
  const heard = new Map<string, (payload: unknown) => void>();
  const tell = async (topic: string, payload: unknown = {}) => {
    await React.act(async () => { (heard.get(topic) ?? assert.fail(`nobody listens to "${topic}"`))(payload); });
    await settle();
  };
  module.apply({
    id: 'blank-widget',
    api,
    effect: (setup: () => void | (() => void)) => { const stop = setup(); if (stop) leave.push(stop); },
    realtime: { subscribe: (topic: string, handler: (payload: unknown) => void) => { heard.set(topic, handler); return () => { heard.delete(topic); }; } },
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
    announce: () => tell('changed'),
    moved: (payload: { source: string } | { widget: string }) => tell('data', payload),
    stop: () => { for (const dispose of leave.reverse()) dispose(); },
  };
}

async function paint(card: Card, props: Partial<WidgetProps> = {}) {
  const { createRoot } = await import('react-dom/client');
  const { WidgetSelfProvider } = await import('@/components/widget-host/widget-self');
  // The menu of the card's header, painted by the host (`tile-kinds.test.ts`).
  let about: WidgetAbout | null = null;
  const self: WidgetSelf = {
    id: card.key, tabbed: false, named: true, selected: true, publishCount() {}, publishMenu() {}, publishAttention() {},
    publishAbout: (_id, next) => { about = next; },
  };
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  await React.act(async () => { root.render(React.createElement(WidgetSelfProvider, { value: self }, React.createElement(card.Component, { handle: null, className: 'h-full', ...props }))); });
  await settle();
  const button = (name: string) => {
    const found = Array.from(host.querySelectorAll('button')).find((candidate) => candidate.getAttribute('aria-label') === name || candidate.textContent === name);
    return found ?? assert.fail(`no button "${name}"`);
  };
  return {
    host,
    facts: () => about?.facts.map(({ text }) => text) ?? [],
    dates: () => about?.facts.map(({ title }) => title) ?? [],
    problems: () => about?.problems ?? [],
    /** Everything the card itself keeps on screen, its page aside (the frame has a button of its own for the keyboard). */
    shown: () => (host.textContent ?? '').replace('Interact with the document', ''),
    menu: async (label: string) => {
      const action = about?.actions.find((candidate) => candidate.label === label) ?? assert.fail(`no "${label}" in the menu`);
      await React.act(async () => { action.onSelect(); });
    },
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

test('a filled one shows the page in the sandboxed frame and nothing under it: its author and its date are in the menu', async () => {
  rows = [filled(REPORT, 'Morning report')];
  const page = await mountPackage();
  const card = await paint(page.cards.get(REPORT)!);
  const frame = () => card.host.querySelector('iframe') ?? assert.fail('no page');
  assert.equal(frame().getAttribute('sandbox'), 'allow-scripts allow-forms');
  assert.equal(frame().getAttribute('src'), `/api/ui/blank-widgets/${REPORT}/document?v=1`);
  assert.equal(frame().style.height, '100%', 'the page has the height of its card');
  assert.equal(card.shown(), 'Morning report', 'no line of its own for who wrote it and when');
  assert.deepEqual(Array.from(card.host.querySelectorAll('button'), (button) => button.textContent).filter((name) => name !== 'Interact with the document'), [], 'nor for a pencil');
  assert.equal(card.facts().length, 1);
  assert.match(card.facts()[0]!, /^Filled by Atlas · 5 min/);
  assert.ok(card.dates()[0], 'the exact date is one hover away');
  assert.deepEqual(card.problems(), []);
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

const reads = () => calls.filter((call) => call === `GET widgets/${REPORT}/data`).length;

test('a page bound to sources gets their values, and new ones when a source moves, without a reload', async () => {
  rows = [{ ...filled(REPORT, 'Usage'), sources: ['tokens', 'acme-video/channel'] }];
  live = figures({ tokens: { value: { total: 1 } }, 'acme-video/channel': { value: { views: 10 } } });
  const page = await mountPackage();
  const card = await paint(page.cards.get(REPORT)!);
  const frame = card.host.querySelector('iframe') ?? assert.fail('no page');
  const inside = frame.contentWindow ?? assert.fail('no window');
  const posted: Array<{ method?: string; params?: Figures }> = [];
  inside.postMessage = ((message: { method?: string; params?: Figures }) => { posted.push(message); }) as typeof inside.postMessage;
  const say = (data: unknown) => React.act(async () => { window.dispatchEvent(new MessageEvent('message', { data, origin: 'null', source: inside })); });
  const received = () => posted.filter(({ method }) => method === 'timon/notifications/data').map(({ params }) => params?.sources.tokens?.value);
  assert.deepEqual(received(), [], 'nothing before the page is ready to hear it');
  await say({ jsonrpc: '2.0', id: 1, method: 'ui/initialize', params: {} });
  await say({ jsonrpc: '2.0', method: 'ui/notifications/initialized' });
  assert.deepEqual(received(), [{ total: 1 }]);
  assert.equal(card.facts()[1], 'Live');
  assert.equal(card.shown(), 'Usage');

  live = figures({ tokens: { value: { total: 2 } }, 'acme-video/channel': {} });
  await page.moved({ source: 'quotas' });
  assert.equal(reads(), 1, 'a source it does not show asks for nothing');
  await page.moved({ source: 'tokens' });
  await page.moved({ widget: REPORT });
  assert.deepEqual(received(), [{ total: 1 }, { total: 2 }, { total: 2 }]);
  assert.equal(card.host.querySelector('iframe'), frame, 'the page is not loaded again');
  await card.close();
  await page.moved({ source: 'tokens' });
  assert.equal(reads(), 3, 'a card that left the screen reads nothing');
  page.stop();
});

test('a card moved in the page gives its figures to the page loaded again', async () => {
  rows = [{ ...filled(REPORT, 'Usage'), sources: ['tokens'] }];
  live = figures({ tokens: { value: { total: 1 } } });
  const page = await mountPackage();
  const card = await paint(page.cards.get(REPORT)!);
  const frame = card.host.querySelector('iframe') ?? assert.fail('no page');
  const figuresOnceReady = async () => {
    const inside = frame.contentWindow ?? assert.fail('no window');
    const posted: Array<{ method?: string; params?: Figures }> = [];
    inside.postMessage = ((message: { method?: string; params?: Figures }) => { posted.push(message); }) as typeof inside.postMessage;
    for (const data of [{ jsonrpc: '2.0', id: 1, method: 'ui/initialize', params: {} }, { jsonrpc: '2.0', method: 'ui/notifications/initialized' }]) {
      await React.act(async () => { window.dispatchEvent(new MessageEvent('message', { data, origin: 'null', source: inside })); });
    }
    await React.act(async () => { frame.dispatchEvent(new Event('load')); });
    return posted.filter(({ method }) => method === 'timon/notifications/data').map(({ params }) => params?.sources.tokens?.value);
  };
  assert.deepEqual(await figuresOnceReady(), [{ total: 1 }]);
  document.body.append(card.host);
  assert.deepEqual(await figuresOnceReady(), [{ total: 1 }]);
  assert.equal(card.host.querySelector('iframe'), frame, 'the page is still shown');
  await card.close();
  page.stop();
});

test('a card in a hidden tab reads nothing, and reads at once when it is back', async (t) => {
  let hidden = true;
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
  t.after(() => { Reflect.deleteProperty(document, 'hidden'); });
  rows = [{ ...filled(REPORT, 'Usage'), sources: ['tokens'] }];
  live = figures({ tokens: {} });
  const page = await mountPackage();
  const card = await paint(page.cards.get(REPORT)!);
  await page.moved({ source: 'tokens' });
  assert.equal(reads(), 0);
  hidden = false;
  await React.act(async () => { document.dispatchEvent(new Event('visibilitychange')); });
  await settle();
  assert.equal(reads(), 1);
  await card.close();
  page.stop();
});

test('a source that stopped is a problem for the header, with the age of its last value, and the card stays as it was', async () => {
  rows = [{ ...filled(REPORT, 'Usage'), sources: ['tokens'] }];
  const at = Date.now() - 2 * 3_600_000;
  const page = await mountPackage();
  const card = await paint(page.cards.get(REPORT)!);
  const says = async (readings: Record<string, Partial<Reading>> | null, problems: RegExp[], fresh?: string) => {
    live = readings && figures(readings);
    await page.moved({ source: 'tokens' });
    assert.equal(card.problems().length, problems.length, card.problems().join(' | '));
    problems.forEach((expected, index) => assert.match(card.problems()[index]!, expected));
    assert.match(card.facts()[0]!, /^Filled by Atlas/);
    assert.equal(card.facts()[1], fresh);
    assert.equal(card.shown(), 'Usage');
  };
  await says({ tokens: { status: 'failing', title: 'Channel', at } }, [/^“Channel” isn't answering\. Last value: 2 hr ago\.$/]);
  await says({ tokens: { status: 'off', title: null, at: null } }, [/^“tokens” isn't available: its plugin is off or was removed\. No value yet\.$/]);
  await says({ tokens: { status: 'denied', title: 'Channel', at: null } }, [/^You no longer have access to “Channel”\.$/]);
  await says({ tokens: { status: 'waiting', at: null } }, [], 'Getting the first values…');
  await says({ tokens: { at } }, [], 'Live');
  await says(null, [/^Timon isn't responding/], 'Last value: 2 hr ago.');
  await card.close();
  assert.deepEqual([card.facts(), card.problems()], [[], []], 'a card that left says nothing more');
  page.stop();
});

test('values an agent sends have their own age, beside the page\'s', async () => {
  rows = [filled(REPORT, 'Visits')];
  live = { data: { sources: {}, values: { visits: 12 }, valuesAt: Date.now() - 2 * 60_000 }, refreshSeconds: null };
  const page = await mountPackage();
  const card = await paint(page.cards.get(REPORT)!);
  assert.match(card.facts()[0]!, /^Filled by Atlas · 5 min/);
  assert.match(card.facts()[1]!, /^Last value: 2 min/);
  assert.ok(card.dates()[1]);
  await card.close();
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
  await card.menu('Rename or edit');
  await card.type('Evening report');
  await card.click('Save');
  assert.equal(rows[0]?.title, 'Evening report');
  assert.ok(!card.host.querySelector('form'), 'the settings fold back once saved');

  await card.menu('Rename or edit');
  await card.click('Empty');
  await card.click('Delete for good');
  assert.deepEqual(asked, ['Empty “Evening report”?', 'Delete “Evening report”?']);
  assert.equal(rows[0]?.status, 'filled', 'a no changes nothing');

  yes = true;
  await card.click('Empty');
  assert.ok(!card.host.querySelector('iframe'), 'an empty widget shows no page');
  assert.match(card.host.textContent ?? '', /This widget is empty/);
  await card.menu('Rename or edit');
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
