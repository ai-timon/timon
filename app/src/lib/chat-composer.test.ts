import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  register,
  resetSlotsForTests,
  slotEntries,
  slotKind,
} from './plugin-host/slots';
import { SlotSingle } from './plugin-host/render';
import { clientContext } from './plugin-host/loader';
import {
  ChatComposerSlot,
  CHAT_COMPOSER_ACTION_SLOT,
  CHAT_COMPOSER_SLOT,
  mountComposerSlot,
  type ChatComposerPageValue,
} from '@/components/chat/composer';
import { useComposerDraftStore } from './composer-draft';

const Plugin = () => React.createElement('p', null, 'composer du plugin');

function paint(): string {
  return renderToStaticMarkup(React.createElement(SlotSingle, { name: CHAT_COMPOSER_SLOT }));
}

test('the chat declares the input as a single slot, and its actions as a list', () => {
  resetSlotsForTests();
  const unmount = mountComposerSlot();
  assert.equal(slotKind(CHAT_COMPOSER_SLOT), 'single');
  assert.equal(slotKind(CHAT_COMPOSER_ACTION_SLOT), 'list');
  unmount();
  assert.equal(slotKind(CHAT_COMPOSER_SLOT), null, 'quitter le chat rend ses slots');
});

test('the product composer occupies the slot by default, without closing it', () => {
  resetSlotsForTests();
  const unmount = mountComposerSlot();
  const fallback = slotEntries(CHAT_COMPOSER_SLOT);
  assert.equal(fallback.length, 1);
  assert.equal(fallback[0]?.fallback, true, 'the product gives way, it does not keep the place');
  assert.equal(fallback[0]?.pluginId, '@timon/missions');
  unmount();
});

test('a plugin that declares chat.composer replaces the input, and gives it back when it leaves', () => {
  resetSlotsForTests();
  const unmount = mountComposerSlot();
  const context = clientContext('acme-composer', [CHAT_COMPOSER_SLOT]);
  const dispose = context.slots.register({ slot: CHAT_COMPOSER_SLOT }, Plugin);

  assert.match(paint(), /composer du plugin/);
  dispose();
  // Outside the chat, the product composer paints nothing (no context): what
  // the takeover proves is that it BECAME the occupant again, not its drawing.
  assert.equal(slotEntries(CHAT_COMPOSER_SLOT)[0]?.pluginId, '@timon/missions');
  unmount();
});

test('a widget does not take the input: the slot is not of widget kind', () => {
  resetSlotsForTests();
  const unmount = mountComposerSlot();
  const widget = clientContext('widget-only', ['cockpit.widget']);
  assert.throws(
    () => widget.slots.register({ slot: CHAT_COMPOSER_SLOT }, Plugin),
    /is not allowed in slot chat\.composer/,
  );
  unmount();
});

test('two chats side by side share a registration, and the last one to leave gives it back', () => {
  resetSlotsForTests();
  const first = mountComposerSlot();
  const second = mountComposerSlot();
  assert.equal(slotEntries(CHAT_COMPOSER_SLOT).length, 1, 'one description, not one per cell');
  assert.deepEqual(slotEntries(CHAT_COMPOSER_ACTION_SLOT).map((entry) => entry.pluginId), ['@timon/missions']);

  first();
  assert.equal(slotKind(CHAT_COMPOSER_SLOT), 'single', 'closing a cell does not deprive the others');
  assert.equal(slotEntries(CHAT_COMPOSER_SLOT).length, 1);

  assert.equal(slotEntries(CHAT_COMPOSER_ACTION_SLOT).length, 1);
  second();
  assert.equal(slotKind(CHAT_COMPOSER_SLOT), null);
  assert.deepEqual(slotEntries(CHAT_COMPOSER_ACTION_SLOT), []);
});

test('the chat mounted in a layout that already declares the slots does not redeclare them', () => {
  resetSlotsForTests();
  register({ slot: 'root', pluginId: '@timon/ui-layout', children: { [CHAT_COMPOSER_ACTION_SLOT]: 'list' } }, Plugin);
  const unmount = mountComposerSlot();
  assert.equal(slotKind(CHAT_COMPOSER_ACTION_SLOT), 'list');
  unmount();
  assert.equal(slotKind(CHAT_COMPOSER_ACTION_SLOT), 'list', 'the chat does not give back a slot it did not declare');
});

