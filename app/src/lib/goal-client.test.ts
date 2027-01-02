/**
 * The goal on the screen (package `goal`), in jsdom against a stand-in for the
 * daemon: nothing without a goal, the pill and its detail with one, the three
 * gestures, and the settings.
 */
import assert from 'node:assert/strict';
import test, { after, before, beforeEach } from 'node:test';
import type { ComponentType } from 'react';
import type { Goal } from '../../../plugins/goal/src/goals';

type Sent = Omit<Goal, 'readAt'>;
const GOAL: Sent = {
  condition: 'The tests pass', state: 'active', reason: null, detail: null, turns: 4, maxTurns: 20, maxMs: 4 * 3_600_000, elapsedMs: 72 * 60_000,
  reopensAt: null, waiting: false, checking: false, vague: false, checks: [{ evidence: null, missing: 'Two tests still fail.' }],
};

let React: typeof import('react');
let module: { apply(ctx: unknown): void };
let closeDom: () => void;
let goals: Record<string, Sent | null> = {};
let calls: string[] = [];
let status = 200;
let superadmin = true;
let saved: Array<[string, unknown]> = [];

before(async () => {
  const { JSDOM } = await import('jsdom');
  const dom = new JSDOM('<!doctype html><body></body>', { url: 'http://localhost/', pretendToBeVisual: true });
  const install = (key: string, value: unknown) => { Object.defineProperty(globalThis, key, { value, configurable: true, writable: true }); };
  install('window', dom.window);
  for (const key of ['document', 'navigator', 'HTMLElement', 'HTMLInputElement', 'Element', 'Node', 'Event', 'MouseEvent', 'KeyboardEvent', 'FocusEvent',
    'MutationObserver', 'getComputedStyle', 'requestAnimationFrame', 'cancelAnimationFrame']) install(key, (dom.window as unknown as Record<string, unknown>)[key]);
  install('IS_REACT_ACT_ENVIRONMENT', true);
  Object.defineProperty(dom.window, 'matchMedia', { configurable: true, value: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }) });
  install('fetch', async (url: string) => Response.json(String(url).includes('/auth/me') ? { user: { id: 'ada', is_superadmin: superadmin } } : {}));
  React = await import('react');
  install('React', React);
  const { packagePart } = await import('./package-client-test-dom');
  module = await packagePart('goal', ['client.tsx']);
  closeDom = () => dom.window.close();
});
after(() => { closeDom(); });
beforeEach(() => { goals = {}; calls = []; status = 200; superadmin = true; saved = []; });

/** The routes of the package, as the daemon answers the owner of the goals. */
async function api(path: string, init: RequestInit = {}): Promise<Response> {
  calls.push(`${init.method ?? 'GET'} ${path}`);
  const [, id, gesture] = path.split('/');
  if (status !== 200) return Response.json({ error: 'internal' }, { status });
  const goal = goals[id!] ?? null;
  if (gesture === 'pause') goals[id!] = { ...goal!, state: 'paused', reason: 'person' };
  if (gesture === 'resume') goals[id!] = { ...goal!, state: 'active', reason: null };
  if (gesture === 'clear') goals[id!] = null;
  return Response.json({ goal: goals[id!] ?? null });
}

const settle = () => React.act(async () => { for (let i = 0; i < 8; i++) await new Promise((resolve) => setTimeout(resolve, 0)); });

async function mount() {
  const surfaces = new Map<string, ComponentType>();
  const leave: Array<() => void> = [];
  let changed: (payload: unknown) => void = () => {};
  module.apply({
    id: 'goal',
    api,
    settings: {
      get: async () => ({ settings: [{ key: 'maxHours', value: 6 }, { key: 'judgeBackend', value: '' }] }),
      set: async (key: string, value: unknown) => { saved.push([key, value]); return Response.json({ ok: true }, { status }); },
    },
    effect: (setup: () => void | (() => void)) => { const stop = setup(); if (stop) leave.push(stop); },
    realtime: { subscribe: (_topic: string, handler: typeof changed) => { changed = handler; return () => {}; } },
    slots: { register: ({ slot }: { slot: string }, Component: ComponentType) => { surfaces.set(slot, Component); return () => {}; } },
  });
  const { createRoot } = await import('react-dom/client');
  const { ChatRailProvider } = await import('@/components/chat/chat-rails');
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  const show = async (slot: string, missionId: string | null = 'one') => {
    const value = { agentId: 'atlas', slug: null, currentMissionId: missionId } as never;
    await React.act(async () => { root.render(React.createElement(ChatRailProvider, { value } as never, React.createElement(surfaces.get(slot)!))); });
    await settle();
  };
  const press = async (name: string) => {
    const found = Array.from(document.querySelectorAll('button')).find((button) => button.textContent === name) ?? assert.fail(`no button "${name}"`);
    await React.act(async () => { found.click(); });
    await settle();
  };
  return {
    host,
    show,
    press,
    pill: () => host.querySelector<HTMLButtonElement>('button[data-goal-state]'),
    panel: () => document.querySelector('[role=dialog]')?.textContent ?? null,
    open: async () => { await React.act(async () => { host.querySelector<HTMLButtonElement>('button[data-goal-state]')!.click(); }); await settle(); },
    moved: async (missionId: string) => { await React.act(async () => { changed({ missionId }); }); await settle(); },
    stop: async () => { await React.act(async () => { root.unmount(); }); host.remove(); for (const dispose of leave.reverse()) dispose(); },
  };
}

