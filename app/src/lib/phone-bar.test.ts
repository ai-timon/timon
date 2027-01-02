import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { setLocale } from './i18n';
import { waitUntil } from './test-wait';

/**
 * A phone gives the conversation its screen: the pieces that leave for the top
 * bar or its sheet, the stack summed up in one line, the composer at rest. Each
 * keeps its usual place and shape when no host or no `phone` asks otherwise.
 */

type Render = (element: React.ReactNode) => Promise<void>;

async function withDom(run: (render: Render, window: Window & typeof globalThis) => Promise<void>): Promise<void> {
  const { JSDOM } = await import('jsdom');
  const dom = new JSDOM('<div id="root"></div><div id="host"></div>', { url: 'http://localhost/', pretendToBeVisual: true });
  const window = dom.window as unknown as Window & typeof globalThis;
  const saved = new Map<string, PropertyDescriptor | undefined>();
  const globals = {
    window, document: window.document, Node: window.Node, Element: window.Element, HTMLElement: window.HTMLElement,
    React, IS_REACT_ACT_ENVIRONMENT: true, CSS: { escape: (value: string) => value },
    requestAnimationFrame: window.requestAnimationFrame.bind(window),
    getComputedStyle: window.getComputedStyle.bind(window),
  };
  for (const [key, value] of Object.entries(globals)) {
    saved.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  }
  setLocale('en');
  const { createRoot } = await import('react-dom/client');
  const root = createRoot(document.querySelector('#root')!);
  try {
    await run((element) => React.act(async () => { root.render(element); }), window);
  } finally {
    await React.act(async () => { root.unmount(); });
    dom.window.close();
    for (const [key, descriptor] of saved) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
  }
}

test('a bar item stays in place without the single bar, and moves to it with one', async () => {
  const { PhoneBarItem } = await import('@/components/phone-bar-item');
  const { phoneBarHostRef, resetPhoneBarForTests } = await import('./phone-bar');
  resetPhoneBarForTests();
  await withDom(async (render) => {
    const root = document.querySelector('#root')!;
    const host = document.querySelector<HTMLElement>('#host')!;
    await render(React.createElement(React.Fragment, null,
      React.createElement(PhoneBarItem, null, 'bell'),
      React.createElement(PhoneBarItem, { only: true }, 'quota')));
    assert.equal(root.textContent, 'bell', 'what exists for the bar alone paints nothing elsewhere');
    await React.act(async () => { phoneBarHostRef.items(host); });
    assert.equal(root.textContent, '');
    assert.equal(host.textContent, 'bellquota');
    await React.act(async () => { phoneBarHostRef.items(null); });
    assert.equal(root.textContent, 'bell', 'back in place when the bar goes');
  });
});

test('the bar follows the last conversation shown, and gives it back when it leaves', async () => {
  const { usePhoneConversation, phoneBarSnapshot, resetPhoneBarForTests } = await import('./phone-bar');
  resetPhoneBarForTests();
  const Chat = ({ agent, shown = true }: { agent: string; shown?: boolean }) => {
    usePhoneConversation(shown ? { agent, label: agent, project: null, title: '' } : null);
    return null;
  };
  await withDom(async (render) => {
    const page = (...chats: Array<[string, boolean?]>) => render(React.createElement(React.Fragment, null,
      chats.map(([agent, shown]) => React.createElement(Chat, { key: agent, agent, shown }))));
    await page(['nova']);
    assert.equal(phoneBarSnapshot().conversation?.agent, 'nova');
    await page(['nova'], ['sable']);
    assert.equal(phoneBarSnapshot().conversation?.agent, 'sable');
    await page(['nova'], ['sable', false]);
    assert.equal(phoneBarSnapshot().conversation?.agent, 'nova', 'a covered tab says nothing');
    await page();
    assert.equal(phoneBarSnapshot().conversation, null);
  });
});

test('the stack reads as one line, questions first, and only what there is', async () => {
  setLocale('en');
  const { stackSummaryParts } = await import('@/components/chat/composer-stack');
  const none = { cards: [], queued: 0, tools: 0, subagents: 0, missions: 0 };
  assert.deepEqual(stackSummaryParts(none), []);
  assert.deepEqual(stackSummaryParts({ ...none, cards: [{ id: 'a', form: true }], missions: 1 }), ['1 question', '1 mission']);
  assert.deepEqual(
    stackSummaryParts({ cards: [{ id: 'a', form: true }, { id: 'b', form: false }, { id: 'c', form: true }], queued: 2, tools: 1, subagents: 3, missions: 2 }),
    ['2 questions', '1 decision', '2 queued', '1 tool running', '3 subagents', '2 missions'],
  );
});