test('the composer recalls the quoted passage and leaves Escape to an active IME', async () => {
  const { JSDOM } = await import('jsdom');
  const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost/', pretendToBeVisual: true });
  const { window } = dom;
  const saved = new Map<string, PropertyDescriptor | undefined>();
  const globals = {
    window, document: window.document, Node: window.Node, Element: window.Element,
    HTMLElement: window.HTMLElement, React,
    IS_REACT_ACT_ENVIRONMENT: true,
    requestAnimationFrame: window.requestAnimationFrame.bind(window),
    getComputedStyle: window.getComputedStyle.bind(window),
  };
  for (const [key, value] of Object.entries(globals)) {
    saved.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  }
  resetSlotsForTests();
  const { createRoot } = await import('react-dom/client');
  const { WidgetHost } = await import('@/components/widget-host/widget-host');
  const root = createRoot(document.querySelector('#root')!);
  const quote = { id: 'q1', eventId: 1, author: 'Nova', excerpt: 'Selected passage', markdown: '**Selected passage**' };
  const question = 'Can you explain this?';
  function Fixture({ initialInput }: { initialInput: string }) {
    const draft = useComposerDraftStore('fixture');
    const setInput = draft.set;
    React.useEffect(() => { setInput(initialInput, { store: false }); }, [setInput, initialInput]);
    const [quotes, setQuotes] = React.useState([quote]);
    const value = {
      agent: { name: 'nova', model: 'sonnet', kind: 'live', status: 'idle' },
      liveStats: { model: null },
      currentMissionId: null,
      effBackend: 'claude',
      effModel: 'sonnet',
      draft, setInput, quotes, setQuotes, allSkills: [],
      placeholder: 'Write a message',
      send: () => { setInput(''); setQuotes([]); },
      taRef: React.useRef<HTMLTextAreaElement>(null),
      threadRef: React.useRef<HTMLDivElement>(null),
      fileRef: React.useRef<HTMLInputElement>(null),
      pendingImages: [],
      pendingFiles: [],
      audioLevels: [],
      gptLive: null,
    } as unknown as ChatComposerPageValue;
    return React.createElement(ChatComposerSlot, { value });
  }
  const mount = (key: string, initialInput = question) => React.act(async () => {
    root.render(React.createElement(WidgetHost, null, React.createElement(Fixture, { key, initialInput })));
  });
  const input = () => document.querySelector<HTMLTextAreaElement>('textarea')!;
  const quoteShown = () => document.querySelector('button[aria-label="Remove quote"]') !== null;
  const press = async (key: string, init?: KeyboardEventInit) => {
    const event = new window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
    await React.act(async () => { input().dispatchEvent(event); });
    return event.defaultPrevented;
  };
  try {
    await mount('first');
    input().focus();
    assert.ok(quoteShown());
    assert.equal(await press('Escape', { isComposing: true }), false);
    assert.ok(quoteShown(), 'an IME handling Escape keeps the excerpt');
    assert.equal(await press('Escape', { keyCode: 229 }), false);
    assert.ok(quoteShown(), 'the legacy IME key code also keeps the excerpt');
    assert.equal(await press('Enter'), true);
    assert.equal(input().value, '');
    assert.equal(await press('ArrowUp'), true);
    assert.equal(input().value, '> **Selected passage**\n\n' + question);
    await mount('second');
    input().focus();
    assert.equal(await press('Escape'), true);
    assert.equal(quoteShown(), false);
    assert.equal(input().value, question);

    await mount('quote-only', '');
    const sendButton = document.querySelector<HTMLButtonElement>('button[aria-label="Send"]');
    assert.ok(sendButton && !sendButton.disabled, 'a quote alone selects the send action');
    await React.act(async () => { sendButton.click(); });
    assert.equal(quoteShown(), false);
  } finally {
    await React.act(async () => root.unmount());
    window.close();
    for (const [key, descriptor] of saved) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
  }
});

