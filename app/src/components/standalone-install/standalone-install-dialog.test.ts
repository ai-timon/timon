/**
 * The "Install as app" dialog, rendered: in a browser it says where to go and
 * keeps no dead button; on the desktop it names the app, checks the name,
 * installs through the daemon then the desktop, repairs a missing launcher,
 * asks once more before uninstalling, and shows the drafts an agent drew and
 * a file the person imported.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import type { StandaloneInstallView } from '@/lib/standalone-install';

Object.defineProperty(globalThis, 'React', { value: React, configurable: true, writable: true });

const ID = 'app_0123456789abcdef';
const ICON = 'data:image/svg+xml;base64,PHN2Zy8+';
const DRAFT = (n: number) => `data:image/svg+xml;base64,${Buffer.from(`<svg viewBox="0 0 8 8"><rect width="${n}" height="8"/></svg>`).toString('base64')}`;
const OFFER: StandaloneInstallView = { eligible: { pluginId: 'acme-mail', label: 'Mail', defaultName: 'Acme Mail', icon: ICON }, app: null, takenNames: ['Notes'] };
const INSTALLED: StandaloneInstallView = { ...OFFER, app: { id: ID, pluginId: 'acme-mail', name: 'My Mail', logo: ICON, available: true } };

type Desktop = {
  state: (id: string) => Promise<unknown>;
  install: (id: string) => Promise<unknown>;
  uninstall: (id: string) => Promise<unknown>;
  open: (id: string) => Promise<{ opened: boolean }>;
};

function fakeDesktop(state: { installed: boolean; launcherMissing?: boolean }) {
  const calls: string[] = [];
  const desktop: Desktop = {
    state: async (id) => { calls.push(`state ${id}`); return { supported: true, installed: state.installed, launcherMissing: state.launcherMissing ?? false, desktopShortcut: false, windowOpen: false }; },
    install: async (id) => { calls.push(`install ${id}`); state.installed = true; state.launcherMissing = false; return { status: 'installed', iconSource: 'logo' }; },
    uninstall: async (id) => { calls.push(`uninstall ${id}`); return { status: 'uninstalled', removed: 1, kept: 0 }; },
    open: async (id) => { calls.push(`open ${id}`); return { opened: true }; },
  };
  return { desktop, calls };
}

async function withDom(t: test.TestContext, desktop: Desktop | null, answer: (url: string, init?: RequestInit) => Response) {
  const { JSDOM } = await import('jsdom');
  const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost/plugins', pretendToBeVisual: true });
  if (desktop) Object.defineProperty(dom.window, 'timonDesktop', { value: { standaloneApps: desktop }, configurable: true });
  const fetches: { url: string; method: string; body: unknown }[] = [];
  const opened: string[] = [];
  Object.defineProperty(dom.window, 'open', { value: (url: string) => { opened.push(url); return null; }, configurable: true });
  const saved = new Map<string, PropertyDescriptor | undefined>();
  const globals: Record<string, unknown> = {
    fetch: async (url: string, init?: RequestInit) => {
      fetches.push({ url, method: init?.method ?? 'GET', body: init?.body ? JSON.parse(String(init.body)) : undefined });
      return answer(url, init);
    },
  };
  const elementClasses = Object.getOwnPropertyNames(dom.window).filter((k) => /^(HTML|SVG)\w*Element$/.test(k));
  for (const key of [...elementClasses, 'window', 'document', 'navigator', 'Element', 'Node', 'Event', 'MouseEvent', 'KeyboardEvent', 'FocusEvent', 'PointerEvent', 'CustomEvent', 'NodeFilter', 'MutationObserver', 'ResizeObserver', 'DocumentFragment', 'requestAnimationFrame', 'cancelAnimationFrame', 'getComputedStyle', 'File', 'Blob', 'IS_REACT_ACT_ENVIRONMENT', 'fetch']) {
    saved.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    const value = key in globals ? globals[key] : key === 'window' ? dom.window : key === 'IS_REACT_ACT_ENVIRONMENT' ? true : Reflect.get(dom.window, key);
    Object.defineProperty(globalThis, key, { value: value ?? class {}, configurable: true, writable: true });
  }
  const { createRoot } = await import('react-dom/client');
  const root = createRoot(dom.window.document.getElementById('root')!);
  const act = async (fn: () => unknown) => { await React.act(async () => { await fn(); }); };
  t.after(async () => {
    await act(() => root.unmount());
    // The dialog gives focus back on a timer: it must run while jsdom's events are still the globals.
    await new Promise((resolve) => setTimeout(resolve, 20));
    dom.window.close();
    for (const [key, d] of saved) { if (d) Object.defineProperty(globalThis, key, d); else Reflect.deleteProperty(globalThis, key); }
  });
  const doc = dom.window.document;
  const { StandaloneInstallDialog } = await import('./standalone-install-dialog');
  const changed: number[] = [];
  const render = (view: StandaloneInstallView) => act(() => root.render(React.createElement(StandaloneInstallDialog, {
    open: true, onOpenChange: () => {}, view, onChanged: () => changed.push(1),
  })));
  return { dom, doc, act, render, fetches, opened, changed };
}

const text = (doc: Document) => doc.body.textContent ?? '';

function button(doc: Document, label: string | RegExp): HTMLButtonElement | null {
  return (Array.from(doc.querySelectorAll('button')).find((b) => (typeof label === 'string' ? b.textContent === label : label.test(b.textContent ?? ''))) ?? null) as HTMLButtonElement | null;
}

async function type(act: (fn: () => unknown) => Promise<void>, input: HTMLInputElement, value: string): Promise<void> {
  await act(() => {
    const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), 'value')!.set!;
    setter.call(input, value);
    input.dispatchEvent(new window.Event('input', { bubbles: true }));
  });
}

test('in a browser the dialog says where to install, with no dead button; an installed app opens in a tab', async (t) => {
  const { doc, act, render, opened, fetches } = await withDom(t, null, () => Response.json({}));
  await render(OFFER);
  assert.match(text(doc), /Available in the desktop app/);
  assert.match(text(doc), /Open Timon's desktop app/);
  assert.equal(button(doc, 'Install'), null, 'no install button where nothing can be installed');
  assert.equal(doc.querySelector('input'), null, 'no form to fill for nothing');

  await render(INSTALLED);
  const tab = button(doc, 'Open in a tab');
  assert.ok(tab);
  await act(() => tab.click());
  assert.deepEqual(opened, [`/standalone/${ID}`]);
  assert.equal(button(doc, 'Uninstall'), null);
  assert.equal(fetches.length, 0);
});

test('on the desktop: the name is prefilled and checked, then the daemon and the desktop install the app', async (t) => {
  const { desktop, calls } = fakeDesktop({ installed: false });
  const { doc, act, render, fetches, changed } = await withDom(t, desktop, (url, init) => (
    init?.method === 'POST' ? Response.json({ id: ID }, { status: 201 }) : Response.json({})
  ));
  await render(OFFER);
  const name = doc.querySelector('input[aria-label="Name"]') as HTMLInputElement;
  assert.equal(name.value, 'Acme Mail', 'the plugin\'s default name');
  const install = () => button(doc, 'Install')!;
  assert.equal(install().disabled, false);

  await type(act, name, 'notes');
  assert.match(text(doc), /Another of your apps has this name/);
  assert.equal(install().disabled, true);
  await type(act, name, 'a/b');
  assert.match(text(doc), /cannot hold < > :/);
  await type(act, name, 'My Mail');
  assert.equal(install().disabled, false);

  assert.equal(doc.querySelectorAll('[data-standalone-preview] img').length, 6, '16, 32 and 128 px, light and dark');
  await act(() => install().click());
  assert.deepEqual(fetches.map((f) => `${f.method} ${f.url}`), ['POST /api/ui/standalone-apps']);
  assert.deepEqual(fetches[0]!.body, { pluginId: 'acme-mail', name: 'My Mail', logo: null }, 'the plugin\'s own logo is sent as null');
  assert.deepEqual(calls, [`install ${ID}`, `state ${ID}`]);
  assert.equal(changed.length, 1);
});

test('the initial badge is sent as a drawn logo; an imported file shows in the preview', async (t) => {
  const { desktop } = fakeDesktop({ installed: false });
  const { doc, act, render, fetches } = await withDom(t, desktop, () => Response.json({ id: ID }, { status: 201 }));
  await render(OFFER);
  await act(() => button(doc, /^Initial badge/)!.click());
  await act(() => button(doc, 'Install')!.click());
  const logo = (fetches[0]!.body as { logo: string }).logo;
  assert.match(Buffer.from(logo.split(',')[1]!, 'base64').toString('utf8'), />A<\/text><\/svg>$/, 'the initial of "Acme Mail"');

  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"><rect width="8" height="8"/></svg>';
  const input = doc.querySelector('input[type="file"]') as HTMLInputElement;
  const file = { name: 'mine.svg', size: svg.length, arrayBuffer: async () => new TextEncoder().encode(svg).buffer };
  Object.defineProperty(input, 'files', { value: [file], configurable: true });
  await act(async () => { input.dispatchEvent(new window.Event('change', { bubbles: true })); await new Promise((r) => setTimeout(r, 0)); });
  assert.match(text(doc), /mine\.svg/);
  const preview = doc.querySelector('[data-standalone-preview] img') as HTMLImageElement;
  assert.equal(preview.getAttribute('src'), `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`);

  const bad = { name: 'evil.svg', size: 40, arrayBuffer: async () => new TextEncoder().encode('<svg onload="x()"></svg>').buffer };
  Object.defineProperty(input, 'files', { value: [bad], configurable: true });
  await act(async () => { input.dispatchEvent(new window.Event('change', { bubbles: true })); await new Promise((r) => setTimeout(r, 0)); });
  assert.match(text(doc), /holds a script or a link/);
});

test('an agent\'s drafts are offered, the first one picked', async (t) => {
  const { desktop } = fakeDesktop({ installed: false });
  const { doc, act, render, fetches } = await withDom(t, desktop, (url) => (
    url.endsWith('/logo-drafts') ? Response.json({ drafts: [DRAFT(1), DRAFT(2), DRAFT(3)] }) : Response.json({})
  ));
  await render(OFFER);
  await act(() => button(doc, /^Generate a logo/)!.click());
  await type(act, doc.querySelector('input[aria-label^="Describe"]') as HTMLInputElement, 'a team inbox');
  await act(() => button(doc, 'Monogram')!.click());
  await act(() => button(doc, 'Generate')!.click());
  assert.deepEqual(fetches.at(-1), {
    url: '/api/ui/standalone-apps/logo-drafts', method: 'POST',
    body: { pluginId: 'acme-mail', name: 'Acme Mail', description: 'a team inbox', style: 'monogram' },
  });
  const drafts = doc.querySelectorAll('[aria-label="Generated logos"] [role="radio"]');
  assert.equal(drafts.length, 3);
  assert.equal(drafts[0]!.getAttribute('aria-checked'), 'true');
  assert.ok(button(doc, 'Generate again'));
});

test('an installed app: a missing launcher is repaired, a change updates, uninstalling asks once more', async (t) => {
  const { desktop, calls } = fakeDesktop({ installed: true, launcherMissing: true });
  const { doc, act, render, fetches } = await withDom(t, desktop, (_url, init) => (
    init?.method === 'DELETE' ? new Response(null, { status: 204 }) : Response.json({ id: ID })
  ));
  await render(INSTALLED);
  await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
  assert.match(text(doc), /Launcher missing/);
  assert.equal(button(doc, 'Update')!.disabled, true, 'nothing changed yet');
  await act(() => button(doc, 'Repair')!.click());
  assert.ok(calls.includes(`install ${ID}`));
  assert.match(text(doc), /Installed/);
  assert.ok(button(doc, 'Open'));

  await type(act, doc.querySelector('input[aria-label="Name"]') as HTMLInputElement, 'Post');
  await act(() => button(doc, 'Update')!.click());
  assert.deepEqual(fetches.at(-1), { url: `/api/ui/standalone-apps/${ID}`, method: 'PATCH', body: { name: 'Post' } });

  calls.length = 0;
  await act(() => button(doc, 'Uninstall')!.click());
  assert.equal(calls.length, 0, 'the first click only asks');
  await act(() => button(doc, 'Confirm uninstall')!.click());
  assert.deepEqual(calls, [`uninstall ${ID}`], 'the launchers go first');
  assert.deepEqual(fetches.at(-1), { url: `/api/ui/standalone-apps/${ID}`, method: 'DELETE', body: undefined });
});

/** The options of the logo group, by title, with the one checked. */
function logoOptions(doc: Document): { titles: string[]; checked: string[] } {
  const radios = Array.from(doc.querySelectorAll('[role="radiogroup"][aria-label="Logo"] > div > div > [role="radio"]'));
  const title = (r: Element) => r.querySelector('.font-medium')?.textContent ?? '';
  return { titles: radios.map(title), checked: radios.filter((r) => r.getAttribute('aria-checked') === 'true').map(title) };
}

