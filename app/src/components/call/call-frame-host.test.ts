/**
 * The call's place in the app outlives the pages: going from one to another,
 * resizing or a crash of the bubble never mounts it again nor ends the call,
 * and without a call nothing at all is painted.
 */
import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { fakeMedia } from '@/lib/voice/call-media.fixture';
import type { CallBubbleOptions, CallCommands, CallView } from '@/lib/voice/contract';

const flush = () => new Promise((r) => setTimeout(r, 5));
const ref = { pluginId: 'acme', engineId: 'acme-voice' };
const commands: CallCommands = { hangUp() {}, setMuted() {}, interrupt() {}, restart() {}, openConversation() {} };
const view: CallView = {
  phase: 'live', activity: 'listening', muted: false, startedAt: 0, interlocutor: { agent: 'a', label: 'A', missionId: 'm1' },
  engine: { id: 'acme-voice', label: 'Acme', account: null }, turns: [], pendingRequests: 0, problem: null,
};

async function mount(t: TestContext) {
  const { JSDOM } = await import('jsdom');
  const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost/chat', pretendToBeVisual: true });
  const win = dom.window as unknown as Record<string, unknown>;
  let stop = async () => {};
  // First in line: the end of the call still needs the browser taken away below.
  t.after(() => stop());
  const { media, navigatorOf } = fakeMedia(t);
  for (const key of ['window', 'document', 'localStorage', 'HTMLElement', 'Element', 'Node', 'NodeFilter', 'Event', 'CustomEvent',
    'MouseEvent', 'KeyboardEvent', 'MutationObserver', 'getComputedStyle', 'HTMLInputElement', 'DocumentFragment', 'ShadowRoot',
    'requestAnimationFrame', 'cancelAnimationFrame']) media.install(key, win[key]);
  media.install('navigator', navigatorOf(dom.window.navigator));
  media.install('IS_REACT_ACT_ENVIRONMENT', true);
  const shadows: ShadowRoot[] = [];
  const attach = dom.window.Element.prototype.attachShadow;
  dom.window.Element.prototype.attachShadow = function (init) { const root = attach.call(this, init); shadows.push(root); return root; };

  const React = await import('react');
  media.install('React', React);
  const { createRoot } = await import('react-dom/client');
  const { announceAccount } = await import('@/lib/account-change');
  const { grantClientPermissions } = await import('@/lib/plugin-host/plugin-permissions');
  const { register, resetSlotsForTests } = await import('@/lib/plugin-host/slots');
  const { useCallBubble } = await import('@/lib/voice/bubble');
  const { recordCallDeclarations } = await import('@/lib/voice/destination');
  const { useShownConversation } = await import('@/lib/voice/shown');
  const lease = await import('@/lib/voice/lease');
  const { CallFrameHost } = await import('./call-frame-host');
  resetSlotsForTests();
  recordCallDeclarations([{ id: 'acme', label: 'Acme Calls', state: 'active', client: {}, voice: { engines: [{ id: 'acme-voice', runtime: 'page', egress: ['api.acme.com'] }] } }]);
  const revokes = [grantClientPermissions('acme', ['voice:engine', 'call:bubble']), grantClientPermissions('skin', ['call:bubble'])];
  register({ slot: 'voice.engine', pluginId: 'acme', voice: {
    id: 'acme-voice', label: 'Acme', languages: { codes: [], mode: 'auto' }, capabilities: { bargeIn: true, verbatim: true },
    availability: async () => ({ state: 'ready' }), start: async () => ({ say: async () => 'said', interrupt() {}, stop() {} }),
  } });
  const seen = { mounts: 0, unmounts: 0, paints: 0, broken: false };
  const h = React.createElement;
  const Product = () => {
    const bubble = useCallBubble();
    if (seen.broken) throw new Error('product');
    seen.paints += 1;
    React.useEffect(() => { seen.mounts += 1; return () => { seen.unmounts += 1; }; }, []);
    return h('p', { id: 'product' }, bubble.call.phase);
  };
  register({ slot: 'call.bubble', pluginId: 'acme', official: true, fallback: true }, Product);
  announceAccount('rom');

  const Chat = ({ missionId }: { missionId: string }) => {
    const shell = React.useRef<HTMLDivElement>(null);
    useShownConversation(shell, { missionId, draftKey: null });
    return h('div', { id: 'chat', ref: shell, 'data-chat-shell': '' },
      h('div', { id: 'old-card', 'data-perm-id': 'p0' }), h('div', { id: 'card', 'data-perm-id': 'p1' }), h('div', { 'data-message-actions': '' }, h('button', { id: 'actions' })),
      h('div', { 'data-composer-dock': '' }, h('div', { id: 'composer' })));
  };
  // What jsdom does not lay out: a part of the chat has a size when a test gives it one.
  const laidOut: Record<string, Rect> = { chat: { left: 0, top: 68, width: 1200, height: 732 } };
  dom.window.HTMLElement.prototype.getBoundingClientRect = function () {
    const { left, top, width, height } = laidOut[this.id] ?? { left: 0, top: 0, width: 0, height: 0 };
    return { left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON() {} };
  };
  const App = ({ path }: { path: string }) => h(React.Fragment, null,
    path.startsWith('/chat') ? h(Chat, { missionId: path === '/chat' ? 'm1' : 'm2' }) : h('main', { key: path }, path), h(CallFrameHost));
  const root = createRoot(document.getElementById('root')!);
  const act = (run: () => unknown) => React.act(async () => { await run(); await flush(); });
  const go = (path: string) => act(() => { root.render(h(App, { path })); });
  await go('/agents');
  stop = async () => {
    await React.act(async () => { root.unmount(); });
    for (const revoke of revokes) revoke();
    announceAccount(null);
    resetSlotsForTests();
    recordCallDeclarations([]);
  };
  const call = async () => {
    const opening: Array<ReturnType<typeof lease.callHost.open>> = [];
    await act(() => { opening.push(lease.callHost.open({ engine: ref })); });
    // Asked the first time only.
    await act(() => { button('Allow')?.click(); });
    const got = await opening[0];
    assert.ok(got);
    await act(() => { got.publish(view, commands); });
    return got;
  };
  const button = (label: string) => Array.from(document.querySelectorAll('button')).find((node) => node.textContent === label);
  const strip = () => ({ host: document.querySelector<HTMLElement>('[data-timon-call-guard]'), root: shadows.at(-1)! });
  const resize = (width: number, height: number) => act(() => {
    Object.assign(dom.window, { innerWidth: width, innerHeight: height });
    dom.window.dispatchEvent(new dom.window.Event('resize'));
  });
  return { React, dom, media, lease, register, seen, go, act, call, button, strip, resize, laidOut };
}