test('an early draft can be typed while the conversation opens, and nothing leaves before it is ready', async () => {
  const { JSDOM } = await import('jsdom');
  const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost/', pretendToBeVisual: true });
  const { window } = dom;
  const saved = new Map<string, PropertyDescriptor | undefined>();
  const globals = {
    window, document: window.document, Node: window.Node, Element: window.Element,
    HTMLElement: window.HTMLElement, React,
    IS_REACT_ACT_ENVIRONMENT: true,
    requestAnimationFrame: window.requestAnimationFrame.bind(window),
    getComputedStyle: window.getComputedStyle.bind(window),
  };
  for (const [key, value] of Object.entries(globals)) {
    saved.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  }
  resetSlotsForTests();
  const { createRoot } = await import('react-dom/client');
  const { WidgetHost } = await import('@/components/widget-host/widget-host');
  const root = createRoot(document.querySelector('#root')!);
  const sent: string[] = [];
  function Fixture({ ready, narrow }: { ready: boolean; narrow: boolean }) {
    const draft = useComposerDraftStore('early-fixture');
    const setInput = draft.set;
    React.useEffect(() => { setInput('Bonjour Sable', { store: false }); }, [setInput]);
    const value = {
      agent: { name: 'sable', model: 'sonnet', kind: 'live', status: 'idle' },
      liveStats: { model: null },
      currentMissionId: null,
      effBackend: 'claude',
      effModel: 'sonnet',
      narrow, dense: narrow,
      draft, setInput, quotes: [], setQuotes: () => {}, allSkills: [],
      placeholder: 'Write a message',
      send: () => { sent.push(draft.get()); setInput(''); },
      sendReady: ready,
      taRef: React.useRef<HTMLTextAreaElement>(null),
      threadRef: React.useRef<HTMLDivElement>(null),
      fileRef: React.useRef<HTMLInputElement>(null),
      pendingImages: [],
      pendingFiles: [],
      audioLevels: [],
      gptLive: null,
    } as unknown as ChatComposerPageValue;
    return React.createElement(ChatComposerSlot, { value });
  }
  const render = (ready: boolean, narrow: boolean) => React.act(async () => {
    root.render(React.createElement(WidgetHost, null, React.createElement(Fixture, { key: String(narrow), ready, narrow })));
  });
  const input = () => document.querySelector<HTMLTextAreaElement>('textarea')!;
  const dock = () => document.querySelector<HTMLElement>('[data-composer-dock]')!;
  const press = async (key: string) => {
    const event = new window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
    await React.act(async () => { input().dispatchEvent(event); });
  };
  try {
    // A wide window, then a phone-sized one: the same rule.
    for (const narrow of [false, true]) {
      sent.length = 0;
      await render(false, narrow);
      assert.equal(input().disabled, false, 'the field takes keys before the conversation is there');
      assert.equal(input().readOnly, false);
      assert.equal(dock().dataset.sendReady, 'false');
      await press('Enter');
      const waiting = document.querySelector<HTMLButtonElement>('button[aria-label="You can send once the conversation is loaded"]');
      assert.ok(waiting?.disabled, 'the send button says why it waits');
      await React.act(async () => { waiting!.click(); });
      assert.deepEqual(sent, [], 'nothing sent before ready');
      assert.equal(input().value, 'Bonjour Sable', 'the early draft stays in the field');

      await render(true, narrow);
      assert.equal(dock().dataset.sendReady, 'true');
      assert.equal(input().value, 'Bonjour Sable', 'the same words, once ready');
      await press('Enter');
      assert.deepEqual(sent, ['Bonjour Sable']);
    }
  } finally {
    await React.act(async () => root.unmount());
    window.close();
    for (const [key, descriptor] of saved) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
  }
});

test('providerMakesModel checks ownModelBrands without rejecting trusted custom profiles', async () => {
  const { providerMakesModel } = await import('./backends');
  assert.equal(providerMakesModel({ ownModelBrands: ['claude'] }, 'claude'), true);
  assert.equal(providerMakesModel({ ownModelBrands: ['moonshot'] }, 'moonshot'), true);
  assert.equal(providerMakesModel({ ownModelBrands: ['claude'] }, 'deepseek'), false);
  assert.equal(providerMakesModel({ ownModelBrands: ['claude'] }, null), false);
  assert.equal(providerMakesModel({ ownModelBrands: ['claude'] }, undefined), false);
  assert.equal(providerMakesModel({ ownModelBrands: undefined }, 'claude'), false);
  assert.equal(providerMakesModel(undefined, 'claude'), false);
});