test('saved with the plugin\'s logo, the dialog left open still checks one option it shows, and has nothing to update', async (t) => {
  const { desktop } = fakeDesktop({ installed: false });
  const { doc, act, render } = await withDom(t, desktop, () => Response.json({ id: ID }, { status: 201 }));
  await render(OFFER);
  assert.deepEqual(logoOptions(doc).checked, ['Plugin logo']);
  await act(() => button(doc, 'Install')!.click());
  // The list read again: the app wears the plugin's icon, so "Current logo" is not offered.
  await render({ ...INSTALLED, app: { ...INSTALLED.app!, name: 'Acme Mail' } });
  const options = logoOptions(doc);
  assert.ok(!options.titles.includes('Current logo'));
  assert.deepEqual(options.checked, ['Plugin logo'], 'exactly one radio checked, the plugin\'s');
  assert.equal(button(doc, 'Update')!.disabled, true);
});

test('saved with another logo, the dialog left open checks "Current logo"', async (t) => {
  const { desktop } = fakeDesktop({ installed: false });
  const { doc, act, render, fetches } = await withDom(t, desktop, () => Response.json({ id: ID }, { status: 201 }));
  await render(OFFER);
  await act(() => button(doc, /^Initial badge/)!.click());
  await act(() => button(doc, 'Install')!.click());
  const stored = (fetches[0]!.body as { logo: string }).logo;
  await render({ ...INSTALLED, app: { ...INSTALLED.app!, name: 'Acme Mail', logo: stored } });
  assert.deepEqual(logoOptions(doc).checked, ['Current logo']);
  assert.equal(button(doc, 'Update')!.disabled, true);
});