type Rect = { left: number; top: number; width: number; height: number };
const rect = (node: HTMLElement): Rect => ({ left: parseFloat(node.style.left), top: parseFloat(node.style.top), width: parseFloat(node.style.width), height: parseFloat(node.style.height) });

test('nothing is painted without a call, and the consent card comes before the microphone', async (t) => {
  const page = await mount(t);
  assert.equal(document.body.children.length, 1);
  assert.equal(document.getElementById('root')!.innerHTML, '<main>/agents</main>');
  await page.act(() => { void page.lease.callHost.open({ engine: ref }); });
  const card = document.querySelector('[role="dialog"]');
  assert.match(card?.textContent ?? '', /api\.acme\.com/);
  assert.match(card?.textContent ?? '', /Acme Calls/);
  assert.equal(page.media.streams.length, 0);
  assert.equal(page.strip().host, null);
  await page.act(() => { document.activeElement!.dispatchEvent(new page.dom.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
  assert.ok(!document.querySelector('[role="dialog"]'));
  assert.equal(page.media.streams.length, 0);
  assert.equal(page.lease.callHost.current(), null);
});

test('in its own conversation as on any page the call is the same sphere, which a change of page neither mounts again nor moves', async (t) => {
  const page = await mount(t);
  await page.resize(1200, 800);
  await page.go('/chat');
  const lease = await page.call();
  const stream = page.media.streams[0];
  const stage = () => document.querySelector<HTMLElement>('[data-timon-call-frame]')!;
  const [host, node] = [rect(page.strip().host!), stage()];
  assert.equal(node.dataset.timonCallFrame, 'sphere');
  assert.ok(page.strip().root.querySelector('.controls'));
  assert.match(node.querySelector(':scope > button')!.className, /pointer-events-auto.*cursor-grab/);
  const actions = () => Array.from(page.strip().root.querySelectorAll('.controls button'), (button) => (button as HTMLElement).dataset.action);
  assert.deepEqual(actions(), ['mute', 'end'], 'no way back to where the person already is');
  for (const path of ['/agents', '/chat?other', '/settings']) {
    await page.go(path);
    assert.deepEqual(actions(), ['mute', 'open', 'end'], path);
    assert.deepEqual(rect(page.strip().host!), host, path);
  }
  await page.go('/chat');
  assert.deepEqual(actions(), ['mute', 'end']);
  assert.ok(stage() === node);
  assert.deepEqual([page.seen.mounts, page.seen.unmounts], [1, 0]);
  assert.equal(page.lease.callHost.current(), lease);
  assert.equal(page.media.streams.length, 1);
  assert.equal(stream!.tracks[0]!.readyState, 'live');
  // Its page is kept in a tab that is not in front: the way there is worth offering again.
  page.laidOut.chat = { left: 0, top: 0, width: 0, height: 0 };
  await page.act(() => { page.lease.callHost.current()!.publish({ ...view, activity: 'speaking' }, commands); });
  assert.deepEqual(actions(), ['mute', 'open', 'end']);
});

const apart = (a: Rect, b: Rect) => a.left + a.width <= b.left || b.left + b.width <= a.left || a.top + a.height <= b.top || b.top + b.height <= a.top;

test('a first call opens off the composer, the last card and the last actions; a kept place is respected, whole in the window', async (t) => {
  const page = await mount(t);
  await page.resize(375, 667);
  document.documentElement.style.setProperty('--timon-topbar-h', '56px');
  Object.assign(page.laidOut, {
    chat: { left: 0, top: 56, width: 375, height: 611 }, 'old-card': { left: 8, top: 60, width: 359, height: 130 },
    card: { left: 8, top: 250, width: 359, height: 260 }, actions: { left: 8, top: 214, width: 359, height: 24 }, composer: { left: 8, top: 540, width: 359, height: 119 },
  });
  await page.go('/chat');
  await page.call();
  const opened = rect(page.strip().host!);
  assert.ok(opened.top >= 56, 'under the top bar');
  for (const part of ['card', 'actions', 'composer']) assert.ok(apart(opened, page.laidOut[part]!), part);
  assert.equal(localStorage.getItem('timon.calls.frame'), null, 'nothing is kept until the person puts it somewhere');

  await page.act(() => { page.lease.hangUpCall(); });
  localStorage.setItem('timon.calls.frame', JSON.stringify({ v: 1, x: 0.5, y: 1, size: 300 }));
  await page.call();
  const kept = rect(page.strip().host!);
  assert.deepEqual([kept.width, kept.left + kept.width / 2, kept.top + kept.height], [300, 187.5, 667 - 8]);
});

test('a plugin that sends the page elsewhere goes through the router during a call: a full load would hang up', async (t) => {
  const page = await mount(t);
  const { clientContext } = await import('@/lib/plugin-host/loader');
  const { NAVIGATE_EVENT } = await import('@/lib/navigate-proposals');
  const asked: unknown[] = [];
  window.addEventListener(NAVIGATE_EVENT, (event) => { asked.push((event as CustomEvent).detail); });
  const plugin = clientContext('fixture', []);
  t.after(() => plugin.dispose());
  plugin.navigate('#loaded');
  assert.equal(window.location.hash, '#loaded');
  assert.deepEqual(asked, []);
  await page.call();
  plugin.navigate('/agents?a=1#b');
  assert.deepEqual(asked, ['/agents?a=1#b']);
});

test('while a call is on, a page opens in place, and a full load waits for the person', async (t) => {
  const [navigation, NodeEvent] = [new EventTarget(), Event];
  const page = await mount(t);
  Object.assign(page.dom.window, { navigation });
  const { NAVIGATE_EVENT } = await import('@/lib/navigate-proposals');
  const { answerConfirmsForTests } = await import('@/components/confirm-dialog/confirm-dialog-context');
  const routed: unknown[] = [];
  const questions: string[] = [];
  let yes = false;
  window.addEventListener(NAVIGATE_EVENT, (event) => { routed.push((event as CustomEvent).detail); });
  answerConfirmsForTests((request) => { questions.push(request.title); return yes; });
  t.after(() => answerConfirmsForTests(null));

  // What a plugin page draws: a bare `<a>`, no router behind it.
  const link = document.body.appendChild(document.createElement('a'));
  link.href = '/dashboard';
  const click = () => {
    const event = new page.dom.window.MouseEvent('click', { bubbles: true, cancelable: true, button: 0 });
    link.dispatchEvent(event);
    return event.defaultPrevented;
  };
  const load = async (path: string, more: Record<string, unknown> = {}) => {
    // Node's `Event`: what the stand-in `EventTarget` accepts, unlike the window's.
    const event = Object.assign(new NodeEvent('navigate', { cancelable: true }), {
      navigationType: 'push', destination: { url: new URL(path, window.location.href).href, sameDocument: false },
      hashChange: false, downloadRequest: null, formData: null, ...more,
    });
    await page.act(() => { navigation.dispatchEvent(event); });
    return event.defaultPrevented;
  };
  assert.equal(await load('/ui-gallery'), false, 'without a call the browser is left alone');
  await page.call();

  await page.act(() => { assert.equal(click(), true); });
  assert.deepEqual(routed, ['/dashboard']);

  const restored: boolean[] = [];
  window.addEventListener('pageshow', (event) => { restored.push((event as PageTransitionEvent).persisted); });
  assert.equal(await load('/ui-gallery'), true);
  assert.deepEqual(questions, ['Reload Timon and end the call?']);
  assert.ok(page.lease.callHost.current(), 'no is no: the call goes on');
  assert.deepEqual(restored, [true], 'Next forgets the load it was refused, and can ask for it again');
  for (const [path, more] of [['/api/files/x', {}], ['https://example.com/', {}], ['/ui-gallery', { navigationType: 'reload' }], ['/ui-gallery', { downloadRequest: 'a.txt' }]] as const) {
    assert.equal(await load(path, more), false, path);
  }
  assert.equal(questions.length, 1);

  yes = true;
  assert.equal(await load('/ui-gallery'), true);
  assert.equal(page.lease.callHost.current(), null);
  assert.equal(await load('/ui-gallery'), false, 'the load that was chosen goes through');
});

test('a bubble that crashes gives way to the product one, and one with nothing left keeps a sphere to hang up from; the call goes on', async (t) => {
  const page = await mount(t);
  t.mock.method(console, 'error', () => {});
  page.register({ slot: 'call.bubble', pluginId: 'skin' }, () => { throw new Error('skin'); });
  const lease = await page.call();
  assert.equal(document.getElementById('product')?.textContent, 'live');
  // The state of the microphone is the core's, whatever the plugin publishes.
  await page.act(() => { lease.setMuted(true); });
  assert.match(page.strip().root.textContent ?? '', /Microphone muted/);
  // The account comes after the service, which it can neither replace nor hide.
  await page.act(() => { lease.publish({ ...view, engine: { ...view.engine, account: 'Work' } }, commands); });
  assert.equal(page.strip().root.querySelector('.mic')?.getAttribute('title'), 'Microphone muted · api.acme.com · Work');
  assert.throws(() => lease.publish({ ...view, interlocutor: null as never }, commands));
  page.seen.broken = true;
  await page.act(() => { lease.publish({ ...view, activity: 'speaking' }, commands); });
  assert.equal(document.getElementById('product'), null);
  assert.match(document.querySelector('[data-timon-call-frame] > button')!.className, /radial-gradient/);
  assert.equal(page.strip().root.querySelector<HTMLElement>('.controls')!.dataset.shown, '');
  assert.equal(page.lease.callHost.current(), lease);
  await page.act(() => { page.strip().root.querySelector<HTMLButtonElement>('[data-action="end"]')!.click(); });
  assert.equal(page.media.streams[0]!.tracks[0]!.readyState, 'ended');
  assert.equal(page.strip().host, null);
  assert.ok(!document.querySelector('[data-timon-call-frame]'));
});

/** A page whose call is on screen as a sphere: its geometry, its parts, and the gestures a person makes on it. */
async function floating(t: TestContext) {
  const page = await mount(t);
  await page.resize(1200, 800);
  const lease = await page.call();
  const stage = () => document.querySelector<HTMLElement>('[data-timon-call-frame]')!;
  const grab = () => stage().querySelector<HTMLButtonElement>(':scope > button')!;
  const controls = () => page.strip().root.querySelector<HTMLElement>('.controls')!;
  const fire = (node: EventTarget, type: string, more: Record<string, unknown> = {}) => {
    const { clientX, clientY, detail, ...rest } = more;
    const event = new page.dom.window.MouseEvent(type, { bubbles: true, composed: true, cancelable: true, button: 0, clientX: clientX as number, clientY: clientY as number, detail: detail as number });
    Object.assign(event, { pointerId: 1, isPrimary: true, pointerType: 'mouse', ...rest });
    node.dispatchEvent(event);
    return event;
  };
  const wheel = (node: EventTarget, deltaY: number, more: WheelEventInit = {}) => {
    const event = new page.dom.window.WheelEvent('wheel', { bubbles: true, composed: true, cancelable: true, deltaY, ...more });
    node.dispatchEvent(event);
    return event;
  };
  const key = (name: string, more: KeyboardEventInit = {}) =>
    page.act(() => { grab().dispatchEvent(new page.dom.window.KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true, ...more })); });
  /** Past the end of a wheel gesture. */
  const settled = () => page.act(() => new Promise((r) => setTimeout(r, 700)));
  return { ...page, lease, hangUp: page.lease.hangUpCall, stage, grab, controls, fire, wheel, key, settled, host: () => rect(page.strip().host!) };
}
const centre = (box: ReturnType<typeof rect>) => [box.left + box.width / 2, box.top + box.height / 2].map(Math.round);

test('the call is the sphere alone, with a mark only while the microphone is muted', async (t) => {
  const page = await floating(t);
  assert.equal(page.stage().dataset.timonCallFrame, 'sphere');
  assert.deepEqual(rect(page.stage()), page.host());
  assert.equal(page.host().width, 192);
  assert.match(page.stage().className, /pointer-events-none/, 'the corners belong to the page');
  assert.match(page.grab().className, /pointer-events-auto.*rounded-full/);
  assert.equal(page.controls().dataset.shown, undefined);
  const mark = () => page.strip().root.querySelector<HTMLElement>('.mic');
  assert.equal(mark(), null);
  assert.equal(page.strip().root.querySelector('.sr')!.textContent, 'Microphone on · api.acme.com', 'a screen reader still hears it');
  await page.act(() => { page.lease.setMuted(true); });
  assert.equal(mark()!.title, 'Microphone muted · api.acme.com');
  await page.act(() => { page.lease.setMuted(false); });
  assert.equal(mark(), null);
});

test('one call is one sphere: opening, going on with another account, a drag and the hang-up leave no copy', async (t) => {
  const page = await floating(t);
  const node = page.stage();
  const count = () => ['[data-timon-call-frame]', '[data-timon-call-guard]', '#product'].map((part) => document.querySelectorAll(part).length);
  const alone = (when: string) => {
    assert.deepEqual(count(), [1, 1, 1], when);
    assert.ok(page.stage() === node, `${when}: the same sphere`);
    assert.deepEqual([page.seen.mounts, page.seen.unmounts], [1, 0], when);
  };
  alone('opened');
  const changes: Array<Partial<CallView>> = [
    { phase: 'connecting', engine: { ...view.engine, account: 'First' } },
    { phase: 'connecting', engine: { ...view.engine, account: 'Second' } },
    { phase: 'live', engine: { ...view.engine, account: 'Second' } },
    { activity: 'speaking' },
  ];
  for (const change of changes) {
    await page.act(() => { page.lease.publish({ ...view, ...change }, commands); });
    alone(JSON.stringify(change));
  }
  for (const left of [300, 600]) {
    const [x, y] = centre(page.host());
    await page.act(() => { page.fire(page.grab(), 'pointerdown', { clientX: x, clientY: y }); });
    await page.act(() => { page.fire(window, 'pointermove', { clientX: left, clientY: 300 }); });
    await page.act(() => { page.fire(window, 'pointerup', { clientX: left, clientY: 300 }); });
    // The call goes on after the drop: this is when a copy used to stay behind.
    await page.act(() => { page.lease.publish({ ...view, activity: left === 300 ? 'hearing' : 'speaking' }, commands); });
    alone(`dropped at ${left}`);
  }
  assert.equal(page.media.streams.length, 1, 'one microphone');
  await page.act(() => { page.hangUp(); });
  assert.deepEqual(count(), [0, 0, 0]);
});

test('the pointer, the focus or a finger brings the controls, which leave after a while', async (t) => {
  const page = await floating(t);
  const shown = () => page.controls().dataset.shown === '';
  const group = page.controls().parentElement!;
  await page.act(() => { page.fire(page.grab(), 'pointerover'); });
  assert.equal(shown(), true);
  assert.match(page.controls().textContent!, /^A/, 'who it is with');
  // On the way from the sphere to them.
  await page.act(() => { page.fire(page.grab(), 'pointerout'); });
  assert.equal(shown(), true);
  await page.act(() => { page.fire(group, 'pointerover'); });
  await page.settled();
  assert.equal(shown(), true);
  await page.act(() => { page.fire(group, 'pointerout'); });
  await page.settled();
  assert.equal(shown(), false);

  await page.act(() => { page.grab().focus(); });
  assert.equal(shown(), true);
  await page.act(() => { page.grab().blur(); });
  await page.settled();
  assert.equal(shown(), false);

  const tap = (node: EventTarget) => page.act(() => {
    for (const type of ['pointerover', 'pointerdown', 'pointerup', 'pointerout']) page.fire(node, type, { pointerType: 'touch', clientX: 5, clientY: 5 });
    page.fire(node, 'click', { detail: 1 });
  });
  await tap(page.grab());
  assert.equal(shown(), true);
  assert.ok(page.controls().querySelector('[data-action="mute"]'), 'a finger mutes from there');
  await tap(page.grab());
  assert.equal(shown(), false);
  await page.act(() => { page.lease.setMuted(true); });
  assert.equal(shown(), false);
  await tap(page.strip().root.querySelector('.mic')!);
  assert.equal(shown(), true, 'the mark brings them too, whatever lies over the sphere');
  await tap(document.body);
  assert.equal(shown(), false);
});

test('what needs the person keeps the controls on screen: a problem, a dialog over the sphere, a call that ended', async (t) => {
  const page = await floating(t);
  const shown = () => page.controls().dataset.shown === '';
  await page.act(() => { page.lease.publish({ ...view, problem: { code: 'network', message: 'No network' } as never }, commands); });
  assert.equal(shown(), true);
  assert.equal(page.controls().querySelector('[role="alert"]')!.textContent, 'No network');
  await page.act(() => { page.lease.publish(view, commands); });
  assert.equal(shown(), false);

  const dialog = document.createElement('div');
  let over: () => Element = page.grab;
  Object.assign(document, { elementFromPoint: () => over() });
  await page.act(() => { page.hangUp(); });
  const lease = await page.call();
  assert.equal(shown(), false);
  over = () => dialog;
  await page.act(async () => { document.body.append(dialog); await new Promise((r) => setTimeout(r, 40)); });
  assert.equal(shown(), true);
  over = page.grab;
  await page.act(async () => { dialog.remove(); await new Promise((r) => setTimeout(r, 40)); });
  assert.equal(shown(), false);

  await page.act(() => { lease.release(); });
  assert.equal(shown(), true);
  assert.ok(!document.querySelector('[data-timon-call-frame]'), 'there is no sphere left to move');
  assert.deepEqual(Array.from(page.controls().querySelectorAll('button'), (node) => node.dataset.action), ['restart', 'open', 'end']);
  assert.match(page.controls().textContent!, /ended/i);
});

test('a drag follows the pointer and stays in the window; a press that goes nowhere is a click', async (t) => {
  const page = await floating(t);
  const start = page.host();
  assert.equal(start.left + start.width, 1200 - 8);
  const paints = page.seen.paints;
  const press = (type: string, clientX: number, clientY: number) => page.act(() => { page.fire(page.grab(), type, { clientX, clientY }); });
  const [x, y] = [start.left + 60, start.top + 60];
  await press('pointerdown', x, y);
  await press('pointermove', x + 3, y);
  assert.deepEqual(page.host(), start);
  await press('pointerup', x + 3, y);
  assert.equal(localStorage.getItem('timon.calls.frame'), null);

  await press('pointerdown', x, y);
  await press('pointermove', x - 500, y - 100);
  assert.deepEqual([page.host().left, page.host().top].map(Math.round), [start.left - 500, start.top - 100]);
  assert.match(page.stage().style.transform, /^translate\(.+\) scale\(1\)$/, 'moved, not laid out again');
  await press('pointermove', -4000, y);
  assert.equal(page.host().left, 8);
  await press('pointermove', x - 700, y);
  await press('pointerup', x - 700, y);
  assert.equal(Math.round(page.host().left), start.left - 700, 'it stays where it was let go');
  assert.equal(page.stage().style.transform, '');
  assert.deepEqual(rect(page.stage()), page.host());
  assert.deepEqual([page.seen.paints, page.seen.mounts], [paints, 1], 'the sphere is never painted again for it');

  await page.resize(700, 420);
  const shrunk = page.host();
  assert.ok(shrunk.left >= 8 && shrunk.left + shrunk.width <= 692 && shrunk.top >= 8 && shrunk.top + shrunk.height <= 412);
  await page.resize(1200, 800);
  assert.ok(Math.abs(page.host().left - (start.left - 700)) < 0.01);
});

test('dropped on an empty place of the cockpit the sphere fills it, follows it, and has its own spot back once out or on another page', async (t) => {
  const page = await floating(t);
  const { aimedSlotPlace, reportSlotPlace } = await import('@/lib/island-slot-places');
  t.after(() => reportSlotPlace('free', null));
  const free = { left: 100, top: 100, width: 400, height: 300 };
  await page.act(() => reportSlotPlace('free', free));
  const start = page.host();
  const drag = async (to: [number, number]) => {
    const [x, y] = centre(page.host()) as [number, number];
    for (const [type, at] of [['pointerdown', [x, y]], ['pointermove', to]] as const) {
      await page.act(() => { page.fire(page.grab(), type, { clientX: at[0], clientY: at[1] }); });
    }
    const aimed = aimedSlotPlace();
    await page.act(() => { page.fire(page.grab(), 'pointerup', { clientX: to[0], clientY: to[1] }); });
    return aimed;
  };

  assert.equal(await drag([200, 200]), 'free', 'the place lights up under it');
  assert.equal(aimedSlotPlace(), null);
  assert.deepEqual(centre(page.host()), [300, 250]);
  assert.equal(page.host().width, 300 - 24);
  assert.equal(localStorage.getItem('timon.calls.frame'), null, 'its own spot is not the place\'s');

  await page.act(() => reportSlotPlace('free', { ...free, left: 500 }));
  assert.deepEqual(centre(page.host()), [700, 250], 'the grid was rearranged');
  await page.act(() => reportSlotPlace('free', null));
  assert.deepEqual(page.host(), start, 'on a page without it');
  await page.act(() => reportSlotPlace('free', free));
  assert.deepEqual(centre(page.host()), [300, 250], 'back on the cockpit');

  assert.equal(await drag([800, 500]), null);
  assert.deepEqual(centre(page.host()), [800, 500]);
  assert.equal(Math.round(page.host().width), Math.round(start.width), 'at the size it has on its own');
  assert.equal(localStorage.getItem('timon.calls.slot'), null);

  await drag([300, 250]);
  await page.key('ArrowRight');
  assert.notDeepEqual(centre(page.host()), [300, 250], 'the arrows take it out');
});

test('the wheel over the sphere resizes it around its centre, between its bounds, and leaves the page still', async (t) => {
  const page = await floating(t);
  await page.key('ArrowLeft', { shiftKey: true });
  for (let i = 0; i < 6; i += 1) { await page.key('ArrowLeft', { shiftKey: true }); await page.key('ArrowUp', { shiftKey: true }); }
  const start = page.host();
  const paints = page.seen.paints;
  await page.act(() => { assert.equal(page.wheel(page.grab(), -200).defaultPrevented, true); });
  await page.settled();
  const grown = page.host();
  assert.ok(grown.width > start.width * 1.2, String(grown.width));
  assert.deepEqual(centre(grown), centre(start));
  assert.deepEqual(rect(page.stage()), grown);
  // A pinch on a trackpad, over the mark or the controls as well.
  await page.act(() => { assert.equal(page.wheel(page.controls(), 10, { ctrlKey: true }).defaultPrevented, true); });
  await page.settled();
  assert.ok(page.host().width < grown.width);
  for (const [turn, most] of [[-240, 560], [240, 64]] as const) {
    await page.act(() => { for (let i = 0; i < 30; i += 1) page.wheel(page.grab(), turn); });
    await page.settled();
    assert.equal(page.host().width, most);
  }
  assert.equal(page.wheel(document.body, 100).defaultPrevented, false, 'the page scrolls again');
  assert.equal(page.seen.paints, paints);
  await page.key('+');
  await page.settled();
  const kept = page.host();
  assert.ok(kept.width > 64);
  await page.act(() => { page.hangUp(); });
  await page.call();
  assert.ok(Math.abs(page.host().width - kept.width) < 1 && Math.abs(page.host().left - kept.left) < 1, 'the next call is where the last one was left');
});

test('two fingers resize it, even with the second one beside it', async (t) => {
  const page = await floating(t);
  const start = page.host();
  const [x, y] = centre(start) as [number, number];
  const finger = (node: EventTarget, type: string, pointerId: number, clientX: number, clientY: number) =>
    page.act(() => { page.fire(node, type, { pointerType: 'touch', pointerId, isPrimary: pointerId === 1, clientX, clientY }); });
  await finger(page.grab(), 'pointerdown', 1, x, y);
  await finger(document.body, 'pointerdown', 2, x - 100, y);
  await finger(document.body, 'pointermove', 2, x - 200, y);
  assert.equal(Math.round(page.host().width), start.width * 2);
  await finger(document.body, 'pointerup', 2, x - 200, y);
  await finger(page.grab(), 'pointerup', 1, x, y);
  assert.equal(JSON.parse(localStorage.getItem('timon.calls.frame')!).size, start.width * 2);
  assert.equal(page.seen.mounts, 1);
});

test('a plugin that takes the bubble keeps a window with the bar of the core, or draws bare as the product does', async (t) => {
  const page = await floating(t);
  const skins: Array<() => void> = [];
  const wear = (bubble?: CallBubbleOptions) => page.act(() => {
    for (const off of skins.splice(0)) off();
    skins.push(page.register({ slot: 'call.bubble', pluginId: 'skin', bubble }, () => page.React.createElement('p', { id: 'skin' })) as unknown as () => void);
  });
  await wear();
  assert.equal(page.stage().dataset.timonCallFrame, 'window');
  assert.equal(page.stage().style.paddingTop, '36px');
  const start = page.host();
  assert.deepEqual([rect(page.stage()).left, rect(page.stage()).top, rect(page.stage()).width], [start.left, start.top, start.width], 'the bar lies on the window');
  assert.match(page.strip().root.textContent!, /api\.acme\.com/);
  const grip = page.strip().root.querySelector<HTMLButtonElement>('.grip')!;
  await page.act(() => { grip.dispatchEvent(new page.dom.window.KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, composed: true })); });
  assert.equal(page.host().left, start.left - 16);
  const bar = page.strip().root.querySelector<HTMLElement>('.strip')!;
  await page.act(() => { page.fire(bar, 'pointerdown', { clientX: 900, clientY: 600 }); page.fire(bar, 'pointermove', { clientX: 800, clientY: 600 }); page.fire(bar, 'pointerup', { clientX: 800, clientY: 600 }); });
  assert.equal(page.host().left, start.left - 116);
  await wear({ frame: 'none' });
  assert.equal(page.stage().dataset.timonCallFrame, 'sphere');
  assert.ok(page.stage().querySelector('#skin'));
  assert.ok(page.strip().root.querySelector('.controls'));
});