test('a new card opens the stack by itself once, and the person folds it for good', async () => {
  const { ComposerStack } = await import('@/components/chat/composer-stack');
  const { showWaitingCard, waitingCardFolded } = await import('./waiting-cards');
  await withDom(async (render) => {
    const card = (id: string, form = true) => ({ id, form });
    const stack = (key: string, cards: Array<{ id: string; form: boolean }>, missions = 1) => render(React.createElement(ComposerStack, {
      key, compact: false, wide: false, summary: { cards, queued: 0, tools: 0, subagents: 0, missions },
      children: React.createElement('p', null, 'the form'),
    }));
    const state = () => document.querySelector<HTMLElement>('[data-composer-stack]')!.dataset.stackSummed;
    const line = () => document.querySelector<HTMLButtonElement>('[data-stack-summary]');
    const tap = () => React.act(async () => { line()!.click(); });

    await stack('chat', []);
    assert.equal(state(), 'folded', 'work alone does not open it');
    assert.equal(line()!.textContent, '1 mission');
    await stack('chat', [card('q1')]);
    assert.equal(state(), 'open', 'a question is never hidden when it comes');
    assert.equal(line()!.getAttribute('aria-expanded'), 'true');
    await tap();
    assert.equal(state(), 'folded');
    assert.match(document.body.textContent!, /the form/, 'hidden, not unmounted: a half-filled form keeps its words');
    await stack('chat', [card('q1')], 2);
    assert.equal(state(), 'folded', 'the same question does not open it twice');
    await stack('chat-again', [card('q1')]);
    assert.equal(state(), 'folded', 'nor after leaving the chat');
    await stack('chat-again', [card('q1'), card('p1', false)]);
    assert.equal(state(), 'open', 'an authorisation request opens it too');
    await tap();
    await stack('chat-again', [card('p1', false)]);
    assert.equal(state(), 'folded');
    await React.act(async () => { showWaitingCard('p1'); });
    assert.equal(state(), 'open', 'asked for from the thread');
    await stack('chat-again', []);
    assert.equal(state(), 'folded', 'nothing waits any more');

    // Two cards at once, the oldest folded by hand: one of them still opens.
    const { foldWaitingCard } = await import('./waiting-cards');
    foldWaitingCard('q8', true);
    await stack('pair', [card('q8'), card('q9')]);
    assert.equal(state(), 'open');
    assert.ok(!waitingCardFolded('q9', false), 'never only title lines');

    await stack('empty', [], 0);
    assert.equal(line(), null, 'no line for nothing');
  });
});

test('a side question opens the stack each time it is asked, and leaves it folded once closed', async () => {
  setLocale('en');
  const { ComposerStack } = await import('@/components/chat/composer-stack');
  await withDom(async (render) => {
    const stack = (aside: { count: number; shown: number } | null, cards: Array<{ id: string; form: boolean }> = []) => render(React.createElement(ComposerStack, {
      compact: false, wide: false, summary: { cards, aside, queued: 0, tools: 0, subagents: 0, missions: 1 }, children: 'the floors',
    }));
    const state = () => document.querySelector<HTMLElement>('[data-composer-stack]')!.dataset.stackSummed;
    const line = () => document.querySelector<HTMLButtonElement>('[data-stack-summary]')!;
    const tap = () => React.act(async () => { line().click(); });

    await stack(null);
    assert.equal(state(), 'folded');
    await stack({ count: 0, shown: 1 });
    assert.equal(state(), 'open');
    assert.equal(line().textContent, '1 side question · 1 mission', 'open and empty, it still counts');
    await tap();
    assert.equal(state(), 'folded');
    await stack({ count: 1, shown: 2 });
    assert.equal(state(), 'open', 'the next question shows its answer');
    await stack(null);
    assert.equal(state(), 'folded');

    // A card answered meanwhile does not take the panel away with it.
    await stack({ count: 1, shown: 3 }, [{ id: 'aside-card', form: true }]);
    await stack({ count: 1, shown: 3 });
    assert.equal(state(), 'open');
  });
});

