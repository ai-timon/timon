/**
 * Computer use, screen side: the status answer is read defensively, and the
 * human stop / resume only ever call the UI proxy (never an agent command).
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  COMPUTER_UNREACHABLE, fetchComputerSetup, fetchComputerStatus, parseComputerSetup, parseComputerStatus, repairComputerPermissions, requestComputerPermissions,
  restartComputerApp, runComputerCuaGesture, sendComputerControl,
} from './computer-use';

test('parseComputerStatus carries the screen-locked wait only when the desktop says so', () => {
  assert.deepEqual(parseComputerStatus({ active: true, screenLocked: true }), { active: true, stopped: false, screenLocked: true });
  assert.deepEqual(parseComputerStatus({ active: true, screenLocked: 'yes' }), { active: true, stopped: false });
});

test('parseComputerStatus reads active, bare or wrapped in result', () => {
  assert.deepEqual(parseComputerStatus({ active: true }), { active: true, stopped: false });
  assert.deepEqual(parseComputerStatus({ ok: true, result: { active: true, stopped: true } }), { active: true, stopped: true });
  assert.deepEqual(parseComputerStatus({ active: 'yes' }), { active: false, stopped: false });
  assert.deepEqual(parseComputerStatus(null), { active: false, stopped: false });
});

test('status and controls go through the UI proxy; failures read as idle / refused', async () => {
  const calls: Array<{ url: string; method: string }> = [];
  const real = globalThis.fetch;
  let status = 200;
  globalThis.fetch = (async (url: string, init?: RequestInit) => {
    calls.push({ url, method: init?.method ?? 'GET' });
    return new Response(JSON.stringify({ active: true }), { status });
  }) as typeof fetch;
  try {
    assert.equal((await fetchComputerStatus()).active, true);
    assert.equal(await sendComputerControl('stop'), true);
    assert.equal(await sendComputerControl('resume'), true);
    status = 503; // desktop absent
    assert.equal((await fetchComputerStatus()).active, false);
    assert.equal(await sendComputerControl('stop'), false);
    globalThis.fetch = (async () => { throw new Error('offline'); }) as typeof fetch;
    assert.equal((await fetchComputerStatus()).active, false);
    assert.deepEqual(calls.slice(0, 3), [
      { url: '/api/ui/computer/status', method: 'GET' },
      { url: '/api/ui/computer/stop', method: 'POST' },
      { url: '/api/ui/computer/resume', method: 'POST' },
    ]);
  } finally {
    globalThis.fetch = real;
  }
});

test('the UI proxy only relays status, stop and resume, and refuses the agent commands', async () => {
  const { uiComputerPath } = await import('./computer-use');
  assert.equal(uiComputerPath('GET', 'status'), '/api/computer/status');
  for (const command of ['status', 'stop', 'resume', 'request_permissions', 'reset_permission', 'repair_permissions', 'cua_install', 'cua_update', 'cua_grant', 'restart_app']) {
    assert.equal(uiComputerPath('POST', command), `/api/computer/${command}`);
  }
  for (const command of ['click', 'type', 'key', 'screenshot', 'move', 'drag', 'scroll', 'wait', '..%2Fstatus', '']) {
    assert.equal(uiComputerPath('POST', command), null, command);
    assert.equal(uiComputerPath('GET', command), null, command);
  }
  assert.equal(uiComputerPath('GET', 'stop'), null);
  assert.equal(uiComputerPath('GET', 'resume'), null);
  // Setup commands change the machine: never a GET (a link or a prefetch could fire them).
  assert.equal(uiComputerPath('GET', 'request_permissions'), null);
  assert.equal(uiComputerPath('GET', 'restart_app'), null);
  assert.equal(uiComputerPath('GET', 'reset_permission'), null);
  assert.equal(uiComputerPath('GET', 'repair_permissions'), null);
  for (const command of ['cua_install', 'cua_update', 'cua_grant']) assert.equal(uiComputerPath('GET', command), null, command);
});

test('the UI status poll (GET) is relayed upstream as POST /api/computer/status, the only route the daemon has', async () => {
  const { uiComputerUpstream } = await import('./computer-use');
  assert.deepEqual(uiComputerUpstream('GET', 'status'), { method: 'POST', path: '/api/computer/status' });
  for (const command of ['status', 'stop', 'resume', 'request_permissions', 'reset_permission', 'restart_app']) {
    assert.deepEqual(uiComputerUpstream('POST', command), { method: 'POST', path: `/api/computer/${command}` });
  }
  assert.equal(uiComputerUpstream('GET', 'stop'), null);
  assert.equal(uiComputerUpstream('GET', 'click'), null);
});

test('parseComputerSetup keeps only known prerequisites and reads anything else as unreachable', () => {
  const setup = parseComputerSetup({ ok: true, result: { platform: 'darwin', available: false, needsRestart: true, checks: { desktop: 'ok', screen: 'missing', accessibility: 'ok', bogus: 'ok', inputTool: 'maybe' } } });
  assert.deepEqual(setup, { reachable: true, platform: 'darwin', available: false, needsRestart: true, checks: { desktop: 'ok', screen: 'missing', accessibility: 'ok' }, cua: null, engine: 'legacy' });
  const withCua = parseComputerSetup({ result: { platform: 'darwin', engine: 'cua', checks: { desktop: 'ok' }, cua: { installed: true, version: '0.73.7', versionOk: true, accessibility: true, screenRecording: false, ready: false } } });
  assert.equal(withCua.engine, 'cua');
  assert.equal(parseComputerSetup({ result: { checks: { desktop: 'ok' }, engine: 'other' } }).engine, 'legacy', 'an unknown engine name is not Cua');
  assert.equal(withCua.cua?.installed, true);
  assert.equal(withCua.cua?.screenRecording, false);
  assert.equal(withCua.cua?.ownerOk, null);
  assert.equal(withCua.cua?.problem, null);
  const down = parseComputerSetup({ result: { platform: 'win32', checks: { desktop: 'ok' }, cua: { installed: false, problem: { code: 'absent', message: 'not found', hint: 'h', searched: ['C:\\a\\cua-driver.exe', 7, '', 'x'.repeat(2000)] } } } });
  assert.deepEqual(down.cua?.problem, { code: 'absent', message: 'not found', searched: ['C:\\a\\cua-driver.exe'] });
  assert.equal(parseComputerSetup({ result: { platform: 'win32', checks: { desktop: 'ok' }, cua: { problem: { code: 'bogus', message: 'x' } } } }).cua?.problem, null, 'an unknown cause is dropped');
  assert.deepEqual(parseComputerSetup(null), COMPUTER_UNREACHABLE);
  assert.deepEqual(parseComputerSetup({ active: true }), COMPUTER_UNREACHABLE, 'an older desktop without checks');
});

test('the setup calls go through the UI proxy and fail soft', async () => {
  const real = globalThis.fetch;
  const calls: Array<{ url: string; method: string }> = [];
  let status = 200;
  globalThis.fetch = (async (url: string, init?: RequestInit) => {
    calls.push({ url, method: init?.method ?? 'GET' });
    return new Response(JSON.stringify({ checks: { desktop: 'ok' }, available: true }), { status });
  }) as typeof fetch;
  try {
    assert.equal((await fetchComputerSetup()).available, true);
    assert.equal(await requestComputerPermissions(), true);
    assert.equal(await restartComputerApp(), true);
    assert.equal(await repairComputerPermissions(), true);
    assert.equal(await runComputerCuaGesture('cua_install'), true);
    assert.deepEqual(calls, [
      { url: '/api/ui/computer/status', method: 'GET' },
      { url: '/api/ui/computer/request_permissions', method: 'POST' },
      { url: '/api/ui/computer/restart_app', method: 'POST' },
      { url: '/api/ui/computer/repair_permissions', method: 'POST' },
      { url: '/api/ui/computer/cua_install', method: 'POST' },
    ]);
    status = 503;
    assert.deepEqual(await fetchComputerSetup(), COMPUTER_UNREACHABLE);
    assert.equal(await requestComputerPermissions(), false);
    globalThis.fetch = (async () => { throw new Error('offline'); }) as typeof fetch;
    assert.equal(await restartComputerApp(), false);
    assert.equal(await repairComputerPermissions(), false);
  } finally {
    globalThis.fetch = real;
  }
});

test('the journal path is built for a named agent only, with a bounded limit and an encoded name', async () => {
  const { uiComputerJournalPath, uiComputerPath } = await import('./computer-use');
  assert.equal(uiComputerJournalPath('', 50), null);
  assert.equal(uiComputerJournalPath('a b&c', 9999), '/api/computer/journal?agent=a%20b%26c&limit=500');
  assert.equal(uiComputerJournalPath('tim', 0), '/api/computer/journal?agent=tim&limit=50');
  // `journal` is not a command of the generic relay: it has its own route.
  assert.equal(uiComputerPath('GET', 'journal'), null);
  assert.equal(uiComputerPath('POST', 'journal'), null);
});

test('the window commands never go through the UI proxy: they are the agent\'s', async () => {
  const { uiComputerPath } = await import('./computer-use');
  for (const command of ['list_windows', 'focus_window', 'open_app', 'a11y_tree']) assert.equal(uiComputerPath('POST', command), null, command);
});

test('the level is read defensively: anything but the three known ones is off', async () => {
  const { computerUseLevel } = await import('./computer-use');
  assert.deepEqual(['off', 'read', 'write'].map(computerUseLevel), ['off', 'read', 'write']);
  for (const value of [true, false, undefined, null, 'Write', 'full', 1]) assert.equal(computerUseLevel(value), 'off', String(value));
});

test('the allowed applications of a shared computer are normalised: bare names take the default mode, objects keep theirs, blanks and repeats go', async () => {
  const { normalizeAllowedApps, computerAppMode } = await import('./computer-use');
  assert.deepEqual(normalizeAllowedApps(['Notes', { app: 'Discord', mode: 'foreground' }, 'notes', ' ', 3, { app: 'Mail' }], 'background'), [
    { app: 'Notes', mode: 'background' }, { app: 'Discord', mode: 'foreground' }, { app: 'Mail', mode: 'background' },
  ]);
  assert.deepEqual(normalizeAllowedApps(undefined), []);
  assert.deepEqual(normalizeAllowedApps([{ app: 'TextEdit', mode: 'virtual' }, 'Notes'], 'virtual'), [{ app: 'TextEdit', mode: 'virtual' }, { app: 'Notes', mode: 'virtual' }]);
  assert.equal(computerAppMode('virtual'), 'virtual');
  assert.equal(computerAppMode('sideways'), 'foreground');
});

test('the default exclusions of a shared computer are the daemon\'s, name for name', async () => {
  const { readFileSync } = await import('node:fs');
  const { join } = await import('node:path');
  const { fileURLToPath } = await import('node:url');
  const { DEFAULT_EXCLUDED_APPS } = await import('./computer-use');
  const listed = (name: string, ...path: string[]): (string | undefined)[] => {
    const source = readFileSync(join(fileURLToPath(new URL('.', import.meta.url)), '..', '..', '..', 'orchestrator', 'src', ...path), 'utf8');
    const start = source.indexOf(`${name}: readonly string[] = Object.freeze([`);
    assert.ok(start > 0, `${name} is where this test reads it`);
    return [...source.slice(start, source.indexOf(']);', start)).matchAll(/'([^']+)'/g)].map((m) => m[1]);
  };
  // The shared list spreads the secret applications first.
  const daemon = [...listed('COMPUTER_SECRET_APPS', 'computer-use', 'level.ts'), ...listed('DEFAULT_SHARED_EXCLUDED_APPS', 'machines', 'computer-host.ts')];
  assert.deepEqual([...DEFAULT_EXCLUDED_APPS], daemon);
  assert.ok(daemon.includes('KeePassXC') && daemon.includes('Timon') && daemon.includes('gnome-terminal'));
});

test('excluded applications: the defaults when absent, the names once edited', async () => {
  const { DEFAULT_EXCLUDED_APPS, normalizeExcludedApps } = await import('./computer-use');
  assert.deepEqual(normalizeExcludedApps(undefined), [...DEFAULT_EXCLUDED_APPS]);
  assert.deepEqual(normalizeExcludedApps([' Slack ', 'slack', '', 3, 'Terminal']), ['Slack', 'Terminal']);
  assert.deepEqual(normalizeExcludedApps([]), [], 'an empty list a person chose stays empty');
});

test('the UI proxy forwards only a fixed kind for reset_permission', async () => {
  const { uiComputerBody } = await import('./computer-use');
  assert.deepEqual(uiComputerBody('reset_permission', { kind: 'screen', bundle: 'x' }), { kind: 'screen' });
  assert.deepEqual(uiComputerBody('reset_permission', { kind: 'accessibility' }), { kind: 'accessibility' });
  for (const raw of [null, {}, { kind: 'camera' }, { kind: ['screen'] }, 'screen']) assert.equal(uiComputerBody('reset_permission', raw), null);
});

test('the cursor settings go through the UI proxy only with known keys and values in range', async () => {
  const { uiComputerPath, uiComputerBody, cursorSettingsBody } = await import('./computer-use');
  assert.equal(uiComputerPath('POST', 'cursor_settings'), '/api/computer/cursor_settings');
  assert.equal(uiComputerPath('GET', 'cursor_settings'), null);
  assert.deepEqual(uiComputerBody('cursor_settings', { style: 'signature_arc', glideMs: 400, virtualDisplay: true }), { style: 'signature_arc', glideMs: 400, virtualDisplay: true });
  assert.deepEqual(cursorSettingsBody({}), {});
  for (const bad of [{ style: 'wild' }, { glideMs: 99_999 }, { displayWidth: 100 }, { displayHeight: 1080.5 }, { enabled: 'yes' }, { extra: 1 }, []]) {
    assert.equal(cursorSettingsBody(bad), null, JSON.stringify(bad));
  }
});
