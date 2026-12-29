import assert from 'node:assert/strict';
import test from 'node:test';

import { microExclusif } from './stt-mic-exclusif';

interface FakeNavigator {
  userAgent: string;
  userAgentData?: { mobile?: boolean; platform?: string };
}

const UA = {
  androidTablet:
    'Mozilla/5.0 (Linux; Android 14; SM-X710) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
  androidPhone:
    'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36',
  androidFirefox: 'Mozilla/5.0 (Android 14; Tablet; rv:132.0) Gecko/132.0 Firefox/132.0',
  iphone:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
  ipad:
    'Mozilla/5.0 (iPad; CPU OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
  windowsChrome:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
  macChrome:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
  linuxChrome:
    'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
  macSafari:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15',
  windowsFirefox: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:132.0) Gecko/20100101 Firefox/132.0',
};

/** Runs the check with these globals, then puts the real ones back. */
function detect(globals: { window: unknown; navigator: FakeNavigator | undefined }): boolean {
  const keys = ['window', 'navigator'] as const;
  const before = keys.map((key) => Object.getOwnPropertyDescriptor(globalThis, key));
  try {
    for (const key of keys) {
      Object.defineProperty(globalThis, key, { value: globals[key], configurable: true, writable: true });
    }
    return microExclusif();
  } finally {
    keys.forEach((key, i) => {
      const descriptor = before[i];
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    });
  }
}

const inBrowser = (navigator: FakeNavigator): boolean => detect({ window: {}, navigator });

test('server rendering has no microphone to protect', () => {
  assert.equal(detect({ window: undefined, navigator: undefined }), false);
  assert.equal(detect({ window: undefined, navigator: { userAgent: UA.androidPhone } }), false);
  assert.equal(detect({ window: {}, navigator: undefined }), false);
});

test('#811: an Android tablet is exclusive although Chromium reports mobile: false', () => {
  // The reduced user agent on purpose: the platform alone must be enough.
  assert.equal(
    inBrowser({ userAgent: UA.linuxChrome, userAgentData: { mobile: false, platform: 'Android' } }),
    true,
  );
  assert.equal(
    inBrowser({ userAgent: UA.androidTablet, userAgentData: { mobile: false, platform: 'Android' } }),
    true,
  );
});

test('#811: without a usable platform, the user agent identifies the Android tablet', () => {
  assert.equal(inBrowser({ userAgent: UA.androidTablet, userAgentData: { mobile: false } }), true);
  assert.equal(inBrowser({ userAgent: UA.androidTablet, userAgentData: { mobile: false, platform: '' } }), true);
});

test('an Android phone is exclusive', () => {
  assert.equal(
    inBrowser({ userAgent: UA.androidPhone, userAgentData: { mobile: true, platform: 'Android' } }),
    true,
  );
  // `mobile: true` is conclusive by itself.
  assert.equal(inBrowser({ userAgent: UA.linuxChrome, userAgentData: { mobile: true } }), true);
});

test('desktop Chrome keeps the visualiser', () => {
  const desktops = [
    { platform: 'Windows', userAgent: UA.windowsChrome },
    { platform: 'macOS', userAgent: UA.macChrome },
    { platform: 'Linux', userAgent: UA.linuxChrome },
  ];
  for (const { platform, userAgent } of desktops) {
    assert.equal(inBrowser({ userAgent, userAgentData: { mobile: false, platform } }), false, platform);
  }
});

test('a browser without userAgentData is judged on its user agent', () => {
  for (const name of ['ipad', 'iphone', 'androidPhone', 'androidFirefox'] as const) {
    assert.equal(inBrowser({ userAgent: UA[name] }), true, name);
  }
  for (const name of ['macSafari', 'windowsFirefox'] as const) {
    assert.equal(inBrowser({ userAgent: UA[name] }), false, name);
  }
});
