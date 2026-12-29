import assert from 'node:assert/strict';
import test from 'node:test';
import { createFakeA11yBackend } from './computer-use-a11y-fake.js';
import { elementId } from './computer-use-a11y.js';
import type { SystemCommand } from './computer-use-input.js';
import { parseComputerRequest, parseTimonAccess, type AllowedApp, type TimonAccess } from './computer-use-protocol.js';
import { ComputerUseService } from './computer-use-service.js';
import {
  COVER_CSS, actInTimon, captureTimon, judgeTimonAction, keyEvents, sameWindow,
  type GuardAnswer, type GuardRequest, type SurfaceEvent, type TimonPage,
} from './computer-use-timon-surface.js';

const OWN_PID = 4321;
const WINDOW = '900';
const PROTECTED = { code: 'computer_timon_protected' };
const MARKER = { r: 255, g: 0, b: 254 };

/** A page 1000x500 whose left half is `act`, whose right half is reserved and whose bottom fifth is `see`. */
function fakePage(overrides: Partial<TimonPage> = {}) {
  const asked: GuardRequest[] = [];
  const sent: SurfaceEvent[] = [];
  const typed: string[] = [];
  const covers: string[] = [];
  const state = { covered: 0, focused: 0, keys: { ok: true } as GuardAnswer, blocked: false, marker: true };
  const at = (x: number, y: number): 'act' | 'see' | 'none' => (y >= 0.8 ? 'see' : x < 0.5 ? 'act' : 'none');
  const page: TimonPage = {
    windowId: WINDOW, title: 'Timon', focused: true, local: () => true,
    size: () => ({ width: 1000, height: 500 }), place: () => ({ x: 100, y: 50 }), covered: () => false,
    guard: async (request) => {
      asked.push(request);
      switch (request.op) {
        case 'point': { const seen = at(request.x, request.y); return seen === 'act' || seen === request.need ? { ok: true } : { ok: false, reason: 'reserved' }; }
        case 'arm': return request.points.every((point) => at(point.x, point.y) === 'act') ? { ok: true } : { ok: false, reason: 'reserved' };
        case 'disarm': return { ok: true, blocked: state.blocked };
        case 'keys': case 'arm-keys': return state.keys;
        case 'painted': return { ok: true };
      }
    },
    cover: async (css) => { covers.push(css); state.covered++; return async () => { state.covered--; }; },
    picture: async () => ({
      size: () => ({ width: 1000, height: 500 }),
      pixel: () => (state.marker && state.covered > 0 ? MARKER : { r: 20, g: 20, b: 20 }),
      encode: (maxWidth) => ({ data: Buffer.from([0xff, 0xd8, 1]), mimeType: 'image/jpeg', width: Math.min(1000, maxWidth), height: Math.round((Math.min(1000, maxWidth) * 500) / 1000) }),
    }),
    send: (event) => { sent.push(event); },
    insertText: async (text) => { typed.push(text); },
    focus: () => { state.focused++; },
    ...overrides,
  };
  return { page, asked, sent, typed, covers, state };
}

test('a window id is matched with and without the process macOS puts before it', () => {
  assert.equal(sameWindow({ windowId: '900' }, '900'), true);
  assert.equal(sameWindow({ windowId: '900' }, '4321:900'), true);
  assert.equal(sameWindow({ windowId: '900' }, '9001'), false);
});

test('a capture is kept only with the cover on it, and the cover always comes off', async () => {
  const good = fakePage();
  const shot = await captureTimon(good.page, 500);
  assert.deepEqual([shot.width, shot.height], [500, 250]);
  assert.deepEqual(good.covers, [COVER_CSS]);
  assert.equal(good.state.covered, 0);

  const bare = fakePage();
  bare.state.marker = false;
  await assert.rejects(captureTimon(bare.page, 500), PROTECTED, 'a picture without the marker is thrown away');
  assert.equal(bare.state.covered, 0);

  for (const page of [fakePage({ guard: async () => ({ ok: false, reason: 'unidentified' }) }), fakePage({ local: () => false }), fakePage({ picture: async () => null })]) {
    await assert.rejects(captureTimon(page.page, 500), PROTECTED);
    assert.equal(page.state.covered, 0);
  }
});

