import assert from 'node:assert/strict';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import { captureSettingsReturn, openSettingsFromAnywhere } from './settings-navigation';

/**
 * Next patches `history.pushState` and takes an entry that already carries its
 * marker (`__NA`) for one of its own: the address changes, the page is not told.
 */
function onNextPage(address: string, run: (seen: string[]) => void): void {
  const dom = new JSDOM('', { url: address });
  const saved = Object.getOwnPropertyDescriptor(globalThis, 'window');
  Object.defineProperty(globalThis, 'window', { value: dom.window, configurable: true, writable: true });
  const { history } = dom.window;
  history.replaceState({ __NA: true }, '');
  const original = history.pushState.bind(history);
  const seen: string[] = [];
  history.pushState = (data: { __NA?: boolean } | null, unused: string, url?: string | URL | null) => {
    if (!data?.__NA) seen.push(String(url));
    original(data, unused, url);
  };
  try {
    run(seen);
  } finally {
    if (saved) Object.defineProperty(globalThis, 'window', saved);
    else Reflect.deleteProperty(globalThis, 'window');
    dom.window.close();
  }
}

test('opening the settings from anywhere reaches the router', () => {
  onNextPage('http://localhost/chat?mission=m1', (seen) => {
    openSettingsFromAnywhere({ category: 'interface', tab: 'voice' });
    assert.equal(seen.length, 1, 'the router saw the new address');
    const url = new URL(seen[0]!, 'http://localhost');
    assert.equal(url.searchParams.get('settings'), 'interface/voice');
    assert.equal(url.searchParams.get('mission'), 'm1');
  });
});

test('the way back to the settings reaches the router', () => {
  onNextPage('http://localhost/chat?settings=interface%2Fvoice', (seen) => {
    const back = captureSettingsReturn();
    window.history.replaceState({ __NA: true }, '', '/chat');
    back();
    assert.equal(seen.length, 1, 'the router saw the new address');
    assert.equal(new URL(seen[0]!, 'http://localhost').searchParams.get('settings'), 'interface/voice');
  });
});
