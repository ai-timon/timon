import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { microExclusif, visualiseurInterdit } from './stt-mic-exclusif';

type FakeNavigator = {
  userAgent: string;
  platform?: string;
  maxTouchPoints?: number;
  userAgentData?: { mobile: boolean; platform: string };
};

function onDevice(t: TestContext, navigator: FakeNavigator): void {
  for (const [name, value] of [['window', {}], ['navigator', navigator]] as const) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true });
    t.after(() => {
      if (before) Object.defineProperty(globalThis, name, before);
      else Reflect.deleteProperty(globalThis, name);
    });
  }
}

const LINUX_UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/140.0.0.0 Safari/537.36';
const ANDROID_TABLET_UA = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 Chrome/140.0.0.0 Safari/537.36';
const MAC_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15';

test('an Android tablet keeps the visualiser off although it says it is not mobile', (t) => {
  onDevice(t, {
    userAgent: ANDROID_TABLET_UA,
    platform: 'Linux armv81',
    maxTouchPoints: 5,
    userAgentData: { mobile: false, platform: 'Android' },
  });
  assert.equal(microExclusif(), true);
  assert.equal(visualiseurInterdit(), true);
});

test('an Android tablet asking for desktop sites is still one', (t) => {
  onDevice(t, {
    userAgent: LINUX_UA,
    platform: 'Linux armv81',
    maxTouchPoints: 5,
    userAgentData: { mobile: false, platform: 'Linux' },
  });
  assert.equal(microExclusif(), true);
});

test('an iPad asking for desktop sites is still one', (t) => {
  onDevice(t, { userAgent: MAC_UA, platform: 'MacIntel', maxTouchPoints: 5 });
  assert.equal(microExclusif(), true);
});

test('computers keep the visualiser, a Linux touch screen included', (t) => {
  onDevice(t, {
    userAgent: LINUX_UA,
    platform: 'Linux x86_64',
    maxTouchPoints: 10,
    userAgentData: { mobile: false, platform: 'Linux' },
  });
  assert.equal(microExclusif(), false);
});

test('a Mac keeps the visualiser', (t) => {
  onDevice(t, { userAgent: MAC_UA, platform: 'MacIntel', maxTouchPoints: 0 });
  assert.equal(microExclusif(), false);
});
