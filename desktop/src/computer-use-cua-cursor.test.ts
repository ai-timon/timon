// The agent's Cua cursor and virtual display, against a fake Cua session. No real driver runs.
import assert from 'node:assert/strict';
import test from 'node:test';
import { CuaError, cuaProtocol, cuaSessionLabel, parseCuaVersion } from './computer-use-cua.js';
import {
  AgentCursor, AgentDisplay, DEFAULT_CURSOR_SETTINGS, cursorMotionArgs, frameOnDisplay, parseVirtualDisplay, resolveAgentCursorSettings,
  type CuaCaller,
} from './computer-use-cua-cursor.js';

function fakeSession(fail?: (tool: string) => boolean, data: (tool: string, args: Record<string, unknown>) => Record<string, unknown> | null = () => null) {
  const calls: Array<{ tool: string; args: Record<string, unknown> }> = [];
  const session: CuaCaller = {
    label: 'agent-ab12',
    call: async (tool, args = {}) => {
      calls.push({ tool, args });
      if (fail?.(tool)) throw new CuaError('refused', 'no', { tool });
      return { data: data(tool, args), text: '', images: [] };
    },
  };
  return { session, calls };
}

test('the agent cursor is on by default, natural, and on a virtual display only when asked', () => {
  const s = resolveAgentCursorSettings({}, null);
  assert.deepEqual(s, DEFAULT_CURSOR_SETTINGS);
  assert.equal(s.enabled, true);
  assert.equal(s.style, 'adaptive');
  assert.equal(s.virtualDisplay, false);
});

test('settings: environment over file over defaults, unreadable values ignored', () => {
  const file = JSON.stringify({ agentCursor: false, cursorStyle: 'signature_arc', cursorTiming: 'calm', cursorGlideMs: 99999, virtualDisplay: true, displayWidth: 100, displayHeight: 900 });
  const s = resolveAgentCursorSettings({ TIMON_COMPUTER_AGENT_CURSOR: '1', TIMON_COMPUTER_CURSOR_STYLE: 'wild' }, file);
  assert.equal(s.enabled, true);
  assert.equal(s.style, 'signature_arc');
  assert.equal(s.timing, 'calm');
  assert.equal(s.glideMs, 5000);
  assert.equal(s.virtualDisplay, true);
  assert.equal(s.displayWidth, 640);
  assert.equal(s.displayHeight, 900);
  assert.deepEqual(resolveAgentCursorSettings({}, '{broken'), DEFAULT_CURSOR_SETTINGS);
});

test('start shows the cursor, its badge and its motion on the session', async () => {
  const f = fakeSession();
  const cursor = new AgentCursor(f.session);
  assert.equal(await cursor.start(), true);
  assert.deepEqual(f.calls.map((c) => c.tool), ['set_agent_cursor_enabled', 'set_agent_cursor_badge', 'set_agent_cursor_motion']);
  assert.deepEqual(f.calls[0]?.args, { enabled: true });
  assert.deepEqual(f.calls[1]?.args, { show_session_label: true });
  assert.deepEqual(f.calls[2]?.args, { style: 'adaptive', timing: 'fixed', glide_duration_ms: 200 });
});

test('a disabled or refused cursor never throws and never moves anything', async () => {
  const off = fakeSession();
  const disabled = new AgentCursor(off.session, { ...DEFAULT_CURSOR_SETTINGS, enabled: false });
  assert.equal(await disabled.start(), false);
  await disabled.moveTo({ pid: 1, windowId: 2, x: 3, y: 4 });
  assert.equal(off.calls.length, 0);

  const bad = fakeSession((t) => t === 'set_agent_cursor_motion');
  const cursor = new AgentCursor(bad.session);
  assert.equal(await cursor.start(), false);
  assert.equal(cursor.visible, false);
});

test('moveTo only moves the overlay: window scope, never the real pointer', async () => {
  const f = fakeSession();
  const cursor = new AgentCursor(f.session);
  await cursor.start();
  f.calls.length = 0;
  await cursor.moveTo({ pid: 10, windowId: 20, x: 5, y: 6 });
  assert.deepEqual(f.calls, [{ tool: 'move_cursor', args: { target: { kind: 'window', pid: 10, window_id: 20 }, x: 5, y: 6 } }]);
});

test('stop hides the cursor once', async () => {
  const f = fakeSession();
  const cursor = new AgentCursor(f.session);
  await cursor.start();
  f.calls.length = 0;
  await cursor.stop();
  await cursor.stop();
  assert.deepEqual(f.calls, [{ tool: 'set_agent_cursor_enabled', args: { enabled: false } }]);
});

