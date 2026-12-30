/**
 * The setup card lists each prerequisite with ✅/❌, offers Allow and the exact
 * Settings path on macOS, the install commands on Linux, and stops polling once complete.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import type { ComputerSetup, ComputerUseLevel } from '@/lib/computer-use';

async function withDom<T>(run: (ctx: { React: typeof import('react'); root: import('react-dom/client').Root; doc: Document }) => Promise<T>): Promise<T> {
  const { JSDOM } = await import('jsdom');
  const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost/' });
  const saved = new Map<string, PropertyDescriptor | undefined>();
  const install = (key: string, value: unknown) => {
    if (!saved.has(key)) saved.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  };
  for (const key of ['window', 'document', 'navigator', 'HTMLElement', 'Node', 'Event', 'MouseEvent', 'KeyboardEvent']) {
    install(key, key === 'window' ? dom.window : (dom.window as unknown as Record<string, unknown>)[key]);
  }
  install('self', dom.window);
  install('IS_REACT_ACT_ENVIRONMENT', true);
  const React = await import('react');
  install('React', React);
  const { createRoot } = await import('react-dom/client');
  const root = createRoot(dom.window.document.getElementById('root')!);
  try {
    return await run({ React, root, doc: dom.window.document });
  } finally {
    await React.act(async () => root.unmount());
    for (const [key, desc] of saved) {
      if (desc) Object.defineProperty(globalThis, key, desc); else delete (globalThis as Record<string, unknown>)[key];
    }
  }
}

const mac = (checks: ComputerSetup['checks'], extra: Partial<ComputerSetup> = {}): ComputerSetup =>
  ({ reachable: true, platform: 'darwin', available: false, needsRestart: false, checks, ...extra });

test('setupIncomplete drives the polling: only a complete setup stops it', async () => {
  const { setupIncomplete } = await import('./computer-use-setup');
  assert.equal(setupIncomplete(mac({ desktop: 'ok', screen: 'ok', accessibility: 'ok', inputTool: 'ok' }, { available: true })), false);
  assert.equal(setupIncomplete(mac({ desktop: 'ok', screen: 'missing' })), true);
  // The accessibility tree is optional: polling goes on for a missing one, not for an unsupported one.
  assert.equal(setupIncomplete(mac({ desktop: 'ok', screen: 'ok', accessibility: 'ok', inputTool: 'ok', a11y: 'unsupported' }, { available: true })), false);
  assert.equal(setupIncomplete(mac({ desktop: 'ok', screen: 'ok', accessibility: 'ok', inputTool: 'ok', a11y: 'missing' }, { available: true })), true);
  assert.equal(setupIncomplete(mac({ desktop: 'ok', screen: 'ok' }, { needsRestart: true })), true);
  assert.equal(setupIncomplete({ reachable: false, platform: '', available: false, checks: { desktop: 'missing' }, needsRestart: false }), true);
});

test('macOS: a line per grant, Allow, the Settings path, and Restart once required', async () => {
  await withDom(async ({ React, root, doc }) => {
    const { ComputerUseSetupView } = await import('./computer-use-setup');
    const calls: string[] = [];
    const render = (setup: ComputerSetup) => React.act(async () => {
      root.render(React.createElement(ComputerUseSetupView, { setup, busy: false, onAllow: () => calls.push('allow'), onRestart: () => calls.push('restart') }));
    });
    await render(mac({ desktop: 'ok', accessibility: 'missing', screen: 'missing', inputTool: 'ok' }));
    const states = Array.from(doc.querySelectorAll('[data-computer-check-state]')).map((li) => li.getAttribute('data-computer-check-state'));
    assert.deepEqual(states, ['ok', 'missing', 'missing', 'ok']);
    const text = doc.body.textContent ?? '';
    assert.match(text, /Privacy & Security › Accessibility/);
    assert.match(text, /Privacy & Security › Screen Recording/);
    await React.act(async () => { (doc.querySelector('[data-computer-use-allow]') as HTMLElement).click(); });
    assert.deepEqual(calls, ['allow']);
    assert.ok(!doc.querySelector('[data-computer-use-restart]'));
    await render(mac({ desktop: 'ok', accessibility: 'ok', screen: 'ok', inputTool: 'ok' }, { needsRestart: true }));
    assert.ok(!doc.querySelector('[data-computer-use-allow]'));
    await React.act(async () => { doc.querySelector('[data-computer-use-restart] button')!.dispatchEvent(new (doc.defaultView as unknown as { MouseEvent: typeof MouseEvent }).MouseEvent('click', { bubbles: true })); });
    assert.deepEqual(calls, ['allow', 'restart']);
    await render(mac({ desktop: 'ok', accessibility: 'ok', screen: 'ok', inputTool: 'ok' }, { available: true }));
    assert.ok(doc.querySelector('[data-computer-use-ready]'));
  });
});

test('a missing macOS grant explains the stale entry; the reset button is local only', async () => {
  await withDom(async ({ React, root, doc }) => {
    const { ComputerUseSetupView } = await import('./computer-use-setup');
    const resets: string[] = [];
    const setup = mac({ desktop: 'ok', accessibility: 'missing', screen: 'missing', inputTool: 'ok' });
    const render = (remoteName?: string) => React.act(async () => {
      root.render(React.createElement(ComputerUseSetupView, {
        setup, busy: false, onAllow: () => {}, onRestart: () => {}, onReset: (kind: string) => resets.push(kind), ...(remoteName ? { remoteName } : {}),
      }));
    });
    await render();
    assert.equal(doc.querySelectorAll('[data-computer-stale-hint]').length, 2);
    assert.match(doc.body.textContent ?? '', /remove Timon with −, then add it again/);
    await React.act(async () => { (doc.querySelector('[data-computer-use-reset="accessibility"]') as HTMLElement).click(); });
    await React.act(async () => { (doc.querySelector('[data-computer-use-reset="screen"]') as HTMLElement).click(); });
    assert.deepEqual(resets, ['accessibility', 'screen']);
    // The agent's side of a remote computer reads the hint but has no button: only a person there can reset.
    await render('MacBook');
    assert.equal(doc.querySelectorAll('[data-computer-stale-hint]').length, 2);
    assert.ok(!doc.querySelector('[data-computer-use-reset]'));
    // Granted: no hint.
    await React.act(async () => {
      root.render(React.createElement(ComputerUseSetupView, { setup: mac({ desktop: 'ok', accessibility: 'ok', screen: 'ok', inputTool: 'ok' }), busy: false, onAllow: () => {}, onRestart: () => {}, onReset: () => {} }));
    });
    assert.ok(!doc.querySelector('[data-computer-stale-hint]'));
  });
});

test('macOS: Repair permissions is offered while a grant is missing, and only on this computer', async () => {
  await withDom(async ({ React, root, doc }) => {
    const { ComputerUseSetupView } = await import('./computer-use-setup');
    const repairs: string[] = [];
    const render = (setup: ComputerSetup, remoteName?: string) => React.act(async () => {
      root.render(React.createElement(ComputerUseSetupView, {
        setup, busy: false, onAllow: () => {}, onRestart: () => {}, onReset: () => {}, onRepair: () => repairs.push('repair'), ...(remoteName ? { remoteName } : {}),
      }));
    });
    const missing = mac({ desktop: 'ok', accessibility: 'missing', screen: 'ok', inputTool: 'ok' });
    await render(missing);
    const text = doc.body.textContent ?? '';
    assert.match(text, /Accessibility/);
    await React.act(async () => { (doc.querySelector('[data-computer-use-repair]') as HTMLElement).click(); });
    assert.deepEqual(repairs, ['repair']);
    // Another computer's card: nothing acts on this one.
    await render(missing, 'MacBook');
    assert.ok(!doc.querySelector('[data-computer-use-repair]'));
    // Every grant given: no repair offered.
    await render(mac({ desktop: 'ok', accessibility: 'ok', screen: 'ok', inputTool: 'ok' }, { available: true }));
    assert.ok(!doc.querySelector('[data-computer-use-repair]'));
  });
});

test('Linux: install commands without xdotool, X11 message under Wayland, no Allow button', async () => {
  await withDom(async ({ React, root, doc }) => {
    const { ComputerUseSetupView } = await import('./computer-use-setup');
    const render = (checks: ComputerSetup['checks']) => React.act(async () => {
      root.render(React.createElement(ComputerUseSetupView, {
        setup: { reachable: true, platform: 'linux', available: false, needsRestart: false, checks }, busy: false, onAllow: () => {}, onRestart: () => {},
      }));
    });
    await render({ desktop: 'ok', session: 'ok', inputTool: 'missing' });
    const text = doc.body.textContent ?? '';
    for (const command of ['sudo apt install xdotool', 'sudo dnf install xdotool', 'sudo pacman -S xdotool']) assert.ok(text.includes(command), command);
    assert.ok(!doc.querySelector('[data-computer-use-allow]'));
    await render({ desktop: 'ok', session: 'unsupported', inputTool: 'missing' });
    assert.match(doc.body.textContent ?? '', /X11 session is required/);
  });
});

test('desktop not reachable: the only line is the desktop one, with its instruction', async () => {
  await withDom(async ({ React, root, doc }) => {
    const { ComputerUseSetupView } = await import('./computer-use-setup');
    await React.act(async () => {
      root.render(React.createElement(ComputerUseSetupView, {
        setup: { reachable: false, platform: '', available: false, needsRestart: false, checks: { desktop: 'missing' } }, busy: false, onAllow: () => {}, onRestart: () => {},
      }));
    });
    assert.equal(doc.querySelectorAll('[data-computer-check-state]').length, 1);
    assert.match(doc.body.textContent ?? '', /Open the Timon desktop app/);
  });
});

test('the journal lists time, action and result, shows refusals, and refreshes on demand', async () => {
  await withDom(async ({ React, root, doc }) => {
    const { ComputerJournalView } = await import('./computer-use-setup');
    let refreshed = 0;
    const render = (entries: Parameters<typeof ComputerJournalView>[0]['entries']) => React.act(async () => {
      root.render(React.createElement(ComputerJournalView, { entries, onRefresh: () => { refreshed += 1; } }));
    });
    await render([
      { id: 2, at: Date.now(), command: 'click', args: { x: 1, y: 2 }, result: 'ok', duration_ms: 5 },
      { id: 1, at: Date.now(), command: 'move', args: {}, result: 'computer_stopped', duration_ms: 1 },
    ]);
    const rows = Array.from(doc.querySelectorAll('[data-computer-journal-row]')).map((row) => row.textContent ?? '');
    assert.equal(rows.length, 2);
    assert.match(rows[0] ?? '', /click/);
    assert.match(rows[1] ?? '', /computer_stopped/);
    await React.act(async () => { (doc.querySelector('[data-computer-journal-refresh]') as HTMLElement).click(); });
    assert.equal(refreshed, 1);
    await render([]);
    assert.ok(doc.querySelector('[data-computer-journal-empty]'));
    assert.ok(!doc.querySelector('[data-computer-journal-row]'));
  });
});

test('the accessibility line explains what is missing, per system, and stays optional', async () => {
  await withDom(async ({ React, root, doc }) => {
    const { ComputerUseSetupView } = await import('./computer-use-setup');
    const render = (platform: string, checks: ComputerSetup['checks']) => React.act(async () => {
      root.render(React.createElement(ComputerUseSetupView, {
        setup: { reachable: true, platform, available: true, needsRestart: false, checks }, busy: false, onAllow: () => {}, onRestart: () => {},
      }));
    });
    await render('darwin', { desktop: 'ok', accessibility: 'ok', screen: 'ok', inputTool: 'ok', a11y: 'missing' });
    let text = doc.body.textContent ?? '';
    assert.match(text, /Accessibility tree/);
    assert.match(text, /without it the agent works from screenshots only/);
    assert.match(text, /Privacy & Security › Accessibility/);
    await render('linux', { desktop: 'ok', session: 'ok', inputTool: 'ok', a11y: 'missing' });
    assert.match(doc.body.textContent ?? '', /toolkit-accessibility true/);
    await render('win32', { desktop: 'ok', a11y: 'unsupported' });
    text = doc.body.textContent ?? '';
    assert.match(text, /Not available on this system for now/);
    assert.ok(doc.querySelector('[data-computer-use-ready]'), 'the setup stays ready without the tree');
    await render('linux', { desktop: 'ok', session: 'ok', inputTool: 'ok', a11y: 'ok' });
    assert.doesNotMatch(doc.body.textContent ?? '', /works from screenshots/);
  });
});

test('the level: three choices, the stored one pressed, a warning for read and for write, and nothing about applications', async () => {
  await withDom(async ({ React, root, doc }) => {
    const { ComputerUseLevelRow } = await import('./computer-use-level');
    const picked: string[] = [];
    const render = (value: ComputerUseLevel, shared = false) => React.act(async () => {
      root.render(React.createElement(ComputerUseLevelRow, { value, shared, onChange: (next: ComputerUseLevel) => { picked.push(next); } }));
    });
    const options = () => Array.from(doc.querySelectorAll('[data-choice="computer-use-level"] [data-option]'));
    await render('off');
    assert.deepEqual(options().map((b) => [b.getAttribute('data-option'), b.textContent, b.getAttribute('aria-pressed')]),
      [['off', 'Off', 'true'], ['read', 'Read', 'false'], ['write', 'Read and write', 'false']]);
    assert.ok(!doc.querySelector('[data-computer-use-warning]'));
    await React.act(async () => { (options()[2] as HTMLElement).click(); });
    assert.deepEqual(picked, ['write']);
    await render('read');
    assert.match(doc.querySelector('[data-computer-use-warning="read"]')?.textContent ?? '', /can read whatever is open/);
    assert.ok(!doc.querySelector('[data-computer-use-shared-note]'));
    await render('write', true);
    assert.match(doc.querySelector('[data-computer-use-warning="write"]')?.textContent ?? '', /nothing asks you to confirm/);
    assert.ok(doc.querySelector('[data-computer-use-shared-note]'), 'a shared computer keeps its own list');
  });
});

test('the journal names a change of level in words, and any other command as it is', async () => {
  await withDom(async () => {
    const { journalCommand } = await import('./computer-use-setup');
    assert.equal(journalCommand('level', { level: 'write' }), 'Access set to: Read and write');
    assert.equal(journalCommand('level', { level: 'other' }), 'level');
    assert.equal(journalCommand('click'), 'click');
  });
});

test('the card names the engine in use before any task, and the legacy one says what it cannot do', async () => {
  await withDom(async ({ React, root, doc }) => {
    const { ComputerUseSetupView } = await import('./computer-use-setup');
    const cua = (extra: Partial<NonNullable<ComputerSetup['cua']>>): NonNullable<ComputerSetup['cua']> =>
      ({ installed: true, version: '0.73.7', versionOk: true, updateAvailable: false, latestVersion: null, accessibility: null, screenRecording: null, ownerOk: null, ready: true, problem: null, ...extra });
    const render = (setup: ComputerSetup) => React.act(async () => {
      root.render(React.createElement(ComputerUseSetupView, { setup, busy: false, onAllow: () => {}, onRestart: () => {}, onCuaInstall: () => {} }));
    });
    const windows = (extra: Partial<ComputerSetup>): ComputerSetup => ({ reachable: true, platform: 'win32', available: true, needsRestart: false, checks: { desktop: 'ok' }, ...extra });
    const engine = () => doc.querySelector('[data-computer-engine]');

    await render(windows({ engine: 'cua', cua: cua({}) }));
    assert.equal(engine()?.getAttribute('data-computer-engine'), 'cua');
    assert.match(engine()?.textContent ?? '', /Engine in use: Cua Driver 0\.73\.7/);
    assert.doesNotMatch(engine()?.textContent ?? '', /cannot open applications/);

    // Not installed: the legacy engine is named with its limits, and the install is offered on the Cua line.
    await render(windows({ engine: 'legacy', cua: cua({ installed: false, version: null, versionOk: false, ready: false }) }));
    assert.equal(engine()?.getAttribute('data-computer-engine'), 'legacy');
    assert.match(engine()?.textContent ?? '', /Legacy engine.*cannot open applications/);
    assert.ok(doc.querySelector('[data-computer-cua-install]'));

    // Installed, but its daemon is down: the engine line names the legacy engine, and the cause is said once, on the Cua line.
    await render(windows({ engine: 'legacy', cua: cua({ ready: false, problem: { code: 'daemon_lost', message: 'gone', searched: [] } }) }));
    assert.equal(engine()?.getAttribute('data-computer-engine'), 'legacy');
    assert.equal(doc.querySelectorAll('[data-computer-cua-problem]').length, 1);
    assert.doesNotMatch(engine()?.textContent ?? '', /cua-driver doctor/);

    // Nothing is named while the desktop app does not answer.
    await render({ reachable: false, platform: '', available: false, checks: { desktop: 'missing' }, needsRestart: false, engine: 'legacy' });
    assert.equal(engine(), null);
  });
});

test('with Cua Driver the card names Cua, offers install, update and grant, and never acts by itself', async () => {
  await withDom(async ({ React, root, doc }) => {
    const { ComputerUseSetupView } = await import('./computer-use-setup');
    const calls: string[] = [];
    const cua = (extra: Partial<NonNullable<ComputerSetup['cua']>>): NonNullable<ComputerSetup['cua']> =>
      ({ installed: true, version: '0.73.7', versionOk: true, updateAvailable: false, latestVersion: null, accessibility: false, screenRecording: true, ownerOk: true, ready: false, problem: null, ...extra });
    const render = (c: ComputerSetup['cua'], remoteName?: string) => React.act(async () => {
      root.render(React.createElement(ComputerUseSetupView, {
        setup: mac({ desktop: 'ok', accessibility: 'missing', screen: 'missing', inputTool: 'ok' }, { cua: c }), busy: false, onAllow: () => calls.push('allow'), onRestart: () => {},
        onCuaInstall: () => calls.push('install'), onCuaUpdate: () => calls.push('update'), onCuaGrant: () => calls.push('grant'), ...(remoteName ? { remoteName } : {}),
      }));
    });
    // Absent: the only action is an install the person clicks.
    await render(cua({ installed: false, version: null, versionOk: false, accessibility: null, screenRecording: null, ownerOk: null }));
    assert.deepEqual(calls, []);
    await React.act(async () => { (doc.querySelector('[data-computer-cua-install]') as HTMLElement).click(); });
    assert.deepEqual(calls, ['install']);
    // Installed, one grant missing: the lines name Cua Driver, not Timon, and the Timon "Allow" is gone.
    await render(cua({ updateAvailable: true, latestVersion: '0.74.0' }));
    const text = doc.body.textContent ?? '';
    assert.match(text, /Accessibility, for Cua Driver/);
    assert.match(text, /Version 0\.74\.0 is available/);
    assert.ok(!doc.querySelector('[data-computer-use-allow]'));
    await React.act(async () => { (doc.querySelector('[data-computer-cua-grant]') as HTMLElement).click(); });
    assert.deepEqual(calls, ['install', 'grant']);
    // Ready: the card says so; a remote card has no button.
    await render(cua({ accessibility: true, ready: true }));
    assert.ok(doc.querySelector('[data-computer-use-ready]'));
    await render(cua({}), 'MacBook');
    assert.ok(!doc.querySelector('[data-computer-cua-grant]'));
  });
});

test('the card names why Cua Driver is down: the folders searched, or a daemon that does not start', async () => {
  await withDom(async ({ React, root, doc }) => {
    const { ComputerUseSetupView } = await import('./computer-use-setup');
    const win = (cua: NonNullable<ComputerSetup['cua']>): ComputerSetup => ({ reachable: true, platform: 'win32', available: true, needsRestart: false, checks: { desktop: 'ok' }, cua });
    const base: NonNullable<ComputerSetup['cua']> = { installed: true, version: '0.73.7', versionOk: true, updateAvailable: false, latestVersion: null, accessibility: null, screenRecording: null, ownerOk: null, ready: false, problem: null };
    const render = (cua: NonNullable<ComputerSetup['cua']>) => React.act(async () => {
      root.render(React.createElement(ComputerUseSetupView, { setup: win(cua), busy: false, onAllow: () => {}, onRestart: () => {}, onCuaInstall: () => {}, onCuaUpdate: () => {} }));
    });
    const searched = ['C:\\Users\\a\\AppData\\Local\\Programs\\Cua\\cua-driver\\bin\\cua-driver.exe', 'C:\\Users\\a\\AppData\\Local\\Programs\\trycua\\cua-driver-rs\\bin\\cua-driver.exe'];

    // Not found: the install button, and folded under it the paths looked at and the override.
    await render({ ...base, installed: false, version: null, versionOk: false, problem: { code: 'absent', message: 'x', searched } });
    const folded = doc.querySelector('[data-computer-cua-searched]') as HTMLDetailsElement;
    assert.ok(folded, 'the searched folders are offered');
    assert.equal(folded.open, false, 'folded until the person opens it');
    for (const path of searched) assert.ok((folded.textContent ?? '').includes(path), path);
    assert.match(folded.textContent ?? '', /TIMON_CUA_DRIVER/);
    assert.ok(doc.querySelector('[data-computer-cua-install]'));
    assert.ok(!doc.querySelector('[data-computer-cua-problem]'));

    // Installed and recent, daemon down: its own red line with cua-driver doctor; the install line stays green.
    await render({ ...base, problem: { code: 'daemon_lost', message: 'Cua Driver daemon did not start.', searched: [] } });
    assert.equal(doc.querySelector('[data-computer-cua-problem]')?.getAttribute('data-computer-cua-problem'), 'daemon_lost');
    assert.match(doc.body.textContent ?? '', /Cua Driver answers/);
    assert.match(doc.body.textContent ?? '', /cua-driver doctor/);
    assert.ok(!doc.querySelector('[data-computer-cua-searched]'));
    assert.ok(!doc.querySelector('[data-computer-use-ready]'));

    // Another refusal: the desktop's sentence is quoted.
    await render({ ...base, problem: { code: 'refused', message: 'Cua Driver telemetry could not be switched off; refusing to use it.', searched: [] } });
    assert.match(doc.body.textContent ?? '', /Timon cannot use Cua Driver: Cua Driver telemetry could not be switched off/);

    // Too old: the install line already says it, no second line.
    await render({ ...base, versionOk: false, problem: { code: 'version', message: 'old', searched: [] } });
    assert.ok(!doc.querySelector('[data-computer-cua-problem]'));
    assert.match(doc.body.textContent ?? '', /too old/);
  });
});
