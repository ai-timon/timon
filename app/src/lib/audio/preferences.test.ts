/** The panel's preferences survive a restart, stay within bounds, reset, and report a folder that is gone. */
import { strict as assert } from 'node:assert';
import { test } from 'node:test';

import {
  DEFAULT_PREFERENCES, applyVoice, checkFolder, loadPreferences, savePreferences,
} from './preferences';

function memory(initial: Record<string, string> = {}): Storage {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => { data.set(key, value); },
    removeItem: (key: string) => { data.delete(key); },
  } as unknown as Storage;
}

test('what was saved is read back after a restart', () => {
  const store = memory();
  const chosen = { ...DEFAULT_PREFERENCES, voiceURI: 'voice-a', rate: 1.4, volume: 0.3, font: 'serif' as const, width: 600 };
  savePreferences(chosen, store);
  assert.deepEqual(loadPreferences(store), chosen);
});

test('saving the defaults forgets the entry', () => {
  const store = memory();
  savePreferences({ ...DEFAULT_PREFERENCES, fontSize: 16 }, store);
  savePreferences(DEFAULT_PREFERENCES, store);
  assert.equal(store.getItem('timon.audio.preferences.v1'), null);
  assert.deepEqual(loadPreferences(store), DEFAULT_PREFERENCES);
});

test('out-of-bounds, unknown and corrupt values never reach the screen', () => {
  const store = memory({ 'timon.audio.preferences.v1': JSON.stringify({ rate: 40, volume: -1, width: 10, height: 1e9, font: 'mono', fontSize: 'big', token: 'x' }) });
  assert.deepEqual(loadPreferences(store), { ...DEFAULT_PREFERENCES, rate: 2, volume: 0, width: 320, height: 900 });
  assert.deepEqual(loadPreferences(memory({ 'timon.audio.preferences.v1': '{' })), DEFAULT_PREFERENCES);
});

test('a saved voice that is gone leaves the system voice', () => {
  const utterance = { voice: null, rate: 0, volume: 0 } as unknown as SpeechSynthesisUtterance;
  applyVoice(utterance, [], { ...DEFAULT_PREFERENCES, voiceURI: 'gone', rate: 1.2, volume: 0.5 });
  assert.equal(utterance.voice, null);
  assert.equal(utterance.rate, 1.2);
  assert.equal(utterance.volume, 0.5);
});

test('a folder is checked by listing it, and nothing is granted or moved', async () => {
  const answer = (status: number, body: unknown) => (async (url: string | URL | Request, init?: RequestInit) => {
    assert.match(String(url), /^\/api\/ui\/host\/directories\?path=/);
    assert.equal(init?.method, undefined);
    return new Response(JSON.stringify(body), { status });
  }) as typeof fetch;
  assert.equal(await checkFolder('/gone', answer(404, { error: 'not_found' })), 'unavailable');
  assert.equal(await checkFolder('/x', answer(403, { error: 'forbidden' })), 'unknown');
  assert.equal(await checkFolder('/x', (async () => { throw new Error('offline'); }) as typeof fetch), 'unknown');
});