test('the pill follows the goal of the conversation on screen, and nothing shows without one', async () => {
  const page = await mount();
  await page.show('chat.composer.action', null);
  assert.equal(calls.length, 0, 'no conversation, no question');
  await page.show('chat.composer.action');
  assert.equal(page.pill(), null);

  goals.one = GOAL;
  await page.moved('two');
  assert.equal(page.pill(), null, 'another conversation moved');
  await page.moved('one');
  assert.equal(page.pill()?.textContent, 'Goal · 4/20');
  assert.match(page.pill()?.getAttribute('aria-label') ?? '', /Working/);

  goals.one = { ...GOAL, turns: 1, maxTurns: null };
  await page.moved('one');
  assert.equal(page.pill()?.textContent, 'Goal · 1 turn');

  await page.show('chat.composer.action', 'two');
  assert.equal(page.pill(), null, 'the goal stays with its conversation');
  await page.stop();
});

test('the detail says where the goal stands, and pauses, resumes and clears it', async () => {
  goals.one = GOAL;
  const page = await mount();
  await page.show('chat.composer.action');
  await page.open();
  for (const words of [/The tests pass/, /4 of 20/, /1 hr 12 min of 4 hr/, /Two tests still fail/]) assert.match(page.panel() ?? '', words);
  await page.press('Pause');
  assert.equal(page.pill()?.textContent, 'Goal · paused');
  assert.match(page.panel() ?? '', /You paused it/);
  await page.press('Resume');
  assert.equal(page.pill()?.dataset.goalState, 'active');

  goals.one = { ...GOAL, checks: [{ evidence: null, missing: null, unproven: true }] };
  await page.moved('one');
  assert.match(page.panel() ?? '', /Last checkThe goal looks met/);

  goals.one = { ...GOAL, state: 'met', reason: 'evidence', detail: '12 passed, 0 failed' };
  await page.moved('one');
  assert.match(page.panel() ?? '', /Proof12 passed, 0 failed/);
  assert.doesNotMatch(page.panel() ?? '', /Two tests still fail|Resume|Pause/);
  await page.press('Clear');
  assert.equal(page.pill(), null);
  assert.equal(page.panel(), null);
  assert.deepEqual(calls.filter((call) => call.startsWith('POST')), ['POST goals/one/pause', 'POST goals/one/resume', 'POST goals/one/clear']);
  await page.stop();
});

test('a goal that broke says what broke; a gesture the daemon refuses leaves it as it is', async () => {
  goals.one = { ...GOAL, state: 'paused', reason: 'judge_failed', detail: 'the model did not answer' };
  const page = await mount();
  await page.show('chat.composer.action');
  await page.open();
  assert.match(page.panel() ?? '', /Errorthe model did not answer/);
  status = 403;
  await page.press('Resume');
  assert.equal(page.pill()?.dataset.goalState, 'paused');
  await page.stop();
});

test('the settings are read, and a change is stored under its key', async () => {
  const page = await mount();
  await page.show('settings.section');
  await settle();
  const fields = Array.from(page.host.querySelectorAll<HTMLInputElement>('input[role=spinbutton]'));
  assert.deepEqual(fields.map((field) => field.value), ['6', '3', '90'], 'the stored value, the defaults; no limit of turns is a choice');
  const set = async (field: HTMLInputElement, value: string) => {
    await React.act(async () => {
      Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')!.set!.call(field, value);
      field.dispatchEvent(new window.Event('input', { bubbles: true }));
    });
    await React.act(async () => { field.dispatchEvent(new window.FocusEvent('focusout', { bubbles: true })); });
    await settle();
  };
  await set(fields[0]!, '30');
  assert.deepEqual(saved, [], 'out of range');
  assert.ok(page.host.querySelector('[role=alert]'));
  await set(fields[0]!, '8');
  assert.deepEqual(saved, [['maxHours', 8]]);
  await page.stop();
});
