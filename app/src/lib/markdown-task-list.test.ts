import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { countTaskItems, toggleTaskItem } from './markdown-task-list';
import { mdToSafeHtml } from './markdown';

test('flips the n-th box, both ways, and keeps the rest untouched', () => {
  const md = '- [ ] a\n- [x] b\n- [X] c\n';
  assert.equal(toggleTaskItem(md, 0), '- [x] a\n- [x] b\n- [X] c\n');
  assert.equal(toggleTaskItem(md, 1), '- [ ] a\n- [ ] b\n- [X] c\n');
  assert.equal(toggleTaskItem(md, 2), '- [ ] a\n- [x] b\n- [ ] c\n');
  assert.equal(toggleTaskItem(md, 3), null);
});

test('supports *, + and ordered markers, and nested lists', () => {
  const md = '* [ ] a\n+ [ ] b\n1. [ ] c\n   - [ ] nested\n      - [x] deeper\n';
  assert.equal(countTaskItems(md), 5);
  assert.equal(toggleTaskItem(md, 3), '* [ ] a\n+ [ ] b\n1. [ ] c\n   - [x] nested\n      - [x] deeper\n');
  assert.equal(toggleTaskItem(md, 4), '* [ ] a\n+ [ ] b\n1. [ ] c\n   - [ ] nested\n      - [ ] deeper\n');
});

test('ignores code blocks and text that is not a task', () => {
  const md = '```\n- [ ] in fence\n```\n\n~~~md\n- [ ] tilde\n~~~\n\n    - [ ] indented code\n\n- [ ] real\n- [] nope\n- [ ]\n- [ ]x\n- text [ ] mid\n';
  assert.equal(countTaskItems(md), 1);
  assert.equal(toggleTaskItem(md, 0), md.replace('- [ ] real', '- [x] real'));
});

test('a longer fence is not closed by a shorter one', () => {
  const md = '````\n```\n- [ ] still code\n````\n- [ ] out\n';
  assert.equal(countTaskItems(md), 1);
});

test('handles CRLF sources', () => {
  assert.equal(toggleTaskItem('- [ ] a\r\n- [ ] b\r\n', 1), '- [ ] a\r\n- [x] b\r\n');
});

test('the count matches the checkboxes the renderer draws', () => {
  const md = '- [ ] a\n  - [x] b\n\n```\n- [ ] no\n```\n\n1. [ ] c\n\n    - [ ] code\n';
  const drawn = (mdToSafeHtml(md).match(/type="checkbox"/g) ?? []).length;
  assert.equal(countTaskItems(md), drawn);
});

/** The count equals what the renderer draws, and both equal `expected`. */
function assertParity(md: string, expected: number): void {
  const drawn = (mdToSafeHtml(md).match(/type="checkbox"/g) ?? []).length;
  assert.equal(drawn, expected, 'boxes drawn by the renderer');
  assert.equal(countTaskItems(md), expected, 'boxes found in the source');
}

test('inline code made of three backticks at the start of a line opens no fence', () => {
  const md = '```foo``` bar\n\n- [ ] task\n';
  assertParity(md, 1);
  assert.equal(toggleTaskItem(md, 0), '```foo``` bar\n\n- [x] task\n');
  assertParity('````a`\n\n- [ ] task\n', 1);
});

test('a tilde fence may carry backticks in its info string', () => {
  assertParity('~~~ a`b`\n- [ ] code\n~~~\n\n- [ ] task\n', 1);
});

test('a fence outside the list ends it: indented code after it is no task', () => {
  const md = '- [ ] a\n\n```\ncode\n```\n\n    - [ ] indented code\n\n- [ ] b\n';
  assertParity(md, 2);
  assert.equal(toggleTaskItem(md, 1), md.replace('- [ ] b', '- [x] b'));
  // Two columns are not enough to belong to an item whose text starts at the third.
  assertParity('1. [ ] a\n\n  ```\n  code\n  ```\n\n    - [ ] indented code\n', 1);
});

test('a fence inside a list item does not end the list', () => {
  const md = '1. [ ] a\n\n   ```\n   code\n   ```\n\n    - [ ] nested\n\n2. [ ] b\n';
  assertParity(md, 3);
  assert.equal(toggleTaskItem(md, 1), md.replace('- [ ] nested', '- [x] nested'));
  assertParity('- [ ] a\n  - [ ] b\n\n  ```\n  code\n  ```\n\n    - [ ] nested\n', 3);
});
