import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement as h, act } from 'react';
import { mount } from '../test-support';
import { Skeleton } from './skeleton';

test('placeholder shapes reserve space but stay silent and invisible during a quick load', async () => {
  const page = await mount(h('div', {}, ...(['line', 'pill', 'avatar', 'block'] as const).map(variant => h(Skeleton, { variant, key: variant }))));
  const shapes = page.document.querySelectorAll('[aria-hidden="true"]');
  assert.equal(shapes.length, 4);
  assert.ok(Array.from(shapes).every(shape => shape.classList.contains('invisible')));
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 330)); });
  assert.ok(Array.from(shapes).every(shape => !shape.classList.contains('invisible')));
  await page.unmount();
});
