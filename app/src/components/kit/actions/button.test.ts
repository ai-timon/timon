import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement as h, createRef } from 'react';
import { mount } from '../test-support';
import { Button, buttonClass } from './button';

test('a click runs the action, and a form is not sent by accident', async () => {
  let clicks = 0;
  const ref = createRef<HTMLButtonElement>();
  const page = await mount(h(Button, { ref, onClick: () => { clicks += 1; } }, 'Archive'));
  const button = page.get<HTMLButtonElement>('button');
  assert.equal(button.textContent, 'Archive');
  assert.equal(button.type, 'button');
  assert.equal(ref.current, button);
  await page.click(button);
  assert.equal(clicks, 1);
  await page.unmount();
});

test('while loading, the button keeps its name and its focus, and ignores the click', async () => {
  let clicks = 0;
  const props = { onClick: () => { clicks += 1; } };
  const page = await mount(h(Button, props, 'Save'));
  const button = page.get<HTMLButtonElement>('button');
  button.focus();
  await page.render(h(Button, { ...props, loading: true }, 'Save'));
  assert.equal(button.getAttribute('aria-busy'), 'true');
  assert.equal(button.textContent, 'Save');
  assert.equal(button.disabled, false);
  assert.equal(page.document.activeElement, button);
  assert.ok(button.querySelector('svg[aria-hidden="true"]'), 'the spinner is shown and not read');
  await page.click(button);
  assert.equal(clicks, 0);
  await page.unmount();
});

test('a busy or discoverably disabled submit button does not send its form', async () => {
  let sent = 0;
  const form = (props: { loading?: boolean; 'aria-disabled'?: boolean }) => h(
    'form',
    { onSubmit: (event: { preventDefault(): void }) => { event.preventDefault(); sent += 1; } },
    h(Button, { type: 'submit', ...props }, 'Create'),
  );
  const page = await mount(form({ loading: true }));
  await page.click(page.get('button'));
  await page.render(form({ 'aria-disabled': true }));
  await page.click(page.get('button'));
  assert.equal(sent, 0);
  await page.render(form({}));
  await page.click(page.get('button'));
  assert.equal(sent, 1);
  await page.unmount();
});

test('the caller’s class wins over the button’s own', () => {
  const classes = buttonClass({ variant: 'primary', size: 'lg', className: 'h-kit-control-height w-full' }).split(' ');
  assert.ok(classes.includes('h-kit-control-height') && classes.includes('w-full'));
  assert.ok(!classes.includes('h-kit-button-height-lg'));
  assert.ok(classes.includes('text-kit-ui') && classes.includes('text-kit-primary-foreground'), 'the size and the colour of the text both stay');
});
