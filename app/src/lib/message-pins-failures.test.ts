/**
 * Pinning when the daemon says no, or the answer is lost: what the buttons show
 * afterwards must be what the daemon holds.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { forgetAllChatMissions } from './chat-mission-cache';

const row = (id: number) => ({ event_id: id, role: 'agent', timestamp: 1, text: `message ${id}` });

test('a refused unpin reads the list again, so a pin that is gone leaves it', async () => {
  let held = [row(5)];
  let reads = 0;
  globalThis.fetch = (async (url: string) => {
    if (String(url).endsWith('/message-pins')) {
      reads++;
      return Response.json({ agent_name: 'sable.main', owner: null, pins: held });
    }
    return Response.json({ code: 'message_not_found' }, { status: 404 });
  }) as typeof fetch;
  forgetAllChatMissions();
  const { loadMessagePins, setMessagePinned } = await import('./message-pins');
  await loadMessagePins('m-refused');
  held = []; // The message was cut from another window since.
  await setMessagePinned('m-refused', 5, false);
  assert.equal(reads, 2);
});

test('a pin whose answer is lost on the way back reads the list again', async () => {
  let reads = 0;
  globalThis.fetch = (async (url: string) => {
    if (String(url).endsWith('/message-pins')) {
      reads++;
      return Response.json({ agent_name: 'sable.main', owner: null, pins: [] });
    }
    throw new TypeError('network error'); // The daemon may well have written it.
  }) as typeof fetch;
  forgetAllChatMissions();
  const { loadMessagePins, setMessagePinned } = await import('./message-pins');
  await loadMessagePins('m-lost');
  await setMessagePinned('m-lost', 5, true);
  assert.equal(reads, 2);
});
