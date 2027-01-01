/**
 * The images an agent opened while it worked, in the real chat: the line of
 * its turn, and the calls they fold under, live and after a reload.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TOOL_CALLS_MODES } from '@/components/chat/chat-appearance';
import { forgetAllChatMissions } from './chat-mission-cache';
import { answers, ASK, bothWays, media, openChat, rows, says, shows, step, user, type Chat, type Step } from './chat-images-thread.fixture';

const picture = (data: string) => ({ type: 'image', source: { type: 'base64', media_type: 'image/png', data } });
type Opened = { created?: boolean; data?: string; name?: string; extra?: Record<string, unknown> };
/** One call that opens an image, as it is stored: the text before the image counts in its position. */
const opens = (id: string, path: string | null, { created, data = `data-${id}`, name = 'Read', extra }: Opened = {}): Step[] => [
  step('assistant', { message: { content: [{ type: 'tool_use', id, name, input: path ? { file_path: path } : {} }] } }),
  step('user', { message: { content: [{
    type: 'tool_result', tool_use_id: id, content: [{ type: 'text', text: '' }, picture(data)],
    ...(created ? { timon_produced: true } : {}), ...extra,
  }] } }),
];
const ends = step('result', { subtype: 'success', result: 'ok' });
const WORK = [
  ASK, says('I look at the photos.'),
  ...opens('bowls', '/shop/bowls.webp'), ...opens('cups', '/shop/cups.webp'),
  says('I draw the home page.'),
  ...opens('home', '/shop/home.png', { created: true }),
  ...opens('site', null, { name: 'mcp__timon-browser__take_screenshot' }),
];

for (const toolCalls of TOOL_CALLS_MODES) {
  test(`while the agent works, its last bubble carries the images of the turn; then those it viewed fold under their calls (${toolCalls})`, async () => {
    await bothWays(WORK, (chat, how) => {
      assert.deepEqual(chat.lines(), [[2, '3 viewed', '1 created']], how);
      assert.deepEqual(chat.folded(), [], `${how}: not said twice`);
    }, { toolCalls });
    await bothWays([...WORK, ends], (chat, how) => {
      assert.deepEqual(chat.lines(), [[2, '1 created']], how);
      assert.deepEqual(chat.folded(), toolCalls === 'stacked' ? [] : ['1 viewed', '1 viewed', '1 viewed'], how);
    }, { toolCalls, idle: true });
  });
}

test('a folded chip gives its images back once opened, without calling the result empty', async () => {
  const chat = await openChat(rows([...WORK, ends]), { idle: true });
  try {
    await chat.click(document.querySelector('.tool-chip')!);
    assert.deepEqual(chat.folded(), ['1 viewed']);
    assert.equal(document.querySelectorAll('.tool-result-empty').length, 0);
  } finally { await chat.close(); }
});

test('a pile asks the daemon for three images at most, and its viewer says what each one is', async () => {
  const chat = await openChat(rows([ASK, ...[1, 2, 3, 4].flatMap((n) => opens(`p${n}`, `C:\\shop\\photo-${n}.webp`)), ...opens('site', null, { name: 'mcp__timon-browser__take_screenshot' })]));
  try {
    const pile = document.querySelector('[data-image-pile]')!;
    // Events 3, 5, 7, 9 and 11 hold the images, each after a text.
    assert.deepEqual(Array.from(pile.querySelectorAll('img'), (img) => img.getAttribute('src')),
      [11, 9, 7].map((id) => `/api/ui/missions/m1/tool-images/${id}/0/1`));
    await chat.click(pile);
    const dialog = () => document.querySelector('dialog')!;
    assert.match(dialog().textContent!, /Browser screenshot.*Viewed by indigo/i);
    assert.match(dialog().textContent!, /5 of 5/);
    assert.equal(dialog().querySelector('a[download]')!.getAttribute('href'), '/api/ui/missions/m1/tool-images/11/0/1?download=1');
    await chat.click(dialog().querySelector('button[aria-label="Previous"]')!);
    assert.equal(dialog().querySelector('h2')!.textContent, 'photo-4.webp');
    // The turn goes on, then ends, under the viewer: it stays on its image.
    await chat.live(rows([says('Next.'), ends], 12));
    assert.deepEqual(chat.lines(), []);
    assert.equal(dialog().querySelector('h2')!.textContent, 'photo-4.webp');
  } finally { await chat.close(); }
});

test('an interrupted turn folds what it viewed, and the next one starts from nothing', async () => {
  const chat = await openChat(rows(WORK));
  try {
    await chat.live(rows([step('result', { subtype: 'error_during_execution', is_error: true })], 50));
    assert.deepEqual(chat.lines(), [[2, '1 created']]);
    await chat.live(rows([user('Go on'), says('Right.'), ...opens('lamp', '/shop/lamp.webp')], 60));
    assert.deepEqual(chat.lines().map((line) => line.slice(1)), [['1 created'], ['1 viewed']]);
  } finally { await chat.close(); }
});

