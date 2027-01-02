/**
 * Settings › Agents › Instructions, mounted in jsdom: the file the daemon
 * reports is edited in place, waits with the other drafts of the window, and is
 * written to the daemon's route as plain text.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

async function mount(initial: string) {
  const { JSDOM } = await import('jsdom');
  const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost/', pretendToBeVisual: true });
  const install = (key: string, v: unknown) => Object.defineProperty(globalThis, key, { value: v, configurable: true, writable: true });
  for (const key of ['window', 'document', 'navigator', 'HTMLElement', 'HTMLTextAreaElement', 'Element', 'Node', 'Event', 'MouseEvent'] as const) {
    install(key, (dom.window as unknown as Record<string, unknown>)[key]);
  }
  install('IS_REACT_ACT_ENVIRONMENT', true);
  let content = initial;
  const calls: { url: string; method: string; body: string | null; type: string | null }[] = [];
  install('fetch', async (url: string, init?: { method?: string; body?: string; headers?: Record<string, string> }) => {
    calls.push({ url, method: init?.method ?? 'GET', body: init?.body ?? null, type: init?.headers?.['content-type'] ?? null });
    if (init?.method === 'PUT') { content = init.body ?? ''; return { ok: true, json: async () => ({ ok: true }) }; }
    return { ok: true, json: async () => ({ content, path: '/home/u/.timon/global-instructions.md', max_chars: 32000 }) };
  });
  const React = await import('react');
  install('React', React);
  const { createRoot } = await import('react-dom/client');
  const { GlobalInstructionsSettings } = await import('../plugins-client/settings/global-instructions-settings');
  const root = createRoot(document.getElementById('root')!);
  await React.act(async () => { root.render(React.createElement(GlobalInstructionsSettings)); });
  const act = (fn: () => void) => React.act(async () => { fn(); });
  const unmount = async () => { await React.act(async () => { root.unmount(); }); dom.window.close(); };
  return { calls, act, unmount, window: dom.window };
}

const area = () => document.querySelector('textarea')!;

test('the instructions are there to edit, with their weight and the file they live in', async () => {
  const r = await mount('# Conventions\n\nAnswer in French.');
  try {
    assert.equal(area().value, '# Conventions\n\nAnswer in French.');
    assert.match(document.body.textContent ?? '', /~\d+ tokens/);
    assert.match(document.body.textContent ?? '', /\d+ \/ 32,?000/);
    await r.act(() => document.querySelector<HTMLButtonElement>('button[aria-label="More actions"]')!.click());
    assert.match(document.body.textContent ?? '', /global-instructions\.md/);
  } finally { await r.unmount(); }
});

test('an edit waits for the save bar, which writes it as plain text; taken back, the file shows again', async () => {
  const { clearSettingsDrafts, settingsDrafts, setSettingsDraft } = await import('./settings-drafts');
  const { GLOBAL_INSTRUCTIONS_DRAFT, saveGlobalInstructions } = await import('./global-instructions');
  const r = await mount('old');
  const type = (text: string) => r.act(() => {
    const setter = Object.getOwnPropertyDescriptor(r.window.HTMLTextAreaElement.prototype, 'value')!.set!;
    setter.call(area(), text);
    area().dispatchEvent(new r.window.Event('input', { bubbles: true }));
  });
  try {
    await type('new text');
    assert.equal(settingsDrafts()[GLOBAL_INSTRUCTIONS_DRAFT], 'new text');
    assert.ok(!r.calls.some((c) => c.method === 'PUT'), 'nothing is written while it is typed');
    await r.act(() => clearSettingsDrafts());
    assert.equal(area().value, 'old');

    await type('new text');
    await r.act(() => { void saveGlobalInstructions('new text').then(() => setSettingsDraft(GLOBAL_INSTRUCTIONS_DRAFT, null)); });
    const write = r.calls.find((c) => c.method === 'PUT')!;
    assert.equal(write.url, '/api/ui/global-instructions');
    assert.equal(write.body, 'new text');
    assert.match(write.type ?? '', /^text\/plain/);
    assert.equal(area().value, 'new text', 'the saved text stays once the draft is gone');
    await type('new text');
    assert.ok(!(GLOBAL_INSTRUCTIONS_DRAFT in settingsDrafts()), 'what is saved is no draft');
  } finally { clearSettingsDrafts(); await r.unmount(); }
});

test('an empty file still offers to write it', async () => {
  const r = await mount('');
  try {
    assert.equal(area().value, '');
    assert.ok(area().placeholder);
  } finally { await r.unmount(); }
});
