/**
 * The pages that place the daemon's settings one by one: a number typed in the
 * unit shown and saved in the daemon's, a fold or a sub-page a search opens by
 * itself, a setting the page does not know still on screen.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import type { ReactElement } from 'react';
import type { KeyRowsValue } from '../settings-key-rows';
import type { Setting } from '../settings-row';

type Env = { React: typeof import('react'); render: (element: ReactElement) => Promise<void> };

async function withDom(run: (env: Env) => Promise<void>): Promise<void> {
  const { JSDOM } = await import('jsdom');
  const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost/', pretendToBeVisual: true });
  const saved = new Map<string, PropertyDescriptor | undefined>();
  const install = (key: string, value: unknown) => {
    if (!saved.has(key)) saved.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  };
  for (const key of ['window', 'document', 'navigator', 'HTMLElement', 'Element', 'Node', 'MutationObserver', 'getComputedStyle', 'requestAnimationFrame', 'cancelAnimationFrame', 'KeyboardEvent', 'MouseEvent', 'Event', 'CustomEvent', 'HTMLInputElement', 'HTMLButtonElement', 'DocumentFragment', 'FocusEvent', 'localStorage', 'sessionStorage']) {
    const value = (dom.window as unknown as Record<string, unknown>)[key];
    install(key, key === 'window' ? dom.window : typeof value === 'function' && /^[a-z]/.test(key) ? value.bind(dom.window) : value);
  }
  install('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  install('IS_REACT_ACT_ENVIRONMENT', true);
  install('fetch', async () => new Response('{}', { status: 404 }));
  const React = await import('react');
  install('React', React);
  const { createRoot } = await import('react-dom/client');
  const { setLocale } = await import('@/lib/i18n');
  setLocale('en');
  const root = createRoot(document.getElementById('root')!);
  try {
    await run({
      React,
      render: (element) => React.act(async () => { root.render(element); await new Promise((resolve) => setTimeout(resolve, 0)); }),
    });
  } finally {
    await React.act(async () => { root.unmount(); });
    for (const [key, descriptor] of saved) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
    dom.window.close();
  }
}

function setting(key: string, value: Setting['value'], more: Partial<Setting> = {}): Setting {
  return {
    key, type: typeof value === 'boolean' ? 'bool' : typeof value === 'number' ? 'int' : 'string', group: 'Resources', label: key,
    description: null, unit: null, advanced: false, value, default: value, source: 'default', overridden: false, ...more,
  };
}

function page(settings: readonly Setting[], more: Partial<KeyRowsValue> = {}) {
  const drafted: Array<[string, string]> = [];
  const value: KeyRowsValue = {
    rows: new Map(settings.map((one) => [one.key, one])), drafts: {}, saving: null, highlighted: null,
    onDraft: (key, draft) => { drafted.push([key, draft]); }, onSave: () => {}, ...more,
  };
  return { value, drafted };
}

const text = (): string => document.body.textContent ?? '';
const fold = (): HTMLButtonElement | undefined => Array.from(document.querySelectorAll<HTMLButtonElement>('button[aria-expanded]')).find((b) => b.textContent?.startsWith('Technical'));

async function type(React: Env['React'], input: HTMLInputElement, value: string): Promise<void> {
  const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')!.set!;
  await React.act(async () => { input.focus(); set.call(input, value); input.dispatchEvent(new window.Event('input', { bubbles: true })); });
  await React.act(async () => { input.blur(); });
}

test('capacity: day and night share a row, a size typed in GB is kept in MB, and a search opens the technical fold', async () => {
  await withDom(async ({ React, render }) => {
    const { KeyRowsProvider } = await import('../settings-key-rows');
    const { CapacityPage } = await import('./capacity-page');
    const settings = [
      setting('TIMON_DAY_MAX_PARALLEL', 3), setting('TIMON_MAX_PARALLEL', 8),
      setting('TIMON_DISK_MIN_FREE_MB', 2048), setting('DISPATCHER_INTERVAL_MS', 30_000), setting('TIMON_FROM_A_NEWER_DAEMON', 4),
    ];
    const draw = (value: KeyRowsValue) => render(React.createElement(KeyRowsProvider, { value }, React.createElement(CapacityPage)));
    const first = page(settings);
    await draw(first.value);
    const pair = Array.from(document.querySelectorAll<HTMLInputElement>('input')).filter((input) => / · (Day|Night)$/.test(input.getAttribute('aria-label') ?? ''));
    assert.deepEqual(pair.map((input) => input.value), ['3', '8']);

    const disk = document.querySelector<HTMLInputElement>('[data-setting="TIMON_DISK_MIN_FREE_MB"] input')!;
    assert.equal(disk.value, '2');
    await type(React, disk, '5');
    assert.deepEqual(first.drafted, [['TIMON_DISK_MIN_FREE_MB', '5120']]);

    assert.equal(fold()?.getAttribute('aria-expanded'), 'false');
    assert.doesNotMatch(text(), /TIMON_FROM_A_NEWER_DAEMON/);
    await draw(page(settings, { highlighted: 'DISPATCHER_INTERVAL_MS' }).value);
    assert.equal(fold()?.getAttribute('aria-expanded'), 'true');
    assert.equal(document.querySelector<HTMLInputElement>('[data-setting="DISPATCHER_INTERVAL_MS"] input')?.value, '30');
    assert.match(text(), /TIMON_FROM_A_NEWER_DAEMON/, 'a setting the page does not know is still there');
  });
});

test('night work: a job whose plugin is off has no row, and a search opens the page of its job', async () => {
  await withDom(async ({ React, render }) => {
    const { KeyRowsProvider } = await import('../settings-key-rows');
    const { NightPage } = await import('./night-page');
    const settings = [
      setting('TIMON_SCORE_ENABLED', true), setting('TIMON_SCORE_HOUR', 3), setting('TIMON_SCORE_MODEL', 'small'), setting('TIMON_SCORE_STALE_DAYS', 7),
    ];
    const draw = (value: KeyRowsValue) => render(React.createElement(KeyRowsProvider, { value }, React.createElement(NightPage, { grafts: null })));
    await draw(page(settings).value);
    assert.equal(document.querySelectorAll('[role="switch"]').length, 1);
    assert.equal(document.querySelector('[data-setting="TIMON_SCORE_STALE_DAYS"]'), null);
    await draw(page(settings, { highlighted: 'TIMON_SCORE_STALE_DAYS' }).value);
    assert.ok(document.querySelector('[data-setting="TIMON_SCORE_STALE_DAYS"]'));
  });
});

test('notifications: the announcements cannot be switched while the update check they come with is off', async () => {
  await withDom(async ({ React, render }) => {
    const { KeyRowsProvider } = await import('../settings-key-rows');
    const { NotificationsPage } = await import('./notifications-page');
    const { NOTICES_SETTING } = await import('@/lib/update-settings');
    const draw = (updatesEnabled: boolean) => render(React.createElement(KeyRowsProvider, { value: page([setting(NOTICES_SETTING, true)]).value },
      React.createElement(NotificationsPage, { grafts: null, updatesEnabled })));
    await draw(true);
    assert.equal(document.querySelector<HTMLButtonElement>('[role="switch"]')?.disabled, false);
    await draw(false);
    assert.equal(document.querySelector<HTMLButtonElement>('[role="switch"]')?.disabled, true);
  });
});

test('a delay kept in milliseconds is read and typed in the unit of its default', async () => {
  await withDom(async ({ React, render }) => {
    const { KeyRow, KeyRowsProvider } = await import('../settings-key-rows');
    const settings = [
      setting('TIMON_FALLBACK_COOLDOWN_MS', 9_000_000, { unit: 'ms', default: 18_000_000 }),
      setting('TIMON_BREAKER_STERILE_MS', 2000, { unit: 'ms' }),
      setting('TIMON_ODD_MS', 1500, { unit: 'ms' }),
    ];
    const { value, drafted } = page(settings);
    await render(React.createElement(KeyRowsProvider, { value }, settings.map((one) => React.createElement(KeyRow, { key: one.key, id: one.key }))));
    const field = (key: string) => document.querySelector<HTMLInputElement>(`[data-setting="${key}"] input`)!;
    assert.deepEqual(settings.map((one) => [field(one.key).value, field(one.key).getAttribute('aria-valuetext')]), [['2.5', '2.5 h'], ['2', '2 s'], ['1500', '1500 ms']]);
    await type(React, field('TIMON_FALLBACK_COOLDOWN_MS'), '3');
    assert.deepEqual(drafted, [['TIMON_FALLBACK_COOLDOWN_MS', '10800000']]);
  });
});