/** The cursor's whole life on each driver: shown, moved to a point, hidden. */
const TARGET = { kind: 'window', pid: 10, window_id: 20 };
const LEGACY_LIFE = [
  { tool: 'set_agent_cursor_enabled', args: { enabled: true } },
  { tool: 'set_agent_cursor_badge', args: { show_session_label: true } },
  { tool: 'set_agent_cursor_motion', args: { style: 'adaptive', timing: 'fixed', glide_duration_ms: 200 } },
  { tool: 'move_cursor', args: { target: TARGET, x: 5, y: 6 } },
  { tool: 'set_agent_cursor_enabled', args: { enabled: false } },
];
const modernLife = (move: { tool: string; args: Record<string, unknown> }) => [
  { tool: 'set_agent_cursor', args: { enabled: true, badge: { show_session_label: true } } },
  move,
  { tool: 'set_agent_cursor', args: { enabled: false } },
];
const LIVES: Array<[string, Array<{ tool: string; args: Record<string, unknown> }>]> = [
  ['0.73.7', LEGACY_LIFE],
  ['0.81.1', LEGACY_LIFE],
  ['0.82.0', LEGACY_LIFE],
  ['0.86.0', modernLife({ tool: 'click', args: { target: TARGET, x: 5, y: 6, button: 'none' } })],
  ['0.87.0', modernLife({ tool: 'hover', args: { target: TARGET, x: 5, y: 6 } })],
];
for (const [version, life] of LIVES) {
  test(`Cua Driver ${version}: the cursor is shown, moved and hidden with the tools of this version`, async () => {
    const f = fakeSession();
    const cursor = new AgentCursor({ ...f.session, protocol: cuaProtocol(parseCuaVersion(version)) });
    assert.equal(await cursor.start(), true);
    await cursor.moveTo({ pid: 10, windowId: 20, x: 5, y: 6 });
    await cursor.stop();
    assert.deepEqual(f.calls, life);
  });
}

test('a fixed glide is passed to the motion', () => {
  assert.deepEqual(cursorMotionArgs({ style: 'signature_arc', timing: 'fixed', glideMs: 800 }), { style: 'signature_arc', timing: 'fixed', glide_duration_ms: 800 });
});

test('the session label is the agent name alone', () => {
  assert.equal(cuaSessionLabel('mission-1234', 'timon-src.coder'), 'timon-src.coder');
  assert.equal(cuaSessionLabel('m1', 'a'.repeat(30)), 'a'.repeat(20));
  assert.equal(cuaSessionLabel('m1'), 'Timon');
  assert.equal(cuaSessionLabel('m1', '  !! '), 'Timon');
});

const DISPLAY = { display_id: 6, x: -1024, y: 0, width: 1024, height: 768 };

test('the virtual display is created once, windows are framed on it, and it is removed', async () => {
  const f = fakeSession(undefined, (tool, args) => (tool === 'agent_display' && args.action === 'create' ? DISPLAY : null));
  const display = new AgentDisplay(f.session);
  const placed = await display.place({ pid: 7, windowId: 8 }, { width: 5000, height: 400 });
  await display.place({ pid: 7, windowId: 9 });
  assert.equal(placed.id, 6);
  assert.equal(f.calls.filter((c) => c.tool === 'agent_display').length, 1);
  assert.deepEqual(f.calls[0]?.args, { action: 'create', name: 'Timon agent', width: 1920, height: 1080 });
  assert.deepEqual(f.calls[1], { tool: 'set_window_frame', args: { pid: 7, window_id: 8, x: -1024, y: 0, width: 1024, height: 400 } });
  assert.equal(f.calls[2]?.tool, 'set_window_frame');
  f.calls.length = 0;
  await display.release();
  await display.release();
  assert.deepEqual(f.calls, [{ tool: 'agent_display', args: { action: 'remove', display_id: 6 } }]);
  assert.equal(display.current, null);
});

test('a display answer without a position is a protocol error, and a refused removal does not throw', async () => {
  const bad = new AgentDisplay(fakeSession(undefined, () => ({ display_id: 1 })).session);
  await assert.rejects(bad.create(), (e: unknown) => e instanceof CuaError && e.code === 'protocol');
  assert.equal(parseVirtualDisplay(null), null);
  const refusing: CuaCaller = { label: 'x', call: async () => { throw new CuaError('daemon_lost', 'gone'); } };
  const again = new AgentDisplay(refusing);
  await assert.rejects(again.create());
  assert.deepEqual(frameOnDisplay({ id: 1, x: 0, y: 0, width: 100, height: 100 }), { x: 0, y: 0, width: 100, height: 100 });
});

test('a saved change keeps the file\'s other keys and is read back', async () => {
  const { mkdtempSync, readFileSync, writeFileSync, rmSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { writeAgentCursorSettings, readAgentCursorSettings } = await import('./computer-use-cua-cursor.js');
  const home = mkdtempSync(join(tmpdir(), 'timon-cursor-'));
  try {
    writeFileSync(join(home, 'computer-pointer.json'), JSON.stringify({ ghost: false, motionMs: 300 }));
    writeAgentCursorSettings(home, { style: 'signature_arc', virtualDisplay: true, displayWidth: 2560 });
    const file = JSON.parse(readFileSync(join(home, 'computer-pointer.json'), 'utf8'));
    assert.equal(file.ghost, false);
    assert.equal(file.motionMs, 300);
    const read = readAgentCursorSettings(home, {});
    assert.deepEqual([read.style, read.virtualDisplay, read.displayWidth, read.enabled], ['signature_arc', true, 2560, true]);
  } finally { rmSync(home, { recursive: true, force: true }); }
});
