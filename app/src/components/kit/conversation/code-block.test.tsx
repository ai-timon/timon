import assert from 'node:assert/strict';
import test from 'node:test';
import * as React from 'react';
import { mount } from '../test-support';
import { CodeBlock } from './code-block';

test('copy preserves the raw code without line numbers, and reports errors', async () => {
  let copied = '';
  const page = await mount(<CodeBlock variant="with-line-numbers" language="js"
    code={[{ kind: 'keyword', text: 'return' }, ' 1;\n<x>']} onCopy={async value => { copied = value; }} />);
  assert.equal(page.get('pre').hasAttribute('tabindex'), false);
  assert.equal(page.get('pre span').textContent, '1\n2');
  await page.click(page.get('button'));
  assert.equal(copied, 'return 1;\n<x>');
  assert.equal(page.get('[aria-live]').textContent, 'Copied');
  await page.render(<CodeBlock code="hello" onCopy={async () => { throw Error(); }} />);
  assert.equal(page.get('[aria-live]').textContent, 'Copy');
  await page.click(page.get('button'));
  assert.equal(page.get('[role=alert]').textContent, 'Could not copy');
  await page.unmount();
});
