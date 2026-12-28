import assert from 'node:assert/strict';
import test from 'node:test';
import * as React from 'react';
import { mount } from '../test-support';
import { ReplyQuote } from './reply-quote';
import { MessageBubble } from './message-bubble';

test('a linked quotation moves focus to the named original', async () => {
  const page = await mount(<><MessageBubble id="original" variant="person" name="Alex">Hi</MessageBubble>
    <ReplyQuote messageId="original" author="Alex">Hi</ReplyQuote></>);
  assert.equal(page.get('blockquote').getAttribute('aria-label'), 'Alex wrote');
  await page.click(page.get('a'));
  assert.equal(page.document.activeElement, page.get('article'));
  await page.render(<ReplyQuote author="Alex">Hi</ReplyQuote>);
  assert.equal(page.document.querySelector('a'), null);
  await page.unmount();
});
