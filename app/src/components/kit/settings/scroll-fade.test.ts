import assert from 'node:assert/strict';
import test from 'node:test';
import { act, createElement as h, createRef } from 'react';
import { mount } from '../test-support';
import { ScrollFade } from './scroll-fade';

test('an edge fades only while content lies beyond it', async () => {
  const ref = createRef<HTMLDivElement>();
  const page = await mount(h(ScrollFade, { ref }, h('p')));
  const body = ref.current!;
  assert.ok(!body.dataset.fade);
  let top = 0;
  Object.defineProperties(body, { scrollHeight: { value: 500 }, clientHeight: { value: 200 }, scrollTop: { get: () => top } });
  const scroll = (to: number) => act(async () => { top = to; body.dispatchEvent(new Event('scroll')); });
  await scroll(0);
  assert.equal(body.dataset.fade, 'bottom');
  await scroll(100);
  assert.equal(body.dataset.fade, 'top bottom');
  await scroll(300);
  assert.equal(body.dataset.fade, 'top');
  await page.unmount();
});
