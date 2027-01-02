/**
 * Images an agent shows one call at a time, in the real chat: each call lands
 * in the thread between two images and must not cut the pack, live or after a
 * reload, in the three displays of the tool calls.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TOOL_CALLS_MODES } from '@/components/chat/chat-appearance';
import { answers, ASK, bothWays, calls, file, media, openChat, rows, says, shows, step, thinks, user, type Step } from './chat-images-thread.fixture';

const FOUR = [1, 2, 3, 4].flatMap(shows);

for (const toolCalls of TOOL_CALLS_MODES) {
  test(`images shown one call at a time are one pack, no call lost (${toolCalls})`, async () => {
    await bothWays([ASK, says('Here they are.'), ...FOUR, says('Which one do you prefer?')], (chat, how) => {
      assert.deepEqual(chat.shown(), [4], how);
      assert.equal(chat.bubbles(), 4, `${how}: the question, the words and the first call, the pack, the last words`);
      assert.deepEqual(chat.calls(), toolCalls === 'stacked' ? [0, 0] : [1, 3], `${how}: the first call above, the three others under the pack`);
      assert.equal(chat.text().split('Chat Show Media').length - 1, 4, `${how}: every call is named`);
    }, { toolCalls });
  });
}

test('calls sent together, and reasoning between two calls, make one pack too', async () => {
  const together = [calls('show-1', 'mcp__timon__chat_show_media'), calls('show-2', 'mcp__timon__chat_show_media'), media(1), media(2), answers('show-1'), answers('show-2')];
  await bothWays([ASK, ...together, thinks('The third one now.'), ...shows(3)], (chat, how) => {
    assert.deepEqual(chat.shown(), [3], how);
  });
});

test('words, another action or a message between two images close the pack', async () => {
  const read = [calls('read-1', 'Read'), answers('read-1')];
  await bothWays([ASK, ...shows(1), ...shows(2), says('And on a phone:'), ...shows(3), ...shows(4)], (chat, how) => assert.deepEqual(chat.shown(), [2, 2], how));
  await bothWays([ASK, ...shows(1), ...shows(2), ...read, ...shows(3)], (chat, how) => assert.deepEqual(chat.shown(), [2, 1], how));
  await bothWays([ASK, ...shows(1), user('And the cart?'), ...shows(2), ...shows(3)], (chat, how) => assert.deepEqual(chat.shown(), [1, 2], how));
});

test('an HTML document keeps its place and closes the pack', async () => {
  const document: Step = { type: 'ui_document', payload: {
    id: 'cccccccc-bbbb-4ccc-8ddd-eeeeeeeeeeee', title: 'Prices', status: 'shown', origin: { kind: 'agent', id: 'indigo' }, bridge: 'timon', height: 200,
  } };
  const { parseUiDocument, UI_DOCUMENT_EVENT } = await import('./ui-documents');
  assert.equal(document.type, UI_DOCUMENT_EVENT);
  assert.ok(parseUiDocument(document.payload), 'a document the chat accepts');
  await bothWays([ASK, ...shows(1), ...shows(2), document, ...shows(3)], (chat, how) => assert.deepEqual(chat.shown(), [2, 1], how));
});

test('the images codex generated during a turn arrive as one pack', async () => {
  const generated = [1, 2, 3].map((n) => ({ file: file(n), mime: 'image/png' }));
  await bothWays([ASK, says('Three ideas.'), step('result', { subtype: 'success', result: 'ok', generated_media: generated })], (chat, how) => {
    assert.deepEqual(chat.shown(), [3], how);
  });
});

test('a pack longer than what the thread mounts is whole, and older messages come without moving it', async () => {
  const { act } = await import('react');
  const click = (el: Element) => act(async () => { (el as HTMLButtonElement).click(); });
  const older = () => Array.from(document.querySelectorAll('button')).find((b) => /older messages/i.test(b.textContent ?? ''));
  const before = Array.from({ length: 6 }, (_, i) => [user(`Question ${i}`), says(`Answer ${i}`)]).flat();
  const many = Array.from({ length: 35 }, (_, i) => shows(i + 1)).flat();
  const all = rows([...before, ASK, ...many, says('Which one?')]);
  const chat = await openChat(all);
  try {
    assert.deepEqual(chat.shown(), [35]);
    assert.equal(chat.bubbles(), 2, 'the pack and the words after it, nothing above');
    const pack = document.querySelector('[data-media-pack]')!;
    const said = () => pack.querySelector('[aria-live]')!.textContent;
    await click(pack.querySelector('button[aria-label="Next"]')!);
    assert.equal(said(), 'Image 2, 2 of 35');
    // What arrives does not cut it either.
    await chat.live(rows([user('Wait'), says('Yes?')], all.length + 1));
    await click(older()!);
    assert.ok(document.querySelector('[data-media-pack]') === pack);
    assert.equal(said(), 'Image 2, 2 of 35');
    assert.match(chat.text(), /Question 0/);
    assert.equal(older(), undefined);
  } finally { await chat.close(); }
});

test('a conversation without images still opens on its last 60 messages', async () => {
  const chat = await openChat(rows(Array.from({ length: 40 }, (_, i) => [user(`Question ${i}`), says(`Answer ${i}`)]).flat()));
  try { assert.equal(chat.bubbles(), 60); } finally { await chat.close(); }
});

test('a plugin that holds the slot keeps the thread as it was, one block after the other', async () => {
  await bothWays([ASK, ...FOUR], (chat, how) => {
    assert.deepEqual(chat.acme(), [1, 2, 3, 4].map(file), how);
    assert.deepEqual(chat.shown(), [], how);
    assert.equal(chat.bubbles(), 9, `${how}: the question, then a bubble per call and per image`);
  }, { plugin: true });
});
