/** Which bubbles of a thread are drawn as one pack, from the bubbles the chat builds. */
import assert from 'node:assert/strict';
import test from 'node:test';

import type { ChatMediaBlock } from './chat-media';
import { packShownMedia, packStart } from './media-pack';

type Msg = {
  id: string; role: string; content: string; turn?: number;
  text?: string[]; thinking?: string; tools?: { name?: string }[]; media?: ChatMediaBlock[]; uiDocument?: object;
};
const SHOW = 'mcp__timon__chat_show_media';
const block = (n: number): ChatMediaBlock => ({ file: `aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeee${n}.png`, kind: 'image', mime: 'image/png', source: 'file' });
const media = (n: number, turn = 1): Msg => ({ id: `m${n}`, role: 'agent', content: '', turn, media: [block(n)] });
const call = (id: string, ...names: string[]): Msg => ({ id, role: 'agent', content: '', turn: 1, tools: names.map((name) => ({ name })) });

/** `id[number of media/number of calls]` of every bubble left. */
const shape = (messages: Msg[], from?: number) =>
  packShownMedia(messages, from).map((m) => `${m.id}[${m.media?.length ?? 0}/${m.tools?.length ?? 0}]`).join(' ');

test('calls that only show a media join the pack they were cutting, whatever the backend calls them', () => {
  assert.equal(shape([call('a', SHOW), media(1), call('b', SHOW), media(2), call('c', 'timon/chat_show_media'), media(3), call('d', 'timon_chat_show_media'), media(4)]), 'a[0/1] m1[4/3]');
  // A refused call, then the one that worked; and an image that came with others.
  assert.equal(shape([media(1), call('b', SHOW, SHOW), { ...media(2), media: [block(2), block(3)] }]), 'm1[3/2]');
});

test('a call whose image is not there yet keeps its own bubble', () => {
  assert.equal(shape([media(1), call('b', SHOW)]), 'm1[1/0] b[0/1]');
  assert.equal(shape([media(1), call('b', SHOW), media(2), call('c', SHOW)]), 'm1[2/1] c[0/1]');
});

test('words, another call, a document, a message or a new turn close the pack', () => {
  const between: Msg[] = [
    { ...call('b', SHOW), text: ['And the cart:'] },
    call('b', 'Read'),
    call('b', SHOW, 'Read'),
    call('b', 'mcp__other__not_chat_show_media_at_all'),
    { id: 'b', role: 'ui', content: '', uiDocument: {} },
    { id: 'b', role: 'user', content: 'Wait', turn: 1 },
    { id: 'b', role: 'notice', content: '' },
  ];
  for (const m of between) {
    assert.deepEqual(packShownMedia([media(1), m, media(2)]).map((x) => x.id), ['m1', 'b', 'm2'], JSON.stringify(m));
  }
  assert.equal(shape([media(1), media(2, 2)]), 'm1[1/0] m2[1/0]');
  assert.equal(shape([media(1), call('b', SHOW), call('c', 'Read'), media(2)]), 'm1[1/0] b[0/1] c[0/1] m2[1/0]');
});

test('reasoning between two images does not cut the pack, and is kept', () => {
  const [pack, ...rest] = packShownMedia([media(1), { ...call('b', SHOW), thinking: 'Now the cart.' }, media(2)]);
  assert.equal(rest.length, 0);
  assert.equal(pack?.media?.length, 2);
  assert.match(pack?.thinking ?? '', /Now the cart\./);
});

test('drawing starts at the pack the window falls in, and nowhere else', () => {
  const at = (messages: Msg[], from: number) => packStart(messages, from);
  const thread = [call('q', 'Read'), call('a', SHOW), media(1), call('b', SHOW), media(2), call('c', SHOW), media(3), call('d', SHOW), call('e', 'Read'), media(4)];
  assert.deepEqual(thread.map((_, i) => at(thread, i)), [0, 1, 2, 2, 2, 2, 2, 7, 8, 9]);
  assert.equal(at([media(1), media(2, 2), media(3, 2)], 2), 1, 'a pack stops at its turn');
  assert.equal(at([media(1), { ...call('b', SHOW), content: 'And:' }, media(2)], 2), 2);
  assert.equal(at([], 0), 0);
});

test('what is before `from` is left as it is, and the messages are not changed', () => {
  const messages = [media(1), media(2), media(3), media(4)];
  const before = structuredClone(messages);
  assert.equal(shape(messages, 2), 'm1[1/0] m2[1/0] m3[2/0]');
  assert.deepEqual(messages, before);
});