test('the model chip collapses to one icon for provider-made models, keeps two for aggregators/third-party, and shows model-only label', async () => {
  const { JSDOM } = await import('jsdom');
  const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost/', pretendToBeVisual: true });
  const { window } = dom;
  const saved = new Map<string, PropertyDescriptor | undefined>();
  const catalog = {
    defaultBackend: 'copilot',
    modelBrands: [
      { match: 'claude', brand: 'claude' },
      { match: 'opus', brand: 'claude' },
      { match: 'gpt', brand: 'openai' },
      { match: 'qwen', brand: 'qwen' },
      { match: 'gemini', brand: 'gemini' },
      { match: 'deepseek', brand: 'deepseek' },
      { match: 'kimi', brand: 'moonshot' },
    ],
    backends: [
      {
        id: 'claude', label: 'Claude', vendor: 'Anthropic', brand: 'anthropic',
        ownModelBrands: ['claude'],
        defaultModel: 'opus',
        models: [
          { slug: 'opus', label: 'opus' },
          { slug: 'opus-star', label: 'opus-star', brand: 'claude', icon: '✨' },
          { slug: 'deepseek-chat', label: 'deepseek-chat' },
        ],
      },
      {
        id: 'claude@work', label: 'Claude', vendor: 'Anthropic', brand: 'anthropic',
        ownModelBrands: ['claude'],
        instanceOf: 'claude',
        account: { id: 'work', name: 'Work' },
        defaultModel: 'opus',
        models: [{ slug: 'opus', label: 'opus' }],
      },
      {
        id: 'claude@reauth', label: 'Claude', vendor: 'Anthropic', brand: 'anthropic',
        ownModelBrands: ['claude'],
        instanceOf: 'claude',
        account: { id: 'reauth', name: 'Personal', state: 'reauth' },
        defaultModel: 'opus',
        models: [{ slug: 'opus', label: 'opus' }],
      },
      {
        id: 'codex', label: 'Codex (GPT)', vendor: 'OpenAI', brand: 'openai',
        ownModelBrands: ['openai'],
        defaultModel: 'gpt-5.6-sol',
        models: [{ slug: 'gpt-5.6-sol', label: 'gpt-5.6-sol' }],
      },
      {
        id: 'qwen', label: 'Qwen Code', vendor: 'Qwen', brand: 'qwen',
        ownModelBrands: ['qwen'],
        defaultModel: 'qwen3-coder',
        models: [{ slug: 'qwen3-coder', label: 'qwen3-coder' }],
      },
      {
        id: 'claude-fox', label: 'Claude', vendor: 'Anthropic', brand: 'anthropic', icon: '🦊',
        ownModelBrands: ['claude'],
        defaultModel: 'opus',
        models: [
          { slug: 'opus', label: 'opus' },
          { slug: 'opus-star', label: 'opus-star', brand: 'claude', icon: '✨' },
        ],
      },
      {
        id: 'acme-first-party', label: 'Acme', vendor: 'Acme', brand: 'anthropic',
        ownModelBrands: ['acme-unmapped'],
        defaultModel: 'acme-1',
        models: [{ slug: 'acme-1', label: 'acme-1', brand: 'acme-unmapped' }],
      },
      {
        id: 'kimi', label: 'Kimi (Moonshot)', vendor: 'Moonshot', brand: 'moonshot',
        ownModelBrands: ['moonshot'],
        custom: true,
        defaultModel: 'kimi-k3',
        models: [{ slug: 'kimi-k3', label: 'kimi-k3' }],
      },
      {
        id: 'copilot', label: 'GitHub Copilot', vendor: 'GitHub', brand: 'github',
        defaultModel: 'claude-sonnet-4',
        models: [
          { slug: 'claude-sonnet-4', label: 'Claude Sonnet 4' },
          { slug: 'claude-opus-4', label: 'Claude Opus 4' },
          { slug: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro' },
          { slug: 'custom-star', label: 'Custom Star', icon: '✨' },
        ],
      },
      {
        id: 'custom-emoji', label: 'Custom', icon: '⚡',
        custom: true,
        defaultModel: 'claude-sonnet-4',
        models: [{ slug: 'claude-sonnet-4', label: 'Claude Sonnet 4' }],
      },
      {
        id: 'bare', label: 'Bare',
        defaultModel: 'claude-sonnet-4',
        models: [{ slug: 'claude-sonnet-4', label: 'Claude Sonnet 4' }],
      },
    ],
  };
  const globals = {
    window, document: window.document, Node: window.Node, Element: window.Element,
    HTMLElement: window.HTMLElement, React,
    IS_REACT_ACT_ENVIRONMENT: true,
    requestAnimationFrame: window.requestAnimationFrame.bind(window),
    getComputedStyle: window.getComputedStyle.bind(window),
    fetch: async (input: string) => {
      if (String(input).includes('/api/ui/backends/catalog')) {
        return new Response(JSON.stringify(catalog), { status: 200, headers: { 'content-type': 'application/json' } });
      }
      return new Response(JSON.stringify({}), { status: 404, headers: { 'content-type': 'application/json' } });
    },
  };
  for (const [key, value] of Object.entries(globals)) {
    saved.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  }
  resetSlotsForTests();
  const { invalidateBackendCatalog } = await import('./backends');
  const { waitUntil } = await import('./test-wait');
  const {
    AnthropicIcon, ClaudeIcon, DeepSeekIcon, GeminiIcon, GithubIcon, MoonshotIcon, OpenaiIcon, QwenIcon,
  } = await import('@/components/brand-icons');
  const { createRoot } = await import('react-dom/client');
  const { WidgetHost } = await import('@/components/widget-host/widget-host');
  invalidateBackendCatalog();

  const pathOf = (markup: string) => markup.match(/d="([^"]+)"/)?.[1];
  const anthropicPath = pathOf(renderToStaticMarkup(React.createElement(AnthropicIcon)));
  const claudePath = pathOf(renderToStaticMarkup(React.createElement(ClaudeIcon)));
  const deepseekPath = pathOf(renderToStaticMarkup(React.createElement(DeepSeekIcon)));
  const geminiPath = pathOf(renderToStaticMarkup(React.createElement(GeminiIcon)));
  const githubPath = pathOf(renderToStaticMarkup(React.createElement(GithubIcon)));
  const moonshotPath = pathOf(renderToStaticMarkup(React.createElement(MoonshotIcon)));
  const openaiPath = pathOf(renderToStaticMarkup(React.createElement(OpenaiIcon)));
  const qwenPath = pathOf(renderToStaticMarkup(React.createElement(QwenIcon)));
  assert.ok(anthropicPath && claudePath && deepseekPath && geminiPath && githubPath && moonshotPath && openaiPath && qwenPath);

  const root = createRoot(document.querySelector('#root')!);
  function Fixture({ effBackend, effModel }: { effBackend: string; effModel: string }) {
    const draft = useComposerDraftStore('dual-icon-fixture');
    const value = {
      agent: { name: 'nova', model: effModel, kind: 'live', status: 'idle' },
      liveStats: { model: null, rateLimits: {} },
      currentMissionId: null,
      effBackend,
      effModel,
      draft, setInput: draft.set, quotes: [], setQuotes: () => {}, allSkills: [],
      placeholder: 'Write a message',
      send: () => {},
      taRef: React.useRef<HTMLTextAreaElement>(null),
      threadRef: React.useRef<HTMLDivElement>(null),
      fileRef: React.useRef<HTMLInputElement>(null),
      pendingImages: [],
      pendingFiles: [],
      audioLevels: [],
      gptLive: null,
      dense: false,
      narrow: false,
    } as unknown as ChatComposerPageValue;
    return React.createElement(ChatComposerSlot, { value });
  }
  const render = (effBackend: string, effModel = 'claude-sonnet-4') => React.act(async () => {
    root.render(React.createElement(WidgetHost, null, React.createElement(Fixture, { effBackend, effModel })));
  });
  const chip = () => document.querySelector<HTMLButtonElement>('button[aria-haspopup="dialog"]')!;
  const labelText = () => chip().querySelector<HTMLSpanElement>('[data-model-label]')?.textContent ?? '';
  const accountBadge = () => chip().querySelector<HTMLSpanElement>('[data-account-badge]');
  const popover = () => document.querySelector<HTMLElement>('[data-model-chip-popover]');

  try {
    // 1. Copilot + Claude Sonnet/Opus -> 2 icons (GitHub, then Claude), narrow folding on provider, model-only label
    await render('copilot', 'claude-sonnet-4');
    await waitUntil(React.act, () => chip().querySelectorAll('svg').length === 2, 'provider and model icons to render');

    const children = Array.from(chip().children);
    assert.equal(children[0]?.tagName.toLowerCase(), 'svg', 'provider icon comes first');
    assert.equal(children[1]?.tagName.toLowerCase(), 'svg', 'model icon sits directly after provider icon with no separator');
    assert.equal(children[2]?.tagName.toLowerCase(), 'span', 'label follows the two icons');

    const [providerSvg, modelSvg] = children;
    assert.equal(providerSvg?.querySelector('path')?.getAttribute('d'), githubPath);
    assert.equal(modelSvg?.querySelector('path')?.getAttribute('d'), claudePath);
    assert.equal(providerSvg?.getAttribute('fill'), 'currentColor');
    assert.equal(modelSvg?.getAttribute('fill'), 'currentColor');
    assert.ok(providerSvg?.getAttribute('class')?.includes('[@container_(max-width:30rem)]:hidden'), 'provider icon hides on narrow containers');
    assert.ok(!modelSvg?.getAttribute('class')?.includes('[@container_(max-width:30rem)]:hidden'), 'model icon stays visible on narrow containers');
    assert.equal(labelText(), 'sonnet-4', 'visible label is model name only');
    assert.equal(accountBadge(), null, 'single-account setup shows no account badge');
    assert.equal(chip().getAttribute('aria-label'), 'GitHub · sonnet-4');

    // 2. Copilot + Gemini -> 2 icons (GitHub, then Gemini)
    await render('copilot', 'gemini-2.5-pro');
    assert.equal(chip().querySelectorAll('svg').length, 2);
    assert.equal(chip().children[0]?.querySelector('path')?.getAttribute('d'), githubPath);
    assert.equal(chip().children[1]?.querySelector('path')?.getAttribute('d'), geminiPath);
    assert.equal(labelText(), 'gemini-2.5-pro');

    // 3. Uncatalogued model on aggregator still shows model-only label (never `copilot · ...`)
    await render('copilot', 'claude-opus-9');
    assert.equal(labelText(), 'opus-9', 'uncatalogued model never prepends backend id');
    assert.equal(chip().getAttribute('aria-label'), 'GitHub · opus-9');

    // 4. Anthropic (claude) + Opus -> 1 icon (Claude mark only, not Anthropic)
    await render('claude', 'opus');
    assert.equal(chip().querySelectorAll('svg').length, 1, 'provider-made model collapses to one icon');
    assert.equal(chip().children[0]?.querySelector('path')?.getAttribute('d'), claudePath, 'single icon is the model mark, not Anthropic');
    assert.ok(!chip().children[0]?.getAttribute('class')?.includes('[@container_(max-width:30rem)]:hidden'), 'single icon never folds away on narrow containers');
    assert.equal(labelText(), 'opus');
    assert.equal(accountBadge(), null, 'plain provider shows no account badge');
    assert.equal(chip().getAttribute('aria-label'), 'Anthropic · opus');

    // 5. Named account instance (claude@work) inherits ownModelBrands -> 1 icon, model-only label, separate account badge, full aria-label
    await render('claude@work', 'opus');
    assert.equal(chip().querySelectorAll('svg').length, 1, 'account instance collapses to one icon');
    assert.equal(chip().children[0]?.querySelector('path')?.getAttribute('d'), claudePath);
    assert.equal(labelText(), 'opus', 'visible label omits account suffix');
    assert.equal(accountBadge()?.textContent, 'Work', 'named account renders a separate badge');
    assert.equal(chip().getAttribute('aria-label'), 'Anthropic · Work · opus');

    // 5b. Account state badge text is preserved in aria-label so screen readers do not lose it
    await render('claude@reauth', 'opus');
    assert.equal(chip().querySelectorAll('svg').length, 1);
    assert.equal(accountBadge()?.textContent, 'Personal');
    const stateBadgeText = chip().querySelectorAll('span')[2]?.textContent?.trim();
    assert.ok(stateBadgeText, 'reauth account renders AccountStateBadge');
    assert.equal(chip().getAttribute('aria-label'), `Anthropic · Personal · opus · ${stateBadgeText}`);

    // 5c. Codex (OpenAI) + GPT and Qwen + qwen3-coder resolve via modelBrands -> 1 icon each
    await render('codex', 'gpt-5.6-sol');
    assert.equal(chip().querySelectorAll('svg').length, 1, 'codex + gpt collapses to one OpenAI icon');
    assert.equal(chip().children[0]?.querySelector('path')?.getAttribute('d'), openaiPath);
    assert.equal(labelText(), 'gpt-5.6-sol');

    await render('qwen', 'qwen3-coder');
    assert.equal(chip().querySelectorAll('svg').length, 1, 'qwen + qwen3-coder collapses to one Qwen icon');
    assert.equal(chip().children[0]?.querySelector('path')?.getAttribute('d'), qwenPath);
    assert.equal(labelText(), 'qwen3-coder');

    // 6. Anthropic (claude) + DeepSeek -> 2 icons (Anthropic, then DeepSeek)
    await render('claude', 'deepseek-chat');
    assert.equal(chip().querySelectorAll('svg').length, 2, 'third-party model served by first-party provider keeps two icons');
    assert.equal(chip().children[0]?.querySelector('path')?.getAttribute('d'), anthropicPath);
    assert.equal(chip().children[1]?.querySelector('path')?.getAttribute('d'), deepseekPath);
    assert.equal(labelText(), 'deepseek-chat');

    // 7. Official API-key profile with custom: true + ownModelBrands (kimi) -> 1 icon
    await render('kimi', 'kimi-k3');
    assert.equal(chip().querySelectorAll('svg').length, 1);
    assert.equal(chip().children[0]?.querySelector('path')?.getAttribute('d'), moonshotPath);
    assert.equal(labelText(), 'kimi-k3');

    // 8. Provider-made model with unresolvable brand -> falls back to provider icon (1 icon, never zero)
    await render('acme-first-party', 'acme-1');
    assert.equal(chip().querySelectorAll('svg').length, 1, 'unresolvable model brand falls back to provider icon');
    assert.equal(chip().children[0]?.querySelector('path')?.getAttribute('d'), anthropicPath);
    assert.equal(labelText(), 'acme-1');

    // 9. Explicit custom icons on model and provider
    await render('claude', 'opus-star');
    assert.equal(chip().querySelectorAll('svg').length, 0);
    assert.equal(chip().children[0]?.textContent, '✨', 'explicit model icon wins on provider-made model');
    assert.equal(chip().children[1]?.textContent, 'opus-star');

    await render('claude-fox', 'opus');
    assert.equal(chip().querySelectorAll('svg').length, 0);
    assert.equal(chip().children[0]?.textContent, '🦊', 'explicit provider icon wins when model has no explicit icon');
    assert.equal(chip().children[1]?.textContent, 'opus');

    await render('claude-fox', 'opus-star');
    assert.equal(chip().querySelectorAll('svg').length, 0);
    assert.equal(chip().children[0]?.textContent, '✨', 'explicit model icon wins over explicit provider icon');

    await render('copilot', 'custom-star');
    assert.equal(chip().children[0]?.querySelector('path')?.getAttribute('d'), githubPath);
    assert.equal(chip().children[1]?.textContent, '✨', 'explicit model icon renders alongside provider icon on aggregator');

    // 10. Custom/unknown provider without ownModelBrands -> 2 icons
    await render('custom-emoji', 'claude-sonnet-4');
    const emojiChildren = Array.from(chip().children);
    assert.equal(emojiChildren[0]?.textContent, '⚡', 'explicit backend icon is used for the provider');
    assert.equal(emojiChildren[1]?.tagName.toLowerCase(), 'svg', 'model icon follows the provider icon');
    assert.equal(labelText(), 'sonnet-4');

    // 11. Bare provider with no brand or icon -> model icon only
    await render('bare', 'claude-sonnet-4');
    const bareChildren = Array.from(chip().children);
    assert.equal(bareChildren[0]?.tagName.toLowerCase(), 'svg', 'only the model icon renders when backend has no brand or icon');
    assert.equal(chip().querySelectorAll('svg').length, 1);
    assert.equal(popover(), null, 'popover stays closed until hovered, focused, or tapped');
  } finally {
    await React.act(async () => root.unmount());
    invalidateBackendCatalog();
    window.close();
    for (const [key, descriptor] of saved) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
  }
});