test('input lands only in a region open to the agent', async () => {
  const { page, sent, asked } = fakePage();
  await actInTimon(page, { kind: 'click', x: 0.25, y: 0.5, button: 'left', count: 1 });
  assert.deepEqual(sent.map((event) => event.type), ['mouseMove', 'mouseDown', 'mouseUp']);
  assert.deepEqual([sent[1]!, 'x' in sent[1]! && sent[1].x, 'y' in sent[1]! && sent[1].y].slice(1), [250, 250]);
  assert.deepEqual(asked.map((request) => request.op), ['point', 'arm', 'disarm']);
  sent.length = 0;

  await assert.rejects(actInTimon(page, { kind: 'click', x: 0.75, y: 0.5, button: 'left', count: 1 }), PROTECTED);
  await assert.rejects(actInTimon(page, { kind: 'click', x: 0.25, y: 0.9, button: 'left', count: 1 }), PROTECTED, 'see is not act');
  await assert.rejects(actInTimon(page, { kind: 'drag', fromX: 0.2, fromY: 0.5, toX: 0.8, toY: 0.5 }), PROTECTED, 'the end of a drag is judged too');
  await assert.rejects(actInTimon(page, { kind: 'click', x: 1.2, y: 0.5, button: 'left', count: 1 }), PROTECTED, 'outside the page');
  await assert.rejects(actInTimon(page, { kind: 'click', x: 0.25, y: 0.5, button: 'right', count: 1 }), PROTECTED, 'a native menu is no region');
  assert.deepEqual(sent, []);

  await actInTimon(page, { kind: 'scroll', x: 0.25, y: 0.9, deltaX: 0, deltaY: 300 });
  assert.deepEqual(sent.at(-1), { type: 'mouseWheel', x: 250, y: 450, deltaX: -0, deltaY: -300, canScroll: true });
});

test('a point under another native view, or a page of another Timon, is refused', async () => {
  for (const { page, sent } of [fakePage({ covered: () => true }), fakePage({ local: () => false })]) {
    await assert.rejects(actInTimon(page, { kind: 'click', x: 0.25, y: 0.5, button: 'left', count: 1 }), PROTECTED);
    assert.deepEqual(sent, []);
  }
});

test('an event the page held back is reported as refused, and the guard is always let go', async () => {
  const { page, state, asked } = fakePage();
  state.blocked = true;
  await assert.rejects(actInTimon(page, { kind: 'click', x: 0.25, y: 0.5, button: 'left', count: 1 }), PROTECTED);
  const failing = fakePage({ insertText: async () => { throw new Error('gone'); } });
  await assert.rejects(actInTimon(failing.page, { kind: 'type', text: 'x' }), /gone/);
  for (const seen of [asked, failing.asked]) assert.equal(seen.at(-1)?.op, 'disarm');
});

test('text and keys need a field the agent may write in, and no command of the app goes through', async () => {
  const { page, typed, sent, state } = fakePage();
  await actInTimon(page, { kind: 'type', text: 'hello' });
  assert.deepEqual(typed, ['hello']);
  await actInTimon(page, { kind: 'key', keys: 'Enter' });
  assert.deepEqual(sent.map((event) => event.type), ['keyDown', 'char', 'keyUp']);
  state.keys = { ok: false, reason: 'not-editable' };
  await assert.rejects(judgeTimonAction(page, { kind: 'type', text: 'x' }), PROTECTED);
  for (const keys of ['cmd+q', 'ctrl+shift+v', 'cmd+,', 'alt+F4', 'F5', 'ctrl+r']) assert.throws(() => keyEvents(keys), PROTECTED, keys);
  for (const keys of ['cmd+a', 'ctrl+c', 'shift+Tab', 'Escape', 'Down', 'a']) assert.ok(keyEvents(keys).length >= 2, keys);
});

test('the level sent by the daemon: absent is off, an unknown one is refused', () => {
  assert.equal(parseTimonAccess(undefined), 'off');
  assert.equal(parseTimonAccess(null), 'off');
  assert.equal(parseTimonAccess('protected'), 'protected');
  for (const value of ['on', true, 3, '']) assert.throws(() => parseTimonAccess(value));
});

// ── The service, with Timon in front of a simulated Mac ─────────────────────

const display = { width: 1440, height: 900, scaleFactor: 1 };
const TIMON: AllowedApp = { app: 'Timon', mode: 'foreground' };
const EDITOR = { bundle: 'com.apple.TextEdit', name: 'TextEdit', exe: 'TextEdit' };

