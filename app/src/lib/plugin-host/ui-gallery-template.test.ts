/**
 * The `examples/plugin-ui-gallery` template, loaded the way the host loads it:
 * the shipped bundle, with `react` and `@timon/ui` as platform modules. Every
 * one of the charter's components has a screen, and every screen paints.
 */
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import React, { createElement, type ComponentType } from 'react';
import { KIT_SHEETS } from '@/components/kit/sheets';
import { mount } from '@/components/kit/test-support';
import { setLocale } from '@/lib/i18n';

/** An ES module that re-exports the names of one object the test holds. */
function shim(dir: string, file: string, global: string, value: object): string {
  const path = join(dir, file);
  const names = Object.keys(value).filter((name) => name !== 'default' && /^[A-Za-z_$][\w$]*$/.test(name));
  writeFileSync(path, `const m = globalThis.${global};\nexport default m;\nexport const { ${names.join(', ')} } = m;\n`);
  return JSON.stringify(pathToFileURL(path).href);
}

async function loadGallery(dir: string): Promise<ComponentType> {
  const { UI_KIT } = await import('@/lib/plugin-host/ui-kit');
  Object.assign(globalThis, { __galleryReact: React, __galleryUi: UI_KIT });
  const react = shim(dir, 'react.mjs', '__galleryReact', React);
  const ui = shim(dir, 'ui.mjs', '__galleryUi', UI_KIT);
  const source = readFileSync(resolve(process.cwd(), '..', 'examples', 'plugin-ui-gallery', 'lib', 'client.js'), 'utf8')
    .replace(/from "react";/g, `from ${react};`)
    .replace(/from "@timon\/ui";/g, `from ${ui};`);
  const file = join(dir, 'client.mjs');
  writeFileSync(file, source);
  const plugin = await import(pathToFileURL(file).href) as {
    apply: (ctx: { slots: { register: (slot: { slot: string; key: string }, page: ComponentType) => () => void } }) => unknown;
  };
  let page: ComponentType | undefined;
  plugin.apply({ slots: { register: (slot, component) => {
    assert.deepEqual(slot, { slot: 'page', key: '/ui-gallery' });
    page = component;
    return () => {};
  } } });
  assert.ok(page, 'the page is registered');
  return page;
}

test('the examples/plugin-ui-gallery template shows each of the 64 components', async (t) => {
  setLocale('en');
  const dir = mkdtempSync(join(tmpdir(), 'ui-gallery-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const Gallery = await loadGallery(dir);
  const errors: string[] = [];
  t.mock.method(console, 'error', (...args: unknown[]) => { errors.push(args.map(String).join(' ').slice(0, 300)); });
  const page = await mount(createElement(Gallery));
  t.after(() => page.unmount());

  const expected: string[] = Object.values(KIT_SHEETS).flat();
  const shown: string[] = [];
  for (let index = 0; index < expected.length; index += 1) {
    shown.push(page.get('h1').textContent ?? '');
    // The states behind a click (a dialog, a menu, a panel) must paint too.
    const triggers = page.document.querySelectorAll('section > div button').length;
    for (let trigger = 0; trigger < triggers; trigger += 1) {
      const button = page.document.querySelectorAll('section > div button')[trigger];
      if (!button) break;
      await page.click(button);
      await page.key('Escape');
    }
    assert.equal(page.get('h1').textContent, shown.at(-1), 'still on the same screen');
    assert.equal(errors.length, 0, `${shown.at(-1)}: ${errors[0]}`);
    await page.click(page.get('[aria-label="Next"]'));
  }
  assert.deepEqual([...shown].sort(), [...expected].sort());

  // The phone preview is the same page, framed at a phone's width.
  const phone = Array.from(page.document.querySelectorAll('button, [role="tab"], [role="radio"]')).find((el) => el.textContent === 'Phone');
  await page.click(phone!);
  assert.match(page.get('iframe').getAttribute('src') ?? '', /^\?component=Button&theme=dark$/);
});