test('an app keeping the plugin\'s missing icon opens on the plugin option, never on no option at all', async (t) => {
  const { desktop } = fakeDesktop({ installed: true });
  const { doc, render } = await withDom(t, desktop, () => Response.json({}));
  await render({ eligible: { ...OFFER.eligible!, icon: null }, app: { ...INSTALLED.app!, logo: null }, takenNames: [] });
  assert.deepEqual(logoOptions(doc).checked, ['Plugin logo']);
});

test('the initial badge previewed before installing is the badge stored, and the one previewed after', async (t) => {
  const { desktop } = fakeDesktop({ installed: false });
  const { doc, act, render, fetches } = await withDom(t, desktop, () => Response.json({ id: ID }, { status: 201 }));
  await render(OFFER);
  const badgePreview = () => (button(doc, /^Initial badge/)!.querySelector('img') as HTMLImageElement).getAttribute('src');
  const before = badgePreview();
  await act(() => button(doc, /^Initial badge/)!.click());
  await act(() => button(doc, 'Install')!.click());
  const stored = (fetches[0]!.body as { logo: string }).logo;
  assert.equal(stored, before, 'the badge sent is the badge shown');
  await render({ ...INSTALLED, app: { ...INSTALLED.app!, name: 'Acme Mail', logo: stored } });
  assert.equal(badgePreview(), stored, 'the same colour once the app has its id');
});
