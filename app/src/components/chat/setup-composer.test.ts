import assert from 'node:assert/strict';
import test from 'node:test';
import React, { createElement, createRef } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { SetupComposer } from './setup-composer';
import type { ChatComposerValue } from './composer';

// The components of this tree rely on the automatic JSX runtime; the test runner compiles classic.
Object.defineProperty(globalThis, 'React', { value: React, configurable: true, writable: true });

function value(over: Partial<ChatComposerValue> = {}): ChatComposerValue {
  return {
    agent: { name: 'nova', model: 'sonnet', kind: 'live', status: 'idle' },
    liveStats: { model: null },
    currentMissionId: 'm1',
    pendingModelOverride: null,
    pendingBackendOverride: null,
    effBackend: 'claude',
    effModel: 'sonnet',
    modelSwitching: false,
    setLlmOpen: () => {},
    applyLlm: async () => {},
    pendingReasoningEffort: null,
    missionReasoningEffort: null,
    applyReasoningEffort: async () => {},
    dense: false,
    narrow: false,
    input: '',
    setInput: () => {},
    placeholder: 'Write…',
    send: () => {},
    taRef: createRef<HTMLTextAreaElement>(),
    recording: false,
    toggleDictation: () => {},
    dictationUnavailable: false,
    thinking: false,
    ...over,
  } as unknown as ChatComposerValue;
}

test('the setup composer holds the field, the model, the voice and send — nothing else', () => {
  const html = renderToStaticMarkup(createElement(SetupComposer, { value: value() }));
  assert.match(html, /data-setup-composer/);
  assert.equal((html.match(/<textarea/g) ?? []).length, 1);
  // model, voice, send
  assert.equal((html.match(/<button/g) ?? []).length, 3);
  assert.doesNotMatch(html, /type="file"/);
  assert.doesNotMatch(html, /terminal|attach|Paperclip/i);
});

test('without a speech service the voice button is not offered; send waits for text', () => {
  const html = renderToStaticMarkup(createElement(SetupComposer, { value: value({ dictationUnavailable: true }) }));
  assert.equal((html.match(/<button/g) ?? []).length, 2);
  assert.match(html, /disabled/);
});

