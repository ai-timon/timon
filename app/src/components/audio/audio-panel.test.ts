/**
 * The audio pop-up mounted in jsdom with fake devices: each cut does its own
 * job, a refused permission is said, the chosen device is stored, and the
 * review dialog never sends on its own.
 */
import { strict as assert } from 'node:assert';
import { after, test } from 'node:test';
import { JSDOM } from 'jsdom';

import { waitUntil } from '@/lib/test-wait';

const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', { url: 'http://localhost/', pretendToBeVisual: true });
const win = dom.window as unknown as Record<string, unknown>;
for (const key of ['window', 'document', 'Node', 'Element', 'HTMLElement', 'HTMLInputElement', 'HTMLTextAreaElement', 'HTMLSelectElement', 'MutationObserver', 'DocumentFragment', 'NodeFilter', 'Event', 'CustomEvent', 'KeyboardEvent', 'MouseEvent', 'FocusEvent', 'PointerEvent', 'getComputedStyle', 'localStorage', 'requestAnimationFrame', 'cancelAnimationFrame']) {
  const bound = key === 'getComputedStyle' || key === 'requestAnimationFrame' || key === 'cancelAnimationFrame';
  Object.defineProperty(globalThis, key, { configurable: true, writable: true, value: key === 'window' ? dom.window : bound ? (win[key] as () => void).bind(dom.window) : win[key] });
}
let refuse = true;
const track = { stopped: false, stop() { this.stopped = true; }, addEventListener: () => {} };
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: dom.window.navigator });
Object.defineProperty(dom.window.navigator, 'mediaDevices', {
  configurable: true,
  value: {
    getUserMedia: async () => {
      if (refuse) throw Object.assign(new Error('no'), { name: 'NotAllowedError' });
      return { getTracks: () => [track], getAudioTracks: () => [track] };
    },
    enumerateDevices: async () => [{ kind: 'audioinput', deviceId: 'usb', label: 'USB mic' }],
    addEventListener: () => {},
    removeEventListener: () => {},
  },
});
Object.defineProperty(globalThis, 'AudioContext', {
  configurable: true,
  value: class {
    state = 'running';
    createAnalyser() { return { fftSize: 0, getByteTimeDomainData: (d: Uint8Array) => d.fill(128) }; }
    createMediaStreamSource() { return { connect: () => {} }; }
    async resume() {}
    async close() { this.state = 'closed'; }
  },
});
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

after(() => dom.window.close());

const $ = <T extends Element = HTMLElement>(selector: string) => dom.window.document.querySelector<T & HTMLElement>(selector);

async function mount(element: (React: typeof import('react')) => Promise<import('react').ReactElement>) {
  const React = await import('react');
  const { createRoot } = await import('react-dom/client');
  const root = createRoot(dom.window.document.getElementById('root')!);
  const node = await element(React);
  await React.act(async () => { root.render(node); });
  const click = async (selector: string) => {
    await React.act(async () => { $(selector)!.click(); });
  };
  return { React, click, unmount: () => React.act(async () => { root.unmount(); }) };
}

test('permission, device choice and the two cuts', async () => {
  const state = await import('@/lib/audio/audio-state');
  const { loadInputDevice } = await import('@/lib/audio/devices');
  const view = await mount(async (React) => {
    const { AudioPanel } = await import('./audio-panel');
    return React.createElement(AudioPanel, { agentName: 'a', cwd: null, recording: false, responding: false, gptLive: false });
  });
  await view.click('[data-audio-panel-trigger]');

  await view.click('[data-mic-test]');
  const act = view.React.act;
  await waitUntil(act, () => $('[data-audio-status]')!.getAttribute('data-audio-status') === 'error', 'the error state');
  assert.match($('[role="alert"]')!.textContent!, /permission refused/i);

  refuse = false;
  await view.click('[data-mic-test]');
  await waitUntil(act, () => $('[data-mic-test]')!.textContent === 'Stop test', 'the running test');

  const select = $<HTMLSelectElement>('[data-input-device]')!;
  await view.React.act(async () => {
    select.value = 'usb';
    select.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
  });
  assert.equal(loadInputDevice(), 'usb');
  assert.equal(track.stopped, true, 'changing the device ends the running test');

  await view.click('[data-cut-voice]');
  assert.equal(state.getAudioState().voiceCut, true);
  assert.equal(state.getAudioState().micCut, false);
  assert.equal(($('[data-mic-test]') as HTMLButtonElement).disabled, false);

  track.stopped = false;
  await view.click('[data-mic-test]');
  await waitUntil(act, () => $('[data-mic-test]')!.textContent === 'Stop test', 'the second test');
  await view.click('[data-cut-mic]');
  assert.equal(track.stopped, true);
  assert.equal(($('[data-mic-test]') as HTMLButtonElement).disabled, true);
  await view.unmount();
  state.resetAudioStateForTests();
});

test('the dictation settings button closes the panel, which would cover them', async () => {
  const view = await mount(async (React) => {
    const { AudioPanel } = await import('./audio-panel');
    return React.createElement(AudioPanel, { agentName: 'a', cwd: null, recording: false, responding: false, gptLive: false });
  });
  await view.click('[data-audio-panel-trigger]');
  assert.ok($('[role="dialog"]'), 'the panel is open');
  await view.click('[data-dictation-settings]');
  assert.equal($('[role="dialog"]') === null, true, 'the panel is closed');
  await view.unmount();
});

test('the review dialog shows what leaves, and only Send sends', async () => {
  const sent: string[] = [];
  const kept: string[] = [];
  const view = await mount(async (React) => {
    const { SendReview } = await import('@/components/chat/send-review');
    return React.createElement(SendReview, {
      draft: 'hello', quotes: [], boxed: [], attachments: [], canSend: true,
      onKeep: (d: string) => kept.push(d), onSend: (d: string) => sent.push(d),
    });
  });
  await view.click('[data-send-review-trigger]');
  assert.equal($('[data-review-outgoing]')!.textContent, 'hello');
  await view.click('[data-review-cancel]');
  assert.deepEqual([sent, kept], [[], []]);
  await view.click('[data-send-review-trigger]');
  await view.click('[data-review-keep]');
  assert.deepEqual([sent, kept], [[], ['hello']]);
  await view.click('[data-send-review-trigger]');
  await view.click('[data-review-send]');
  assert.deepEqual(sent, ['hello']);
  await view.unmount();
});