test('an image is counted once: read again, shown by the agent, or on the card of the computer', async () => {
  const shownHome = [step('assistant', { message: { content: [{ type: 'tool_use', id: 'show-1', name: 'mcp__timon__chat_show_media', input: { src: 'c:/shop/home.png' } }] } }), media(1), answers('show-1')];
  await bothWays([ASK,
    ...opens('a', '/shop/bowls.webp', { data: 'same' }), ...opens('b', '/shop/bowls.webp', { data: 'same' }), ...opens('c', '/shop/bowls.webp', { data: 'other' }),
    ...opens('d', 'C:\\shop\\home.png', { created: true }), ...opens('e', 'C:\\shop\\cart.png', { created: true }),
    ...opens('f', null, { name: 'mcp__timon-computer__computer_screenshot' }),
    ...shownHome], (chat, how) => {
    assert.deepEqual(chat.lines().map((line) => line.slice(1)), [['2 viewed', '1 created']], how);
  });
});

test('expired Google content leaves no image and no number', async () => {
  const mark = (expires_at: number) => ({ extra: { timon_google: { source: 'google', account: '0123456789abcdef', service: 'drive', expires_at } } });
  const drive = (id: string, expires: number) => opens(id, null, { name: 'mcp__google__drive_read', ...mark(expires) });
  await bothWays([ASK, ...drive('old', 1)], (chat, how) => assert.deepEqual(chat.lines(), [], how));
  await bothWays([ASK, ...drive('new', Date.now() + 86_400_000)], (chat, how) => assert.deepEqual(chat.lines(), [[1, '1 viewed']], how));
});

test('a turn cut between two pages of the history is one again once the older page is there', async () => {
  const all = rows([user('Hello'), says('Hi.'), ends, ...WORK, ends]);
  const cut = all.findIndex((row) => JSON.stringify(row.payload).includes('I draw the home page'));
  // An image created before the cut too.
  const before = [...all.slice(0, cut - 2), ...rows(opens('draft', '/shop/draft.png', { created: true }), cut - 1)];
  const chat = await openChat(all.slice(cut), { older: before, idle: true });
  try {
    assert.deepEqual(chat.lines().map((line) => line.slice(1)), [['1 created']]);
    await chat.click(Array.from(document.querySelectorAll('button')).find((b) => /older messages/i.test(b.textContent ?? ''))!);
    await chat.live([]);
    assert.match(chat.text(), /I look at the photos/);
    assert.deepEqual(chat.lines().map((line) => line.slice(1)), [['2 created']]);
  } finally { await chat.close(); }
});

test('two turns on each side of the cut stay two, and a message in the cut one does not split it', async () => {
  const older = async (before: Step[], after: Step[]) => {
    const all = rows([...before, ...after]);
    const chat = await openChat(all.slice(before.length), { older: all.slice(0, before.length) });
    try {
      await chat.click(Array.from(document.querySelectorAll('button')).find((b) => /older messages/i.test(b.textContent ?? ''))!);
      await chat.live([]);
      return chat.lines().map((line) => line.slice(1));
    } finally { await chat.close(); forgetAllChatMissions(); }
  };
  const next = [user('Go on'), ...opens('next', '/shop/next.webp')];
  assert.deepEqual(await older([...WORK, ends], next), [['1 created'], ['1 viewed']]);
  assert.deepEqual(await older(WORK, next), [['4 viewed', '1 created']]);
});

test('closing the viewer after the turn folded its pile leaves the focus in the thread', async () => {
  const chat = await openChat(rows([ASK, says('I look.'), ...opens('a', '/shop/a.webp')]));
  try {
    const pile = document.querySelector('[data-image-pile]') as HTMLElement;
    await chat.click(pile);
    await chat.live(rows([says('Done.'), ends], 20));
    await chat.click(document.querySelector('dialog button[aria-label="Close"]')!);
    await chat.live([]);
    assert.equal(document.activeElement === document.body, false);
  } finally { await chat.close(); }
});

test('with the calls in a list, closing it leaves the focus on the call the pile folded in', async () => {
  const chat = await openChat(rows([ASK, says('I look.'), ...opens('a', '/shop/a.webp')]), { toolCalls: 'dropdown' });
  try {
    await chat.click(document.querySelector('[data-image-pile]')!);
    await chat.live(rows([says('Done.'), ends], 20));
    await chat.click(document.querySelector('dialog button[aria-label="Close"]')!);
    await chat.live([]);
    assert.equal(document.activeElement?.tagName, 'SUMMARY');
  } finally { await chat.close(); }
});

