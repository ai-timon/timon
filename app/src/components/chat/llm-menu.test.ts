/**
 * The composer's model chip (`llm-menu.tsx`) mounted in jsdom against a
 * stubbed daemon: the ModelPicker opened from the chip, the thinking control
 * and the switch confirmation in its footer. A model change on the same
 * engine, a handover to another account of the same vendor (preview, two
 * doors), an account to sign in again, a turn in flight, and a stored
 * setting that applies at once.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { waitUntil } from '../../lib/test-wait';
import type { BackendCatalog } from '@/lib/backends';
import type { SwitchContextChoice } from './llm-menu';

const LEVELS = ['low', 'medium', 'high'];

const CATALOG: BackendCatalog = {
  defaultBackend: 'claude',
  backends: [
    {
      id: 'claude', label: 'Claude', vendor: 'Anthropic', brand: 'anthropic', defaultModel: 'opus',
      models: [
        { slug: 'opus', label: 'Opus', presetRank: 1, supportedReasoningLevels: LEVELS },
        { slug: 'sonnet', label: 'Sonnet', presetRank: 2, supportedReasoningLevels: ['low', 'medium'] },
      ],
    },
    {
      id: 'claude@perso', label: 'Claude', vendor: 'Anthropic', brand: 'anthropic', defaultModel: 'opus',
      instanceOf: 'claude', account: { id: 'perso', name: 'Perso', state: 'active' },
      models: [{ slug: 'opus', label: 'Opus', presetRank: 1, supportedReasoningLevels: LEVELS }],
    },
    {
      id: 'claude@krz', label: 'Claude', vendor: 'Anthropic', brand: 'anthropic', defaultModel: 'opus',
      instanceOf: 'claude', account: { id: 'krz', name: 'KRZDIGITAL', state: 'reauth' },
      models: [{ slug: 'opus', label: 'Opus', presetRank: 1 }],
    },
    {
      id: 'codex', label: 'Codex', vendor: 'OpenAI', brand: 'openai', defaultModel: 'gpt-5.5',
      models: [{ slug: 'gpt-5.5', label: 'GPT-5.5' }],
    },
  ],
};

type Call = { backend: string; model: string; contextMode: SwitchContextChoice };

async function mount(catalog: BackendCatalog = CATALOG) {
  const { JSDOM } = await import('jsdom');
  const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost/chat', pretendToBeVisual: true });
  const saved = new Map<string, PropertyDescriptor | undefined>();
  const install = (key: string, value: unknown) => {
    saved.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  };
  for (const key of ['window', 'self', 'document', 'navigator', 'HTMLElement', 'HTMLInputElement', 'HTMLButtonElement', 'Element', 'Node', 'NodeFilter',
    'MutationObserver', 'CustomEvent', 'Event', 'KeyboardEvent', 'MouseEvent', 'PointerEvent', 'FocusEvent', 'DocumentFragment'] as const) {
    install(key, (dom.window as unknown as Record<string, unknown>)[key]);
  }
  install('getComputedStyle', dom.window.getComputedStyle.bind(dom.window));
  install('requestAnimationFrame', dom.window.requestAnimationFrame.bind(dom.window));
  install('cancelAnimationFrame', dom.window.cancelAnimationFrame.bind(dom.window));
  install('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  install('IS_REACT_ACT_ENVIRONMENT', true);
  const previews: string[] = [];
  install('fetch', async (input: string) => {
    const url = String(input);
    const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
    if (url.includes('/api/ui/backends/catalog')) return json(catalog);
    if (url.endsWith('/api/ui/prefs/model-favorites')) return json({ favorites: [] });
    if (url.includes('/switch-preview')) {
      previews.push(url);
      return json({ ok: true, transcriptTokens: 12_000, fitsWhole: true, mode: 'transcript' });
    }
    // Codex's account cannot run, and Claude's `krz` one is to sign in again: the daemon leaves both out.
    if (/^\/api\/ui\/missions\/m\d\/compare$/.test(url)) return json({ backends: ['claude', 'claude@perso'], groups: [] });
    return json({ error: 'not found' }, 404);
  });

  const React = await import('react');
  install('React', React);
  const { createRoot } = await import('react-dom/client');
  const { setLocale, getLocale } = await import('@/lib/i18n');
  const previousLocale = getLocale();
  setLocale('en');
  const { invalidateBackendCatalog } = await import('@/lib/backends');
  const { resetModelFavoritesForTest } = await import('@/hooks/use-model-favorites');
  invalidateBackendCatalog();
  resetModelFavoritesForTest();
  const { LlmMenu } = await import('./llm-menu');

  const root = createRoot(document.getElementById('root')!);
  const until = (condition: () => boolean, what: string) => waitUntil(React.act, condition, what);
  const $ = <T extends Element = HTMLElement>(selector: string) => document.querySelector<T>(selector);
  const rows = () => Array.from(document.querySelectorAll<HTMLButtonElement>('[data-picker-row]'));
  const row = (text: string) => rows().find((el) => el.textContent?.includes(text));
  const rail = (label: string) => $<HTMLButtonElement>(`nav button[aria-label="${label}"]`);
  const button = (text: string) => Array.from(document.querySelectorAll<HTMLButtonElement>('button')).find((b) => b.textContent === text);
  const chip = () => $<HTMLButtonElement>('button[aria-haspopup="dialog"]');
  const confirmation = () => $('[role="group"][aria-label="Switch LLM?"]');
  const click = async (el: Element | null | undefined) => {
    assert.ok(el, 'element to click');
    await React.act(async () => { (el as HTMLElement).click(); });
  };
  const key = async (el: Element | null, k: string) => {
    assert.ok(el, `element for ${k}`);
    await React.act(async () => {
      el.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
    });
  };

  const calls: Call[] = [];
  const efforts: (string | null)[] = [];
  const render = async (props: Record<string, unknown>) => {
    await React.act(async () => {
      root.render(React.createElement(LlmMenu, {
        backend: 'claude',
        model: 'opus',
        reasoningEffort: null,
        onReasoningEffort: async (effort: string | null) => { efforts.push(effort); },
        onPick: async (backend: string, model: string, contextMode: SwitchContextChoice) => { calls.push({ backend, model, contextMode }); },
        missionId: 'm1',
        children: React.createElement('button', { type: 'button' as const, className: 'chip' }, 'model chip'),
        ...props,
      }));
    });
  };
  const openMenu = async () => {
    await click(chip());
    await until(() => rows().length > 0, 'the picker to list models');
  };
  const unmount = async () => {
    await React.act(async () => { root.unmount(); });
    await new Promise((r) => setTimeout(r, 0));
    setLocale(previousLocale);
    dom.window.close();
    for (const [k, descriptor] of saved) {
      if (descriptor) Object.defineProperty(globalThis, k, descriptor);
      else delete (globalThis as Record<string, unknown>)[k];
    }
  };
  return { React, render, openMenu, until, rows, row, rail, button, chip, confirmation, click, key, $, calls, efforts, previews, unmount };
}

async function withMenu(
  props: Record<string, unknown>,
  body: (m: Awaited<ReturnType<typeof mount>>) => Promise<void>,
  catalog?: BackendCatalog,
): Promise<void> {
  const m = await mount(catalog);
  try {
    await m.render(props);
    await m.openMenu();
    await body(m);
  } finally {
    await m.unmount();
  }
}

test('the chip opens the picker on the account of the next turn, with the thinking control in its footer', async () => {
  await withMenu({ backend: 'claude@perso', model: 'opus', reasoningEffort: 'high' }, async (m) => {
    assert.equal(m.chip()?.textContent, 'model chip', 'the caller\'s own trigger');
    assert.equal(m.chip()?.getAttribute('aria-expanded'), 'true');
    assert.equal(m.rail('Anthropic · Perso')?.getAttribute('aria-pressed'), 'true');
    assert.equal(m.row('Opus')?.getAttribute('aria-pressed'), 'true');
    const slider = m.$<HTMLInputElement>('input[type="range"]');
    assert.ok(slider, 'the thinking slider');
    assert.equal(slider.value, '3', 'the stop of "high"');
  });
});

test('a versioned model keeps the thinking control with the built-in entries gone from the list', async () => {
  const versionedOnly: BackendCatalog = {
    defaultBackend: 'claude',
    backends: [{
      id: 'claude', label: 'Claude', vendor: 'Anthropic', brand: 'anthropic', defaultModel: 'claude-opus-5-6',
      slugPrefixes: ['claude-'],
      models: [{ slug: 'claude-opus-5-6', label: 'Opus 5.6' }],
      unlistedReasoningLevels: { opus: LEVELS },
    }],
  };
  await withMenu({ model: 'claude-opus-5-6', reasoningEffort: 'high' }, async (m) => {
    const slider = m.$<HTMLInputElement>('input[type="range"]');
    assert.ok(slider, 'the thinking slider');
    assert.equal(slider.value, '3', 'the stop of "high"');
  }, versionedOnly);
});

test('same engine: the confirmation applies the model as is, and drops a level the new model does not know', async () => {
  await withMenu({ reasoningEffort: 'high' }, async (m) => {
    await m.click(m.row('Sonnet'));
    assert.ok(m.confirmation(), 'the click arms the switch');
    assert.ok(m.$('[role="dialog"]'), 'the panel stays open');
    assert.equal(m.button('Compact'), undefined, 'no handover, no compaction door');
    assert.deepEqual(m.calls, []);
    await m.click(m.button('Switch'));
    assert.deepEqual(m.calls, [{ backend: 'claude', model: 'sonnet', contextMode: 'auto' }]);
    await m.until(() => m.efforts.length === 1, 'the level to be reset');
    assert.deepEqual(m.efforts, [null]);
    assert.equal(m.$('[role="dialog"]'), null, 'closed once the switch leaves');
    assert.deepEqual(m.previews, [], 'nothing crosses, nothing to preview');
  });
});

test('another account of the same vendor is a handover: preview, two doors, the whole thread by default', async () => {
  await withMenu({}, async (m) => {
    await m.click(m.rail('Anthropic · Perso'));
    await m.click(m.row('Opus'));
    await m.until(() => !!m.confirmation()?.textContent?.includes('~12 k tokens'), 'the context preview');
    assert.match(m.previews[0] ?? '', /\/missions\/m1\/switch-preview\?backend=claude%40perso$/);
    assert.ok(m.button('Compact'));
    await m.click(m.button('Hand over whole'));
    assert.deepEqual(m.calls, [{ backend: 'claude@perso', model: 'opus', contextMode: 'transcript' }]);
    assert.deepEqual(m.efforts, [], 'the level is known by the new model');
  });
});

test('the summary door hands the context over compacted', async () => {
  await withMenu({}, async (m) => {
    await m.click(m.rail('OpenAI'));
    await m.click(m.row('GPT-5.5'));
    await m.until(() => m.previews.length === 1, 'the preview');
    await m.click(m.button('Compact'));
    assert.deepEqual(m.calls, [{ backend: 'codex', model: 'gpt-5.5', contextMode: 'summary' }]);
  });
});

test('an account to sign in again cannot be picked; Escape on the confirmation goes back to the list', async () => {
  await withMenu({}, async (m) => {
    await m.click(m.rail('Anthropic · KRZDIGITAL'));
    assert.equal(m.row('Opus')?.disabled, true);
    await m.click(m.row('Opus'));
    assert.equal(m.confirmation(), null);

    await m.click(m.rail('OpenAI'));
    await m.click(m.row('GPT-5.5'));
    assert.ok(m.confirmation());
    await m.key(m.confirmation(), 'Escape');
    assert.equal(m.confirmation(), null);
    assert.ok(m.$('[role="dialog"]'), 'still open on the list');
    assert.deepEqual(m.calls, []);
  });
});

test('a turn in flight blocks a handover, not a model change on the same engine', async () => {
  await withMenu({ thinking: true }, async (m) => {
    assert.ok(document.body.textContent?.includes('turn'), 'the footer says a turn is running');
    await m.click(m.rail('OpenAI'));
    await m.click(m.row('GPT-5.5'));
    assert.ok(m.confirmation()?.textContent?.includes('A turn is running'));
    assert.equal(m.button('Hand over whole')?.disabled, true);
    assert.equal(m.button('Compact')?.disabled, true);

    await m.click(m.rail('Anthropic'));
    await m.click(m.row('Sonnet'));
    assert.equal(m.button('Switch')?.disabled, false);
  });
});

test('re-picking the running model closes without a switch', async () => {
  await withMenu({}, async (m) => {
    await m.click(m.row('Opus'));
    assert.equal(m.$('[role="dialog"]'), null);
    assert.deepEqual(m.calls, []);
  });
});

test('a stored setting (no confirmation) applies the pick at once and shows no thinking control', async () => {
  await withMenu({ confirm: false, missionId: null, onReasoningEffort: undefined, align: 'end' }, async (m) => {
    assert.equal(m.$('input[type="range"]'), null);
    await m.click(m.rail('OpenAI'));
    await m.click(m.row('GPT-5.5'));
    assert.deepEqual(m.calls, [{ backend: 'codex', model: 'gpt-5.5', contextMode: 'auto' }]);
    assert.equal(m.$('[role="dialog"]'), null);
  });
});

test('a switch in flight upstream freezes the chip', async () => {
  const m = await mount();
  try {
    await m.render({ busy: true });
    assert.equal(m.chip()?.disabled, true);
  } finally {
    await m.unmount();
  }
});

const COMPARE = 'Compare several models';
const box = (el: HTMLElement | undefined) => el?.getAttribute('aria-checked');

test('no comparison is offered where the caller does not ask for it', async () => {
  await withMenu({}, async (m) => assert.equal(m.button(COMPARE), undefined));
});

test('comparing: the daemon\'s providers only, two or three boxes, one button', async () => {
  const sent: unknown[] = [];
  const compare = { blocked: null, start: async (models: unknown) => { sent.push(models); return true; } };
  await withMenu({ compare }, async (m) => {
    await m.click(m.button(COMPARE));
    await m.until(() => !!m.$('[role="checkbox"]'), 'the boxes');
    assert.equal(m.rail('OpenAI'), null, 'a provider that cannot answer is not shown');
    assert.equal(m.rail('Anthropic · KRZDIGITAL'), null);
    assert.equal(box(m.row('Opus')), 'true', 'the current model is ticked already');
    assert.equal(m.button('Compare 2 models')?.disabled, true, 'one model is no comparison');

    await m.click(m.row('Sonnet'));
    assert.deepEqual(m.calls, [], 'a box never switches the conversation');
    assert.equal(m.confirmation(), null);
    assert.equal(m.button('Compare 2 models')?.disabled, false);

    await m.click(m.rail('Anthropic · Perso'));
    await m.click(m.row('Opus'));
    assert.ok(m.$('[role="dialog"]')?.textContent?.includes('Opus, Sonnet, Opus'), 'what is ticked elsewhere stays readable');
    await m.click(m.rail('Anthropic'));
    await m.click(m.row('Sonnet'));
    assert.ok(m.button('Compare 2 models'), 'a second click unticks');
    await m.click(m.row('Sonnet'));
    await m.click(m.button('Compare 3 models'));
    assert.deepEqual(sent, [[
      { backend: 'claude', model: 'opus' }, { backend: 'claude@perso', model: 'opus' }, { backend: 'claude', model: 'sonnet' },
    ]]);
    await m.until(() => !m.$('[role="dialog"]'), 'the menu to close once sent');
  });
});

test('comparing: a fourth model cannot be ticked', async () => {
  const wide: BackendCatalog = {
    ...CATALOG,
    backends: CATALOG.backends.map((b) => (b.id === 'claude'
      ? { ...b, models: [...b.models, { slug: 'haiku', label: 'Haiku' }, { slug: 'fable', label: 'Fable' }] } : b)),
  };
  await withMenu({ compare: { blocked: null, start: async () => true } }, async (m) => {
    await m.click(m.button(COMPARE));
    await m.until(() => !!m.$('[role="checkbox"]'), 'the boxes');
    await m.click(m.row('Sonnet'));
    await m.click(m.row('Haiku'));
    assert.equal((m.row('Fable') as HTMLButtonElement).disabled, true);
    assert.equal((m.row('Haiku') as HTMLButtonElement).disabled, false, 'a ticked one can still be unticked');
  }, wide);
});

test('comparing: a refusal keeps the choice, and going back gives the single choice again', async () => {
  await withMenu({ compare: { blocked: null, start: async () => false } }, async (m) => {
    await m.click(m.button(COMPARE));
    await m.until(() => !!m.$('[role="checkbox"]'), 'the boxes');
    await m.click(m.row('Sonnet'));
    await m.click(m.button('Compare 2 models'));
    await m.until(() => m.button('Compare 2 models')?.getAttribute('aria-busy') !== 'true', 'the refusal');
    assert.equal(box(m.row('Sonnet')), 'true');
    await m.click(m.$('button[aria-label="Back to the model choice"]'));
    assert.equal(m.$('[role="checkbox"]'), null);
    assert.equal(m.row('Opus')?.getAttribute('aria-pressed'), 'true');
    assert.ok(m.rail('OpenAI'));
  });
});

test('comparing: a launch that takes its time leaves alone what is ticked for another conversation', async () => {
  let launched!: (started: boolean) => void;
  const compare = { blocked: null, start: () => new Promise<boolean>((resolve) => { launched = resolve; }) };
  await withMenu({ compare }, async (m) => {
    await m.click(m.button(COMPARE));
    await m.until(() => !!m.button('Compare 2 models'), 'the choice');
    await m.click(m.row('Sonnet'));
    await m.click(m.button('Compare 2 models'));

    await m.render({ compare, missionId: 'm2' });
    assert.ok(m.button(COMPARE), 'the ticks of the first conversation are gone');
    await m.click(m.button(COMPARE));
    await m.until(() => !!m.button('Compare 2 models'), 'the choice of the second one');
    await m.click(m.row('Sonnet'));
    await m.React.act(async () => { launched(true); });
    assert.equal(m.button('Compare 2 models')?.disabled, false, 'still open, still ticked');
  });
});

test('comparing: what prevents it is written under the button', async () => {
  await withMenu({ compare: { blocked: 'Write your request first.', start: async () => true } }, async (m) => {
    const entry = m.button(COMPARE);
    assert.equal(entry?.disabled, true);
    assert.equal(document.getElementById(entry!.getAttribute('aria-describedby')!)?.textContent, 'Write your request first.');
  });
});