test('without a summary the stack has no line: a tablet and a computer keep their floors', async () => {
  const { ComposerStack } = await import('@/components/chat/composer-stack');
  await withDom(async (render) => {
    await render(React.createElement(ComposerStack, { compact: false, wide: false, children: 'floor' }));
    const stack = document.querySelector<HTMLElement>('[data-composer-stack]')!;
    assert.equal(stack.dataset.stackSummed, undefined);
    assert.ok(!document.querySelector('[data-stack-summary]'));
    assert.equal(stack.textContent, 'floor');
  });
});

test("a phone's composer is one line until the person writes, the same field throughout", async () => {
  const { phoneBarSnapshot, resetPhoneBarForTests } = await import('./phone-bar');
  resetPhoneBarForTests();
  const { ChatComposerSlot } = await import('@/components/chat/composer');
  const { useComposerDraftStore } = await import('./composer-draft');
  const { WidgetHost } = await import('@/components/widget-host/widget-host');
  const { resetSlotsForTests } = await import('./plugin-host/slots');
  resetSlotsForTests();
  await withDom(async (render, window) => {
    type Corner = 'here' | 'away' | null;
    function Fixture({ phone, headerHost, phoneCorner }: { phone: boolean; headerHost: HTMLElement | null; phoneCorner: Corner }) {
      const draft = useComposerDraftStore('phone-fixture');
      const value = {
        agent: { name: 'sable', model: 'sonnet', kind: 'live', status: 'idle' },
        liveStats: { model: null }, currentMissionId: null, effBackend: 'claude', effModel: 'sonnet',
        phone, headerHost, phoneCorner, narrow: true, dense: false,
        draft, setInput: draft.set, quotes: [], setQuotes: () => {}, allSkills: [],
        placeholder: 'Write a message', send: () => {}, sendReady: true,
        taRef: React.useRef<HTMLTextAreaElement>(null),
        threadRef: React.useRef<HTMLDivElement>(null),
        fileRef: React.useRef<HTMLInputElement>(null),
        pendingImages: [], pendingFiles: [], audioLevels: [], call: null, onNewConversation: () => {},
      };
      return React.createElement(ChatComposerSlot, { value: value as unknown as React.ComponentProps<typeof ChatComposerSlot>['value'] });
    }
    const mount = (phone: boolean, headerHost: HTMLElement | null = null, phoneCorner: Corner = null) => render(
      React.createElement(WidgetHost, null, React.createElement(Fixture, { phone, headerHost, phoneCorner })));
    const send = () => dock().querySelector<HTMLButtonElement>('[data-composer-send] button');
    const dock = () => document.querySelector<HTMLElement>('[data-composer-dock]')!;
    const atRest = () => dock().dataset.composerRest !== undefined;
    const attach = () => dock().querySelector('input[type="file"]')!.parentElement!.querySelector('span[hidden]');

    await mount(false);
    assert.equal(atRest(), false, 'a computer keeps every control in sight');
    assert.ok(dock().querySelector('[data-composer-header]'), 'and the strip above the field');

    const host = document.querySelector<HTMLElement>('#host')!;
    await mount(true, host, 'here');
    assert.equal(atRest(), true);
    const corner = dock().querySelector<HTMLElement>('[data-composer-corner="right"]');
    assert.ok(corner, "the thumb's corner is kept for the button of the agents");
    assert.equal(phoneBarSnapshot().corner, corner);
    assert.equal(send(), null, 'nothing to send yet');
    assert.ok(attach(), 'the attachment waits for the keyboard');
    assert.ok(!dock().querySelector('[data-composer-header]'));
    assert.ok(host.querySelector('[data-composer-header]'), "the strip is in the bar's sheet");

    const field = dock().querySelector('textarea')!;
    await React.act(async () => { field.focus(); });
    assert.equal(atRest(), false);
    assert.equal(attach(), null);
    assert.equal(dock().querySelector('textarea'), field, 'the same element, or the keyboard would close');
    assert.equal(window.document.activeElement, field);
    assert.equal(send()?.disabled, true, 'send stands beside the field, not in the corner');
    assert.equal(dock().querySelector('[data-composer-corner]'), corner, 'the button of the agents does not move');

    await React.act(async () => { field.blur(); });
    await waitUntil(React.act, atRest, 'the composer to rest again');

    await mount(true, host, 'away');
    assert.equal(phoneBarSnapshot().corner, null, 'a column took the screen: the button floats');
    assert.equal(dock().querySelector('[data-composer-corner]'), corner, 'and its room stays');
  });
});
