/**
 * A plugin's sheet and its "Install as an app" view share one dialog: the
 * view replaces the sheet's content, never opens a second dialog over it, and
 * Escape steps back to the sheet before it closes the dialog.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import type { PluginCardData } from '@/components/plugin-card';

Object.defineProperty(globalThis, 'React', { value: React, configurable: true, writable: true });

const ICON = 'data:image/svg+xml;base64,PHN2Zy8+';

const MAIL: PluginCardData = {
  id: 'acme-mail', pkg: '@acme/mail', label: 'Mail', description: 'Read your mail.', author: 'Acme', signed: true,
  coverUrl: null, screenshots: [], version: '1.0.0', kinds: ['page'], slots: [], route: '/mail', declares: {},
  modifies: [], contains: [], settings: [], source: 'third-party', tier: null, enabled: true, blockedReason: null,
};

async function withDom(t: test.TestContext) {
  const { JSDOM } = await import('jsdom');
  const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost/plugins', pretendToBeVisual: true });
  // The media well reads the reduced-motion preference, which jsdom does not implement.
  Object.defineProperty(dom.window, 'matchMedia', {
    value: () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }),
    configurable: true,
  });
  const saved = new Map<string, PropertyDescriptor | undefined>();
  const fetch = async () => Response.json({ eligible: [{ pluginId: 'acme-mail', label: 'Mail', defaultName: 'Acme Mail', icon: ICON }], apps: [] });
  const elementClasses = Object.getOwnPropertyNames(dom.window).filter((k) => /^(HTML|SVG)\w*Element$/.test(k));
  for (const key of [...elementClasses, 'window', 'document', 'navigator', 'Element', 'Node', 'Event', 'MouseEvent', 'KeyboardEvent', 'FocusEvent', 'PointerEvent', 'CustomEvent', 'NodeFilter', 'MutationObserver', 'ResizeObserver', 'DocumentFragment', 'requestAnimationFrame', 'cancelAnimationFrame', 'getComputedStyle', 'IS_REACT_ACT_ENVIRONMENT', 'fetch']) {
    saved.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    const value = key === 'fetch' ? fetch : key === 'window' ? dom.window : key === 'IS_REACT_ACT_ENVIRONMENT' ? true : Reflect.get(dom.window, key);
    Object.defineProperty(globalThis, key, { value: value ?? class {}, configurable: true, writable: true });
  }
  const { createRoot } = await import('react-dom/client');
  const root = createRoot(dom.window.document.getElementById('root')!);
  const act = async (fn: () => unknown) => { await React.act(async () => { await fn(); }); };
  t.after(async () => {
    await act(() => root.unmount());
    await new Promise((resolve) => setTimeout(resolve, 20));
    dom.window.close();
    for (const [key, d] of saved) { if (d) Object.defineProperty(globalThis, key, d); else Reflect.deleteProperty(globalThis, key); }
  });
  const { PluginDetailDialog } = await import('./plugin-detail-dialog');
  const closed: number[] = [];
  await act(() => root.render(React.createElement(PluginDetailDialog, {
    plugin: MAIL, open: true, onOpenChange: (next: boolean) => { if (!next) closed.push(1); },
  })));
  await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
  return { doc: dom.window.document, act, closed };
}

const button = (doc: Document, label: string) =>
  (Array.from(doc.querySelectorAll('button')).find((b) => b.textContent === label) ?? null) as HTMLButtonElement | null;
const escape = (doc: Document) => doc.activeElement?.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
  ?? doc.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

test('"Install as an app" replaces the sheet in the same dialog; Escape goes back to the sheet, then closes', async (t) => {
  const { doc, act, closed } = await withDom(t);
  await act(() => button(doc, 'Install as an app')!.click());
  assert.equal(doc.querySelectorAll('[role="dialog"]').length, 1, 'one dialog, never a second one over the sheet');
  assert.ok(doc.querySelector('[data-standalone-install]'), 'the install view is in it');
  assert.equal(doc.querySelector('[data-standalone-row]'), null, 'the sheet\'s content is gone meanwhile');

  await act(() => escape(doc));
  assert.equal(closed.length, 0, 'Escape steps back first');
  assert.equal(doc.querySelector('[data-standalone-install]'), null);
  assert.ok(doc.querySelector('[data-standalone-row]'), 'the sheet is back');

  await act(() => escape(doc));
  assert.equal(closed.length, 1, 'then closes the dialog');
});

test('the close button steps back to the sheet from the install view', async (t) => {
  const { doc, act, closed } = await withDom(t);
  await act(() => button(doc, 'Install as an app')!.click());
  const close = Array.from(doc.querySelectorAll('[role="dialog"] button')).find((b) => b.textContent === 'Close') as HTMLButtonElement;
  await act(() => close.click());
  assert.equal(closed.length, 0);
  assert.ok(doc.querySelector('[data-standalone-row]'));
});