test('the model chip shows a capped named-account badge and opens a full-detail popover on hover, focus, and touch', async () => {
  const { JSDOM } = await import('jsdom');
  const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost/', pretendToBeVisual: true });
  const { window } = dom;
  const saved = new Map<string, PropertyDescriptor | undefined>();
  const longAccount = 'Perso -Failback with a very long subscription account name';
  const catalog = {
    defaultBackend: 'claude',
    modelBrands: [{ match: 'opus', brand: 'claude' }],
    backends: [
      {
        id: 'claude', label: 'Claude', vendor: 'Anthropic', brand: 'anthropic',
        ownModelBrands: ['claude'],
        defaultModel: 'opus',
        models: [{ slug: 'opus', label: 'Claude Opus' }],
      },
      {
        id: 'claude@perso', label: 'Claude', vendor: 'Anthropic', brand: 'anthropic',
        ownModelBrands: ['claude'],
        instanceOf: 'claude',
        account: { id: 'perso', name: 'Perso' },
        defaultModel: 'opus',
        models: [{ slug: 'opus', label: 'Claude Opus' }],
      },
      {
        id: 'claude@failback', label: 'Claude', vendor: 'Anthropic', brand: 'anthropic',
        ownModelBrands: ['claude'],
        instanceOf: 'claude',
        account: { id: 'failback', name: 'Perso -Failback' },
        defaultModel: 'opus',
        models: [{ slug: 'opus', label: 'Claude Opus' }],
      },
      {
        id: 'claude@long', label: 'Claude', vendor: 'Anthropic', brand: 'anthropic',
        ownModelBrands: ['claude'],
        instanceOf: 'claude',
        account: { id: 'long', name: longAccount },
        defaultModel: 'opus',
        models: [{ slug: 'opus', label: 'Claude Opus' }],
      },
    ],
  };
  const globals = {
    window, document: window.document, Node: window.Node, Element: window.Element,
    HTMLElement: window.HTMLElement, React,
    IS_REACT_ACT_ENVIRONMENT: true,
    requestAnimationFrame: window.requestAnimationFrame.bind(window),
    getComputedStyle: window.getComputedStyle.bind(window),
    fetch: async (input: string) => {
      if (String(input).includes('/api/ui/backends/catalog')) {
        return new Response(JSON.stringify(catalog), { status: 200, headers: { 'content-type': 'application/json' } });
      }
      return new Response(JSON.stringify({}), { status: 404, headers: { 'content-type': 'application/json' } });
    },
  };
  for (const [key, value] of Object.entries(globals)) {
    saved.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  }
  resetSlotsForTests();
  const { invalidateBackendCatalog } = await import('./backends');
  const { waitUntil } = await import('./test-wait');
  const { createRoot } = await import('react-dom/client');
  const { WidgetHost } = await import('@/components/widget-host/widget-host');
  invalidateBackendCatalog();

  const root = createRoot(document.querySelector('#root')!);
  function Fixture({ effBackend, effModel = 'opus' }: { effBackend: string; effModel?: string }) {
    const draft = useComposerDraftStore('account-badge-fixture');
    const value = {
      agent: { name: 'nova', model: effModel, kind: 'live', status: 'idle' },
      liveStats: { model: null, rateLimits: {} },
      currentMissionId: null,
      effBackend,
      effModel,
      draft, setInput: draft.set, quotes: [], setQuotes: () => {}, allSkills: [],
      placeholder: 'Write a message',
      send: () => {},
      taRef: React.useRef<HTMLTextAreaElement>(null),
      threadRef: React.useRef<HTMLDivElement>(null),
      fileRef: React.useRef<HTMLInputElement>(null),
      pendingImages: [],
      pendingFiles: [],
      audioLevels: [],
      gptLive: null,
      dense: false,
      narrow: false,
    } as unknown as ChatComposerPageValue;
    return React.createElement(ChatComposerSlot, { value });
  }
  const render = (effBackend: string) => React.act(async () => {
    root.render(React.createElement(WidgetHost, null, React.createElement(Fixture, { effBackend })));
  });
  const chip = () => document.querySelector<HTMLButtonElement>('button[aria-haspopup="dialog"]')!;
  const modelLabel = () => chip().querySelector<HTMLSpanElement>('[data-model-label]')!;
  const badge = () => chip().querySelector<HTMLSpanElement>('[data-account-badge]');
  const popover = () => document.querySelector<HTMLElement>('[data-model-chip-popover]');

  try {
    // Single-account setup shows no badge and omits the Account row in the popover.
    await render('claude');
    await waitUntil(React.act, () => chip().getAttribute('aria-label') === 'Anthropic · opus', 'catalog to load');
    assert.equal(badge(), null);
    await React.act(async () => {
      chip().dispatchEvent(new window.MouseEvent('mouseover', { bubbles: true }));
    });
    assert.ok(popover(), 'hover opens the detail popover');
    assert.match(popover()!.textContent ?? '', /Anthropic/);
    assert.match(popover()!.textContent ?? '', /Claude Opus/);
    assert.doesNotMatch(popover()!.textContent ?? '', /Account/);
    await React.act(async () => {
      chip().dispatchEvent(new window.MouseEvent('mouseout', { bubbles: true }));
    });
    assert.equal(popover(), null, 'leaving the chip closes the detail popover');

    // Two Claude accounts (Perso and Perso -Failback) are distinguishable on a wide toolbar.
    await render('claude@perso');
    assert.equal(badge()?.textContent, 'Perso');
    await render('claude@failback');
    assert.equal(badge()?.textContent, 'Perso -Failback');
    assert.ok(badge()!.className.includes('max-w-[110px]'), 'wide toolbar caps badge at ~110px');
    assert.ok(badge()!.className.includes('[@container_(max-width:30rem)]:max-w-[70px]'), 'narrow toolbar caps badge at ~70px');
    assert.ok(badge()!.className.includes('truncate'), 'badge truncates with ellipsis');
    assert.ok(modelLabel().className.includes('shrink-0'), 'model name does not truncate before the account badge');

    // Very long account name truncates in the badge and shows in full in the popover and aria-label.
    await render('claude@long');
    assert.equal(badge()?.textContent, longAccount);
    assert.equal(chip().getAttribute('aria-label'), `Anthropic · ${longAccount} · opus`);

    // Keyboard focus opens the popover and Escape closes it.
    await React.act(async () => { chip().focus(); });
    assert.ok(popover(), 'keyboard focus opens the detail popover');
    assert.equal(chip().getAttribute('aria-describedby'), popover()!.id);
    assert.match(popover()!.textContent ?? '', /Anthropic/);
    assert.match(popover()!.textContent ?? '', /Claude Opus/);
    assert.ok((popover()!.textContent ?? '').includes(longAccount), 'popover shows full account name');
    assert.equal(popover()!.querySelectorAll('.rounded-full').length, 0, 'popover has no colored dot');
    await React.act(async () => {
      chip().dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    assert.equal(popover(), null, 'Escape closes the detail popover');

    // Touch tap opens the popover on first tap without opening LlmMenu; second tap opens LlmMenu.
    await React.act(async () => {
      chip().dispatchEvent(new window.Event('touchstart', { bubbles: true }));
      chip().click();
    });
    assert.ok(popover(), 'first touch tap opens the detail popover');
    assert.equal(chip().getAttribute('aria-expanded'), 'false', 'first touch tap does not immediately open LlmMenu');

    // Second touch tap closes the popover and opens LlmMenu.
    await React.act(async () => {
      chip().dispatchEvent(new window.Event('touchstart', { bubbles: true }));
      chip().click();
    });
    assert.equal(popover(), null, 'opening LlmMenu closes the detail popover');
    assert.equal(chip().getAttribute('aria-expanded'), 'true', 'second tap opens LlmMenu');
  } finally {
    await React.act(async () => root.unmount());
    invalidateBackendCatalog();
    window.close();
    for (const [key, descriptor] of saved) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
  }
});
