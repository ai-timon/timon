/** Dictation on the computer, which this package does not offer. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDictation } from '../../../plugins/mobile-app/src/host/voice.js';
import { isAllowed } from '../../../plugins/mobile-app/src/host/bridge.js';

const root = '/api/plugins/timon-remote-phone/voice/';

test('the voice state keeps the shape installed apps read, and offers nothing', () => {
  assert.deepEqual(createDictation().status(), {
    version: 3,
    dictation: { local: false },
    providers: { openai: { configured: false }, gemini: { configured: false } },
  });
});

test('dictation answers that the computer has no model, whatever is sent', async () => {
  const dictation = createDictation();
  for (const body of [{ provider: 'local', language: 'fr', audio: 'AAAAAA==' }, { provider: 'openai' }, null, undefined])
    await assert.rejects(dictation.transcribe('alice', body), { code: 'local_missing', status: 422 });
});

test('the relay lets through the voice state, dictation and calls, and nothing of the former keys', () => {
  assert.equal(isAllowed('GET', root + 'status', 'phone'), true);
  assert.equal(isAllowed('POST', root + 'transcribe', 'phone'), true);
  assert.equal(isAllowed('GET', root + 'transcribe', 'phone'), false);
  assert.equal(isAllowed('POST', root + 'sessions', 'phone'), false);
  for (const method of ['GET', 'PUT', 'DELETE']) assert.equal(isAllowed(method, root + 'keys/openai', 'phone'), false);
  assert.equal(isAllowed('PUT', '/api/plugins/timon-remote-phone/settings', 'phone'), false);
  assert.equal(isAllowed('POST', '/api/plugins/another/voice/transcribe', 'phone'), false);
  assert.equal(isAllowed('DELETE', '/api/devices/another-phone', 'phone'), false);
});