function machine(level: TimonAccess, allowed: readonly AllowedApp[] = [TIMON], front: 'timon' | 'browser' = 'timon', pageOverrides: Partial<TimonPage> = {}) {
  const fake = fakePage(pageOverrides);
  const inputs: SystemCommand[] = [];
  const app = front === 'timon' ? { bundle: 'com.timon.desktop', name: 'Timon', exe: 'Timon' } : { bundle: 'com.google.Chrome', name: 'Google Chrome', exe: 'Google Chrome' };
  const pid = front === 'timon' ? OWN_PID : 77;
  const title = 'Timon beta - Agentic Workstation';
  const windowId = `${pid}:${front === 'timon' ? WINDOW : '55'}`;
  const bounds = { x: 0, y: 0, width: 1440, height: 900 };
  const listed = [
    { id: windowId, pid, title, app: app.name, bundle: app.bundle, focused: true, bounds },
    { id: '10:1', pid: 10, title: 'Untitled', app: EDITOR.name, bundle: EDITOR.bundle, focused: false, bounds },
  ];
  const pointers: unknown[] = [];
  const service = new ComputerUseService({
    platform: 'darwin', env: {}, display: () => display, cursor: () => ({ x: 0, y: 0 }),
    capture: async () => Buffer.from([0xff, 0xd8]), captureIsolated: async () => Buffer.from([0xff, 0xd8, 9]),
    screenPermission: () => 'granted', sleep: async () => {}, activeMs: 30,
    a11y: createFakeA11yBackend({ [windowId]: [{ path: '0', role: 'window', name: 'Allow', enabled: true, actions: ['press'], bounds }] }),
    ownPids: () => [OWN_PID], bundleId: () => 'com.timon.desktop',
    timon: { identity: { name: 'Timon', bundle: 'com.timon.desktop', exe: 'Timon' }, pages: () => (front === 'timon' ? [fake.page] : []) },
    onPointer: (event) => pointers.push(event),
    exec: async (command) => {
      const has = (text: string): boolean => command.args.some((arg) => arg.includes(text));
      if (has('const win = axGet($.AXUIElementCreateApplication(pid)')) return { stdout: JSON.stringify({ ...app, id: windowId, title, pid }) };
      if (has('kCGWindowAlpha')) return { stdout: JSON.stringify({ title, id: windowId, pid }) };
      if (has('kCGWindowListOptionOnScreenOnly') || has('CGWindowListCopyWindowInfo')) return { stdout: JSON.stringify(listed) };
      if (command.args.at(4)?.startsWith('[{"t":')) inputs.push(command);
      return { stdout: 'true\n' };
    },
  });
  const run = (command: string, args: Record<string, unknown> = {}, at: TimonAccess = level) =>
    service.handle('agent', parseComputerRequest(command, args), allowed, 'foreground', null, 'coder', at) as Promise<Record<string, unknown>>;
  return { ...fake, service, run, inputs, pointers, windowId };
}

test('off: Timon stays closed to the agent, its application allowed or not', async () => {
  const { run, inputs, sent, asked, service } = machine('off');
  for (const [command, args] of [
    ['screenshot', {}], ['screenshot', { windowId: `${OWN_PID}:${WINDOW}` }], ['click', { x: 5, y: 5 }], ['type', { text: 'x' }], ['key', { keys: 'Enter' }],
  ] as const) await assert.rejects(run(command, args), { code: 'computer_timon_page' }, command);
  assert.deepEqual([inputs, sent, asked], [[], [], []]);
  // What a caller that names no level gets.
  await assert.rejects(service.handle('agent', parseComputerRequest('screenshot', {}), [TIMON]), { code: 'computer_timon_page' });
});

test('protected: the agent works in Timon through its page, never through the real pointer', async () => {
  const { run, inputs, sent, typed, pointers, state } = machine('protected');
  await assert.rejects(run('click', { x: 100, y: 100 }), PROTECTED, 'no capture yet: the usual path keeps refusing');
  const shot = await run('screenshot', { maxWidth: 500 });
  assert.deepEqual([shot.width, shot.height, shot.window], [500, 250, { id: WINDOW, title: 'Timon', app: 'Timon' }]);
  await run('click', { x: 100, y: 100 });
  assert.deepEqual(sent.filter((event) => event.type === 'mouseDown').map((event) => ('x' in event ? [event.x, event.y] : null)), [[200, 200]]);
  assert.deepEqual(pointers.at(-1), { t: 'click', x: 300, y: 250, n: 1, virtual: true });
  await run('type', { text: 'note' });
  assert.deepEqual(typed, ['note']);
  await assert.rejects(run('click', { x: 400, y: 100 }), PROTECTED);
  await assert.rejects(run('click', { mark: 1 }), { code: 'mark_stale' });
  assert.deepEqual(await run('focus_window', { id: `${OWN_PID}:${WINDOW}` }), { focused: true });
  assert.equal(state.focused, 1);
  assert.deepEqual(inputs, []);
});

test('protected: the text of Timon is not read, in the app or in a browser', async () => {
  for (const front of ['timon', 'browser'] as const) {
    const { run, windowId } = machine('protected', [TIMON, { app: 'Google Chrome', mode: 'foreground' }], front);
    await assert.rejects(run('a11y_tree', { windowId }), PROTECTED, front);
    await assert.rejects(run('wait_for', { condition: 'element', query: 'Allow', windowId }), PROTECTED, front);
    await assert.rejects(run('a11y_action', { id: elementId(windowId, '0'), action: 'press' }), PROTECTED, front);
  }
});

