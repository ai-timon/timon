/** What a comparison shows: the text of an answer, who wrote it, and where the block stands in the thread. */
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import type { BackendCatalog } from './backends';
import { answerText, candidateName, placeComparisons, readAnswer, type Candidate, type Comparison } from './model-comparison';

const CATALOG: BackendCatalog = {
  defaultBackend: 'claude',
  backends: [
    {
      id: 'claude', label: 'Claude', vendor: 'Anthropic', defaultModel: 'opus', slugPrefixes: ['claude-'],
      models: [{ slug: 'opus', label: 'Opus' }, { slug: 'sonnet', label: 'Sonnet' }],
    },
    {
      id: 'claude@work', label: 'Claude', vendor: 'Anthropic', defaultModel: 'opus', instanceOf: 'claude',
      account: { id: 'work', name: 'Work', state: 'active' }, models: [{ slug: 'opus', label: 'Opus' }],
    },
    {
      id: 'codex', label: 'Codex', vendor: 'OpenAI', defaultModel: 'gpt-6.1',
      models: [{ slug: 'gpt-6.1', label: 'GPT-6.1' }, { slug: 'gpt-6.1-mini', label: 'GPT-6.1 Mini' }],
    },
  ],
};

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });

const says = (text: string, more: object = {}) => ({ type: 'assistant', payload: { message: { content: [{ type: 'text', text }] }, ...more } });

test('an answer is every step of its last turn, without what a sub-agent said', () => {
  assert.equal(answerText([
    { type: 'user', payload: {} },
    says('First.'),
    { type: 'assistant', payload: { message: { content: [{ type: 'tool_use', name: 'Read' }] } } },
    says('inner', { parent_tool_use_id: 't1' }),
    says('Second.'),
    { type: 'result', payload: {} },
  ]), 'First.\n\nSecond.');
  assert.equal(answerText([says('overloaded'), { type: 'result', payload: {} }, says('The answer.')]), 'The answer.');
  assert.equal(answerText([]), '');
});

test('the card names the model that answered', () => {
  const name = (backend: string, model: string, answered_model: string | null) =>
    candidateName(CATALOG, { backend, model, answered_model } as Candidate);
  assert.deepEqual(name('claude', 'opus', null), { name: 'Opus', asked: null });
  // An alias and the version behind it are the model that was chosen.
  assert.deepEqual(name('claude', 'opus', 'claude-opus-5-6'), { name: 'Opus', asked: null });
  assert.deepEqual(name('codex', 'gpt-6.1', 'gpt-6.1-2026-11-02'), { name: 'GPT-6.1', asked: null });
  assert.deepEqual(name('claude@work', 'opus', null), { name: 'Opus · Work', asked: null });
  assert.deepEqual(name('claude', 'opus', 'claude-sonnet-5-6'), { name: 'Sonnet', asked: 'Opus' });
  assert.deepEqual(name('codex', 'gpt-6.1', 'gpt-6.1-mini'), { name: 'GPT-6.1 Mini', asked: 'GPT-6.1' });
  assert.deepEqual(name('codex', 'gpt-6.1', 'unlisted-1'), { name: 'unlisted-1', asked: 'GPT-6.1' });
});

test('a comparison stands before the turn that came after it, else at the end', () => {
  const at = (group: string, started_at: number) => ({ group, started_at }) as Comparison;
  const shown = [{ id: 'u1', at: 10 }, { id: 'a1' }, { id: 'u2', at: 30 }, { id: 'a2' }];
  const places = placeComparisons([at('old', 5), at('mid', 20), at('new', 40)], shown, false);
  assert.deepEqual([...places].map(([id, list]) => [id, list.map(({ group }) => group)]), [['u1', ['old']], ['u2', ['mid']], [null, ['new']]]);
  // Its place may be further up, in messages not loaded yet.
  assert.equal(placeComparisons([at('old', 5)], shown, true).size, 0);
  assert.equal(placeComparisons([at('new', 40)], shown, true).get(null)?.length, 1);
});

test('a long answer is read page after page', async () => {
  const urls: string[] = [];
  globalThis.fetch = (async (url: string) => {
    urls.push(url);
    return url.includes('before=5')
      ? Response.json({ events: [{ id: 1, timestamp: 1, ...says('Start.') }], has_more: false, oldest_event_id: 1 })
      : Response.json({ events: [{ id: 5, timestamp: 5, ...says('End.') }], has_more: true, oldest_event_id: 5 });
  }) as typeof fetch;
  assert.equal(await readAnswer('m 1'), 'Start.\n\nEnd.');
  assert.equal(urls.length, 2);
  assert.ok(urls.every((url) => url.startsWith('/api/ui/missions/m%201?')));
});
