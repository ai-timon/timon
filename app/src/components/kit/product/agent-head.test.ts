import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement as h } from 'react';
import { mount } from '../test-support';
import { AgentHead } from './agent-head';

test('decorative initials use the display name and a failed photo falls back to it', async () => {
  const page = await mount(h(AgentHead, { name: 'Élodie', variant: 'image', src: '/photo' })); // french-ok: an accented initial under test
  const image = page.get<HTMLImageElement>('img');
  assert.equal(image.alt, '');
  const { act } = await import('react');
  await act(async () => { image.dispatchEvent(new Event('error')); });
  assert.equal(page.get('[aria-hidden]').textContent, 'É'); // french-ok: the initial of that name
  await page.render(h(AgentHead, { name: 'Lin', variant: 'emoji', emoji: '🐾', 'aria-label': 'Lin' }));
  assert.equal(page.get('[role="img"]').textContent, '🐾');
  await page.unmount();
});

test('the fallback renderer respects the pixel cap, reports its state and releases its canvas', async () => {
  let released = false;
  const page = await mount(h(AgentHead, { name: 'Lin', variant: 'mascot', size: 320, flat: 'Still', state: 'done',
    threeD(canvas, frame) {
      canvas.dataset.detail = frame.detail + frame.state;
      frame.failed();
      return () => { released = true; };
    },
  }));
  assert.equal(page.get<HTMLCanvasElement>('canvas').width, 512);
  assert.equal(page.get('canvas').dataset.detail, 'hddone');
  assert.equal(page.document.body.textContent, 'Still');
  await page.unmount();
  assert.ok(released);
});

test('a failed mini frame releases Opale and hands a fresh canvas to the fallback', async t => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'WebGL2RenderingContext');
  Object.defineProperty(globalThis, 'WebGL2RenderingContext', { configurable: true, value: class {} });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'WebGL2RenderingContext', original);
    else Reflect.deleteProperty(globalThis, 'WebGL2RenderingContext');
  });
  const seen: string[] = [];
  const page = await mount(h(AgentHead, { name: 'Lin', variant: 'mascot', size: 24, flat: 'Still',
    opale(canvas, frame) {
      seen.push(frame.detail, String(canvas.width));
      frame.failed();
      return () => { seen.push('released'); };
    },
    threeD(canvas, frame) {
      seen.push(String(canvas.width));
      frame.ready();
      return () => {};
    },
  }));
  assert.deepEqual(seen, ['mini', '76', 'released', '48']);
  assert.equal(page.document.body.textContent, '');
  await page.unmount();
});