/** The person writes while the agent works: the turn goes on, and a file read again is the same image. */
const WRITTEN_TO = [
  ASK, says('I look.'), ...opens('a', '/shop/a.webp', { data: 'same' }), ...opens('home', '/shop/home.png', { created: true }),
  user('Check the lamp too'),
  ...opens('a2', '/shop/a.webp', { data: 'same' }), ...opens('lamp', '/shop/lamp.webp'),
];
const lineTexts = (chat: Chat) => chat.lines().map((line) => line.slice(1));

test('a message written during the turn leaves its images on one line, each counted once', async () => {
  await bothWays(WRITTEN_TO.slice(0, 7), (chat, how) => assert.deepEqual(lineTexts(chat), [['1 viewed', '1 created']], `${how}: nothing said since`));
  await bothWays(WRITTEN_TO, (chat, how) => assert.deepEqual(chat.lines(), [[3, '2 viewed', '1 created']], how));
  await bothWays([...WRITTEN_TO, ends], (chat, how) => assert.deepEqual(chat.lines(), [[3, '1 created']], how), { idle: true });
  await bothWays([...WRITTEN_TO, ends, user('And now?'), ...opens('next', '/shop/next.webp')], (chat, how) =>
    assert.deepEqual(lineTexts(chat), [['1 created'], ['1 viewed']], `${how}: a message after the end opens another turn`));
});

test('an image shown after a message written during the turn is not counted as created either', async () => {
  const showsHome = [step('assistant', { message: { content: [{ type: 'tool_use', id: 'show-1', name: 'mcp__timon__chat_show_media', input: { src: '/shop/home.png' } }] } }), media(1), answers('show-1')];
  await bothWays([...WRITTEN_TO, ...showsHome], (chat, how) => assert.deepEqual(lineTexts(chat), [['2 viewed']], how));
});

test('only a real end closes the turn: a stop does, a redirection does not', async () => {
  const cut = (reason?: string) => step('turn_interrupted', { resumable: true, turn_active: true, ...(reason ? { reason } : {}) });
  const then = [user('The lamp instead'), ...opens('next', '/shop/next.webp')];
  await bothWays([...WORK, cut(), ...then], (chat, how) => assert.deepEqual(lineTexts(chat), [['1 created'], ['1 viewed']], how));
  await bothWays([...WORK, cut('steered'), ...then], (chat, how) => assert.deepEqual(lineTexts(chat), [['4 viewed', '1 created']], how));
});

test('the run a redirection cancels ends without closing the turn, before or after the instruction', async () => {
  const cut = step('turn_interrupted', { resumable: true, turn_active: true, reason: 'steered' });
  const cancelled = step('result', { subtype: 'cancelled', is_error: false, timon_steered: true });
  const instruction = user('The lamp instead');
  const next = opens('next', '/shop/next.webp');
  for (const redirected of [[cut, cancelled, instruction], [cut, instruction, cancelled]]) {
    await bothWays([...WORK, ...redirected, ...next], (chat, how) => assert.deepEqual(lineTexts(chat), [['4 viewed', '1 created']], how));
  }
  await bothWays([...WORK, cut, cancelled, instruction, ...next, ends], (chat, how) => assert.deepEqual(lineTexts(chat), [['1 created']], how), { idle: true });
});

test('a turn that ends on a pack of shown images is over for the next one', async () => {
  await bothWays([...WORK, ...shows(1), ...shows(2), media(3), ends, user('Go on'), ...opens('next', '/shop/next.webp')], (chat, how) => {
    assert.deepEqual(chat.shown(), [3], how);
    assert.deepEqual(lineTexts(chat), [['1 created'], ['1 viewed']], how);
  });
});

test('Google content that reaches its date while on screen leaves its pile', async () => {
  // Long enough for the chat to open before it, on a busy machine too.
  const expires_at = Date.now() + 5_000;
  const extra = { timon_google: { source: 'google', account: '0123456789abcdef', service: 'drive', expires_at } };
  const chat = await openChat(rows([ASK, ...opens('g', null, { name: 'mcp__google__drive_read', extra })]));
  try {
    assert.equal(chat.lines().length, 1);
    await new Promise((resolve) => setTimeout(resolve, expires_at + 300 - Date.now()));
    await chat.live([]);
    assert.deepEqual(chat.lines(), []);
  } finally { await chat.close(); }
});

test('the images of a sub-agent stay out, as its calls do', async () => {
  const hidden = opens('sub', '/shop/bowls.webp').map((s) => ({ ...s, payload: { ...s.payload, parent_tool_use_id: 'task-1' } }));
  await bothWays([ASK, says('I delegate.'), ...hidden], (chat, how) => assert.deepEqual(chat.lines(), [], how));
});
