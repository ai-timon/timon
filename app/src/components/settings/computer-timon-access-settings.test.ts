/**
 * Settings › Security › Computer use in Timon: the level shown is the daemon's, full access is asked twice and stays
 * said in amber, and a level the daemon refused is never shown as chosen.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

type Call = { method: string; body: string | null };

async function withPane(answer: (method: string) => Response, run: (env: {
  choose: (letter: string) => Promise<void>;
  calls: Call[];
  text: () => string;
  hint: () => HTMLElement;
  /** Presses a button of the question asked on the row. */
  answer: (name: string) => Promise<void>;
}) => Promise<void>): Promise<void> {
  const { JSDOM } = await import('jsdom');
  const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost/', pretendToBeVisual: true });
  const saved = new Map<string, PropertyDescriptor | undefined>();
  const install = (key: string, value: unknown) => {
    if (!saved.has(key)) saved.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  };
  for (const key of ['window', 'document', 'navigator', 'HTMLElement', 'Element', 'Node', 'MutationObserver', 'getComputedStyle', 'requestAnimationFrame', 'cancelAnimationFrame', 'KeyboardEvent', 'MouseEvent', 'Event', 'CustomEvent', 'NodeFilter', 'DocumentFragment', 'ShadowRoot', 'FocusEvent']) {
    const value = (dom.window as unknown as Record<string, unknown>)[key];
    install(key, key === 'window' ? dom.window : typeof value === 'function' && /^[a-z]/.test(key) ? value.bind(dom.window) : value);
  }
  install('IS_REACT_ACT_ENVIRONMENT', true);
  const calls: Call[] = [];
  install('fetch', async (url: string, init: RequestInit = {}) => {
    assert.equal(url, '/api/ui/computer/timon-access');
    const method = init.method ?? 'GET';
    calls.push({ method, body: typeof init.body === 'string' ? init.body : null });
    return answer(method);
  });
  const React = await import('react');
  install('React', React);
  const { createRoot } = await import('react-dom/client');
  const { ComputerTimonAccessSettings } = await import('./computer-timon-access-settings');
  const root = createRoot(document.getElementById('root')!);
  const settle = () => React.act(async () => { await new Promise((resolve) => setTimeout(resolve, 10)); });
  try {
    await React.act(async () => { root.render(React.createElement(ComputerTimonAccessSettings)); });
    await settle();
    await run({
      calls,
      text: () => document.getElementById('root')!.textContent ?? '',
      hint: () => document.querySelector<HTMLElement>('[data-level]')!,
      answer: async (name) => {
        const button = Array.from(document.querySelectorAll<HTMLElement>('[role="alertdialog"] button')).find((one) => one.textContent === name);
        assert.ok(button, `the question offers ${name}`);
        await React.act(async () => { button.click(); });
        await settle();
      },
      // The closed list takes the first letter of a choice, as a native one does.
      choose: async (letter) => {
        const trigger = document.querySelector<HTMLElement>('[role="combobox"]');
        assert.ok(trigger, 'the list is shown');
        await React.act(async () => { trigger.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: letter, bubbles: true })); });
        await settle();
      },
    });
  } finally {
    await React.act(async () => { root.unmount(); });
    await new Promise((resolve) => setTimeout(resolve, 20));
    for (const [key, descriptor] of saved) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
    dom.window.close();
  }
}

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

test('protected access is saved at once; full access only after the warning is accepted', async () => {
  const { t } = await import('@/lib/i18n');
  let level = 'off';
  let next = 'protected';
  await withPane((method) => { if (method === 'PUT') level = next; return json(200, { ok: true, level }); }, async ({ choose, answer, calls, hint }) => {
    assert.equal(hint().dataset.level, 'off');
    await choose('P');
    assert.equal(calls.at(-1)?.body, '{"level":"protected"}');
    assert.equal(hint().dataset.level, 'protected');
    assert.ok(!hint().className.includes('text-warning'));

    next = 'full';
    // The list forgets the last letter after a second: typed sooner, "F" would continue "P".
    const forget = () => new Promise((resolve) => setTimeout(resolve, 1100));
    const question = () => document.querySelector<HTMLElement>('#root [role="alertdialog"]');
    const before = calls.length;
    await forget();
    await choose('F');
    assert.match(question()?.textContent ?? '', /click Allow on its own requests/, 'asked on the row');
    assert.equal(calls.length, before);
    await answer('Cancel');
    assert.ok(!question());
    assert.equal(calls.length, before, 'nothing is sent when the warning is declined');
    assert.equal(hint().dataset.level, 'protected');
    await forget();
    await choose('F');
    await answer(t('computerTimonAccess.confirmFull.confirm'));
    assert.ok(!question());
    assert.equal(calls.at(-1)?.body, '{"level":"full"}');
    assert.ok(hint().className.includes('text-warning'));
    assert.match(hint().textContent ?? '', /approving their own requests/);
  });
});

test('a refused change leaves the level as it was, and an account without the right sees no control', async () => {
  await withPane((method) => (method === 'PUT' ? json(403, { error: { code: 'computer_timon_access_people_only', message: 'no' } }) : json(200, { ok: true, level: 'off' })),
    async ({ choose, calls, hint }) => {
      await choose('P');
      assert.equal(calls.at(-1)?.method, 'PUT');
      assert.equal(hint().dataset.level, 'off');
    });
  await withPane(() => json(403, { error: 'forbidden' }), async ({ text }) => {
    assert.match(text(), /Only the superadmin/);
    assert.ok(!document.querySelector('[role="combobox"]'));
  });
  // A daemon that answers something else is not read as "off".
  await withPane(() => json(200, { ok: true, level: 'everything' }), async ({ text }) => {
    assert.match(text(), /could not be loaded/);
  });
});
