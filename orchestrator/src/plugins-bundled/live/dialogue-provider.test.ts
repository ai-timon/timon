/**
 * The dialogue's provider: the one the settings name when it can run, with
 * its model; else Timon's default, said so, without the other provider's model.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chooseDialogueProvider, readDialogueEffort } from './dialogue-provider.js';
import { DialogueUnavailable } from './dialogue.js';

const refusals: Record<string, string> = { codex: 'is not installed', remote: 'cannot run without tools' };
const base = { defaultBackend: () => 'claude', refusal: (b: string) => refusals[b] ?? null };

test('nothing named: the default provider, with the model named if any', () => {
  assert.deepEqual(chooseDialogueProvider({ ...base, preferred: '', model: '' }), { backend: 'claude', model: undefined, note: null });
  assert.deepEqual(chooseDialogueProvider({ ...base, preferred: '', model: 'haiku' }), { backend: 'claude', model: 'haiku', note: null });
});

test('a provider named that can run is used, with its model', () => {
  assert.deepEqual(chooseDialogueProvider({ ...base, preferred: 'gemini', model: 'flash' }), { backend: 'gemini', model: 'flash', note: null });
});

test('a provider named that cannot run: the default, said so, without the other model', () => {
  assert.deepEqual(chooseDialogueProvider({ ...base, preferred: 'codex', model: 'gpt-mini' }), { backend: 'claude', model: undefined, note: 'codex: is not installed' });
});

test('no provider able to run: unavailable, with every reason', () => {
  assert.throws(() => chooseDialogueProvider({ ...base, defaultBackend: () => 'remote', preferred: 'codex', model: '' }),
    (err: unknown) => err instanceof DialogueUnavailable && /codex: is not installed; remote: cannot run without tools/.test((err as Error).message));
  assert.throws(() => chooseDialogueProvider({ ...base, defaultBackend: () => null, preferred: '', model: '' }), DialogueUnavailable);
});

test('the dialogue\'s thinking level: a plain word, else none (the model\'s own)', () => {
  assert.equal(readDialogueEffort(''), undefined);
  assert.equal(readDialogueEffort(' Low '), 'low');
  assert.equal(readDialogueEffort('low --model x'), undefined, 'never more than one word on the command line');
  assert.equal(readDialogueEffort('high"'), undefined);
});