test('the setup composer chip applies the one-icon rule, model-only label, and accessible provider summary', async () => {
  const { JSDOM } = await import('jsdom');
  const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost/', pretendToBeVisual: true });
  const { window } = dom;
  const saved = new Map<string, PropertyDescriptor | undefined>();
  const catalog = {
    defaultBackend: 'claude',
    modelBrands: [
      { match: 'claude', brand: 'claude' },
      { match: 'opus', brand: 'claude' },
      { match: 'gemini', brand: 'gemini' },
    ],
    backends: [
      {
        id: 'claude', label: 'Claude', vendor: 'Anthropic', brand: 'anthropic',
        ownModelBrands: ['claude'],
        defaultModel: 'opus',
        models: [
          { slug: 'opus', label: 'opus' },
          { slug: 'opus-star', label: 'opus-star', brand: 'claude', icon: '✨' },
        ],
      },
      {
        id: 'claude@perso', label: 'Claude', vendor: 'Anthropic', brand: 'anthropic',
        ownModelBrands: ['claude'],
        instanceOf: 'claude',
        account: { id: 'perso', name: 'Perso -Failback with a very long account name' },
        defaultModel: 'opus',
        models: [{ slug: 'opus', label: 'Claude Opus' }],
      },
      {
        id: 'acme', label: 'Acme', vendor: 'Acme', brand: 'anthropic',
        ownModelBrands: ['acme-unmapped'],
        defaultModel: 'acme-1',
        models: [{ slug: 'acme-1', label: 'acme-1', brand: 'acme-unmapped' }],
      },
      {
        id: 'copilot', label: 'GitHub Copilot', vendor: 'GitHub', brand: 'github',
        defaultModel: 'claude-sonnet-4',
        models: [
          { slug: 'claude-sonnet-4', label: 'Claude Sonnet 4' },
          { slug: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro' },
        ],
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
  for (const [key, descriptorValue] of Object.entries(globals)) {
    saved.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { value: descriptorValue, configurable: true, writable: true });
  }
  const { invalidateBackendCatalog } = await import('@/lib/backends');
  const { waitUntil } = await import('@/lib/test-wait');
  const { AnthropicIcon, ClaudeIcon, GeminiIcon, GithubIcon } = await import('@/components/brand-icons');
  const { createRoot } = await import('react-dom/client');
  invalidateBackendCatalog();

  const pathOf = (markup: string) => markup.match(/d="([^"]+)"/)?.[1];
  const anthropicPath = pathOf(renderToStaticMarkup(createElement(AnthropicIcon)));
  const claudePath = pathOf(renderToStaticMarkup(createElement(ClaudeIcon)));
  const geminiPath = pathOf(renderToStaticMarkup(createElement(GeminiIcon)));
  const githubPath = pathOf(renderToStaticMarkup(createElement(GithubIcon)));
  assert.ok(anthropicPath && claudePath && geminiPath && githubPath);

  const root = createRoot(document.querySelector('#root')!);
  const render = (effBackend: string, effModel: string) => React.act(async () => {
    root.render(createElement(SetupComposer, { value: value({ effBackend, effModel }) }));
  });
  const chip = () => document.querySelector<HTMLButtonElement>('button[aria-haspopup="dialog"]')!;
  const labelText = () => chip().querySelector<HTMLSpanElement>('[data-model-label]')?.textContent ?? '';
  const accountBadge = () => chip().querySelector<HTMLSpanElement>('[data-account-badge]');
  const popover = () => document.querySelector<HTMLElement>('[data-model-chip-popover]');

  try {
    // Anthropic + Opus -> 1 icon (Claude mark only), no account badge on single-account setup
    await render('claude', 'opus');
    await waitUntil(React.act, () => chip().getAttribute('aria-label') === 'Anthropic · opus', 'catalog to load');
    assert.equal(chip().querySelectorAll('svg').length, 1);
    assert.equal(chip().children[0]?.querySelector('path')?.getAttribute('d'), claudePath);
    assert.equal(labelText(), 'opus');
    assert.equal(accountBadge(), null);

    // Named account on setup composer -> capped badge, full aria-label, hover/focus/touch popover
    await render('claude@perso', 'opus');
    assert.equal(chip().querySelectorAll('svg').length, 1);
    assert.equal(labelText(), 'opus');
    assert.equal(accountBadge()?.textContent, 'Perso -Failback with a very long account name');
    assert.ok(accountBadge()!.className.includes('max-w-[110px]'));
    assert.ok(accountBadge()!.className.includes('[@container_(max-width:30rem)]:max-w-[70px]'));
    assert.ok(chip().querySelector<HTMLSpanElement>('[data-model-label]')!.className.includes('shrink-0'));
    assert.equal(chip().getAttribute('aria-label'), 'Anthropic · Perso -Failback with a very long account name · opus');

    await React.act(async () => { chip().focus(); });
    assert.ok(popover(), 'keyboard focus opens popover on setup composer');
    assert.match(popover()!.textContent ?? '', /Anthropic/);
    assert.match(popover()!.textContent ?? '', /Claude Opus/);
    assert.match(popover()!.textContent ?? '', /Perso -Failback with a very long account name/);
    await React.act(async () => {
      chip().dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    assert.equal(popover(), null);

    // Touch tap opens popover on setup composer without breaking LlmMenu
    await React.act(async () => {
      chip().dispatchEvent(new window.Event('touchstart', { bubbles: true }));
      chip().click();
    });
    assert.ok(popover(), 'touch tap opens popover on setup composer');
    assert.equal(chip().getAttribute('aria-expanded'), 'false');
    await React.act(async () => {
      chip().dispatchEvent(new window.Event('touchstart', { bubbles: true }));
      chip().click();
    });
    assert.equal(popover(), null);
    assert.equal(chip().getAttribute('aria-expanded'), 'true');
    // Close LlmMenu before continuing
    await React.act(async () => {
      window.document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });

    // Copilot + Claude Sonnet -> 2 icons (GitHub then Claude), provider folds under 30rem, model-only label
    await render('copilot', 'claude-sonnet-4');
    assert.equal(chip().querySelectorAll('svg').length, 2);
    assert.equal(chip().children[0]?.querySelector('path')?.getAttribute('d'), githubPath);
    assert.equal(chip().children[1]?.querySelector('path')?.getAttribute('d'), claudePath);
    assert.ok(chip().children[0]?.getAttribute('class')?.includes('[@container_(max-width:30rem)]:hidden'));
    assert.equal(labelText(), 'sonnet-4');
    assert.equal(accountBadge(), null);
    assert.equal(chip().getAttribute('aria-label'), 'GitHub · sonnet-4');

    // Copilot + Gemini -> 2 icons (GitHub then Gemini)
    await render('copilot', 'gemini-2.5-pro');
    assert.equal(chip().querySelectorAll('svg').length, 2);
    assert.equal(chip().children[0]?.querySelector('path')?.getAttribute('d'), githubPath);
    assert.equal(chip().children[1]?.querySelector('path')?.getAttribute('d'), geminiPath);
    assert.equal(labelText(), 'gemini-2.5-pro');

    // Unresolvable provider-made model brand -> falls back to provider icon
    await render('acme', 'acme-1');
    assert.equal(chip().querySelectorAll('svg').length, 1);
    assert.equal(chip().children[0]?.querySelector('path')?.getAttribute('d'), anthropicPath);

    // Explicit custom icon on model wins
    await render('claude', 'opus-star');
    assert.equal(chip().querySelectorAll('svg').length, 0);
    assert.equal(chip().children[0]?.textContent, '✨');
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