test('protected: Timon in a browser stays refused, and so does a Timon the agent has no permission for', async () => {
  const browser = machine('protected', [{ app: 'Google Chrome', mode: 'foreground' }], 'browser');
  await assert.rejects(browser.run('screenshot'), PROTECTED);
  await assert.rejects(browser.run('click', { x: 5, y: 5 }), PROTECTED);
  const other = machine('protected', [{ app: 'TextEdit', mode: 'foreground' }]);
  await assert.rejects(other.run('screenshot'), (error: { code: string; app?: unknown }) => {
    assert.equal(error.code, 'computer_app_not_allowed');
    assert.deepEqual(error.app, { name: 'Timon', bundle: 'com.timon.desktop', exe: 'Timon', needs: 'foreground' }, 'the card may offer it at this level');
    return true;
  });
  assert.deepEqual(other.covers, []);
});

test('protected: a capture of another window ends the work in Timon, and a resized page needs a new capture', async () => {
  let width = 1000;
  const { run, sent } = machine('protected', [TIMON, { app: 'TextEdit', mode: 'foreground' }], 'timon', { size: () => ({ width, height: 500 }) });
  await run('screenshot');
  width = 800;
  await assert.rejects(run('click', { x: 10, y: 10 }), PROTECTED);
  await run('screenshot');
  await run('screenshot', { windowId: '10:1' });
  await assert.rejects(run('type', { text: 'x' }), PROTECTED, 'the keyboard is on Timon, reached by the usual path');
  assert.deepEqual(sent, []);
});

test('protected: an approval holds for the capture it was asked on', async () => {
  const { run, sent } = machine('protected');
  const click = { command: 'click', args: { x: 100, y: 100 } };
  await run('screenshot');
  const first = await run('prepare_action', click);
  assert.deepEqual([first.application, first.windowId, sent.length], ['Timon (com.timon.desktop)', WINDOW, 0]);
  await run('screenshot');
  await assert.rejects(run('confirmed_action', { ...click, approval: first.approval }), { code: 'computer_action_target_changed' });
  const next = await run('prepare_action', click);
  await run('confirmed_action', { ...click, approval: next.approval });
  assert.equal(sent.filter((event) => event.type === 'mouseDown').length, 1);
  await assert.rejects(run('prepare_action', { command: 'click', args: { x: 900, y: 100 } }), PROTECTED, 'nobody is asked to approve what would be refused');
});

test('a gesture limited to Timon lands in Timon only, and only while it is open to agents', async () => {
  const press = (id: string) => ({ command: 'a11y_action', args: { id: elementId(id, '0'), action: 'press' } });
  const full = machine('full', [TIMON, { app: 'TextEdit', mode: 'foreground' }]);
  assert.deepEqual(await full.run('timon_action', press(full.windowId)), { ok: true });
  await assert.rejects(full.run('timon_action', press('10:1')), { code: 'computer_action_denied' }, 'another application');
  await assert.rejects(full.run('timon_action', press(full.windowId), 'off'), { code: 'computer_action_denied' });
  // The title says Timon, the process does not: a page anyone can name so.
  const browser = machine('full', [{ app: 'Google Chrome', mode: 'foreground' }], 'browser');
  await assert.rejects(browser.run('timon_action', press(browser.windowId)), { code: 'computer_action_denied' });

  const guarded = machine('protected');
  await guarded.run('screenshot');
  await guarded.run('timon_action', { command: 'click', args: { x: 100, y: 100 } });
  assert.equal(guarded.sent.filter((event) => event.type === 'mouseDown').length, 1);
  await assert.rejects(guarded.run('timon_action', { command: 'click', args: { x: 900, y: 100 } }), PROTECTED, 'a reserved region stays reserved');
  assert.throws(() => parseComputerRequest('timon_action', { command: 'key', args: { keys: 'Enter' } }), 'keys keep their own rules');
});

test('full: Timon is an application like another, and still one the agent must be allowed', async () => {
  const { run, inputs, asked } = machine('full');
  await run('screenshot');
  await run('key', { keys: 'Enter' });
  assert.equal(inputs.length, 1, 'the usual engine acts');
  assert.deepEqual(asked, []);
  await assert.rejects(machine('full', []).run('screenshot'), { code: 'computer_app_not_allowed' });
  await assert.rejects(run('key', { keys: 'Enter' }, 'off'), { code: 'computer_timon_page' }, 'turned off again, the next command is refused');
});
