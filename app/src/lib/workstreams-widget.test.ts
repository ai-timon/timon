/**
 * The Workstreams card (`plugins/jobs`), mounted for real from its sources: a
 * ring and its milestones for each active workstream, the missions at work and
 * the mark that moves only for those that run, the work of no workstream by
 * state, the finished ones folded, the project filter.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import type { ComponentType } from 'react';
import type * as Model from '../../../plugins/jobs/src/workstreams/widget-model';
import type { RunningWork, WorkstreamOverview, WorkstreamSummary } from '../../../plugins/jobs/src/workstreams/types';
import { packagePart } from '@/lib/package-client-test-dom';

type Part = typeof Model & { workstreamsWidget(ctx: unknown): ComponentType<Record<string, unknown>> };

const running = (id: string, extra: Partial<RunningWork> = {}): RunningWork => ({
  source: `task:${id}`, title: `Task ${id}`, agent: 'web.coder', missionId: `m-${id}`, detail: `Brief of ${id}`, live: true, ...extra,
});
function workstream(id: string, extra: Partial<WorkstreamSummary> = {}, runningWork: RunningWork[] = []): WorkstreamSummary {
  return {
    id, ownerUserId: 'ada', project: 'web', title: `Goal ${id}`, doneWhen: 'Online', state: 'active', rank: 0, nextAction: null, waitingOn: null,
    pilotAgent: null, lastMissionId: null, deliveryProposedAt: null, deliveryNote: null, createdAt: 0, updatedAt: 0, closedAt: null,
    progress: { percent: 14, validated: 1, total: 5, readyMilestoneIds: [] },
    activity: {
      state: runningWork.length ? 'working' : 'idle', running: { tasks: runningWork.length, missions: 0 }, runningWork,
      waitingFor: [], blockers: [], lastMovementAt: null,
    },
    ...extra,
  };
}
const overview = (workstreams: WorkstreamSummary[], unlinked: WorkstreamOverview['unlinked'] = []): WorkstreamOverview =>
  ({ workstreams, active: { count: 1, limit: 5 }, unlinked });

type Card = {
  host: HTMLElement;
  text: () => string;
  button: (name: RegExp) => HTMLElement;
  click: (el: Element) => Promise<void>;
  send: (kind: string, event: unknown) => void;
  reads: () => number;
  part: Part;
};

/** The marks of activity; a count of the kit also fades in once, which is not one. */
const moving = (host: HTMLElement) => Array.from(host.querySelectorAll('*')).filter((el) => /animate-(\[ping|pulse)/.test(el.getAttribute('class') ?? ''));
const listOf = (toggle: HTMLElement): HTMLElement => {
  const list = document.getElementById(toggle.getAttribute('aria-controls') ?? '');
  assert.ok(list);
  return list;
};

async function mount(data: WorkstreamOverview, run: (card: Card) => Promise<void>) {
  const { JSDOM } = await import('jsdom');
  const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost/', pretendToBeVisual: true });
  const saved = new Map<string, PropertyDescriptor | undefined>();
  const install = (key: string, value: unknown) => {
    saved.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  };
  install('window', dom.window);
  install('self', dom.window);
  for (const key of ['document', 'navigator', 'HTMLElement', 'HTMLInputElement', 'Element', 'Node', 'SVGElement', 'DocumentFragment', 'MutationObserver',
    'Event', 'CustomEvent', 'MouseEvent', 'KeyboardEvent', 'FocusEvent', 'getComputedStyle', 'localStorage']) {
    install(key, (dom.window as unknown as Record<string, unknown>)[key]);
  }
  install('IS_REACT_ACT_ENVIRONMENT', true);
  dom.window.HTMLElement.prototype.scrollIntoView = () => {};
  install('fetch', async (input: string) => String(input) === '/api/ui/projects'
    ? Response.json({ projects: [{ slug: 'web', name: 'Website' }, { slug: 'app', name: 'Mobile app' }] })
    : Response.json({ error: 'not_found' }, { status: 404 }));
  const React = await import('react');
  install('React', React);
  const { createRoot } = await import('react-dom/client');
  const part = await packagePart<Part>('jobs', ['workstreams/widget.tsx', 'workstreams/widget-model.ts']);
  const handlers = new Map<string, (event: unknown) => void>();
  let reads = 0;
  const Widget = part.workstreamsWidget({
    api: async (path: string) => { if (path === 'workstreams') reads += 1; return Response.json(path === 'workstreams' ? data : { ...data.workstreams[0], milestones: [], work: [] }); },
    realtime: { subscribe: () => () => {} },
    events: { subscribe: (kind: string, handler: (event: unknown) => void) => { handlers.set(kind, handler); return () => {}; } },
  });
  const host = dom.window.document.getElementById('root')!;
  const root = createRoot(host);
  const settle = () => React.act(async () => { for (let i = 0; i < 5; i += 1) await new Promise((r) => setTimeout(r, 0)); });
  try {
    await React.act(async () => { root.render(React.createElement(Widget, { handle: null })); });
    await settle();
    await run({
      host, part,
      text: () => host.textContent ?? '',
      button: (name) => {
        const found = Array.from(host.querySelectorAll<HTMLElement>('button')).find((el) => name.test(el.getAttribute('aria-label') ?? el.textContent ?? ''));
        assert.ok(found, `no button ${name}`);
        return found;
      },
      click: async (el) => {
        await React.act(async () => { el.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true })); });
        await settle();
      },
      send: (kind, event) => { handlers.get(kind)?.(event); },
      reads: () => reads,
    });
  } finally {
    await React.act(async () => { root.unmount(); });
    dom.window.close();
    for (const [key, was] of saved) if (was) Object.defineProperty(globalThis, key, was); else Reflect.deleteProperty(globalThis, key);
  }
}

test('an active workstream shows its progress, and its missions once unfolded', async () => {
  const work = [running('1'), running('2', { live: false }), running('3', { source: 'mission:m-3', detail: null })];
  await mount(overview([workstream('a', { nextAction: 'Test the build' }, work)]), async ({ text, button, click }) => {
    assert.match(text(), /No decision to make/);
    assert.match(text(), /14%/);
    assert.match(text(), /1\/5 milestones/);
    assert.match(text(), /Test the build/);
    assert.doesNotMatch(text(), /Brief of 1/);
    const toggle = button(/^3 active missions · Goal a$/);
    assert.equal(toggle.getAttribute('aria-expanded'), 'false');
    assert.ok(toggle.querySelector('[data-live]'));
    await click(toggle);
    assert.equal(toggle.getAttribute('aria-expanded'), 'true');
    const rows = Array.from(listOf(toggle).querySelectorAll('li'));
    assert.deepEqual(rows.map((row) => !!row.querySelector('[data-live]')), [true, false, true]);
    assert.match(rows[0]!.textContent!, /Task 1Brief of 1/);
    assert.match(rows[1]!.textContent!, /Waiting/);
    // A mission of no task has no brief to quote: its agent is what is known.
    assert.match(rows[2]!.textContent!, /web\.coder/);
    assert.deepEqual(rows.map((row) => row.querySelector('a')?.getAttribute('href')), ['/chat?task=1', '/chat?task=2', '/chat?mission=m-3']);
  });
});

test('nothing moves when no mission runs, and what moves stops under reduced motion', async () => {
  await mount(overview([workstream('a', {}, [running('1', { live: false })]), workstream('b')]), async ({ host, button }) => {
    button(/^1 active mission · Goal a$/);
    assert.deepEqual([moving(host).length, host.querySelectorAll('[data-live]').length], [0, 0]);
    assert.equal(Array.from(host.querySelectorAll('button')).filter((el) => /active mission/.test(el.textContent ?? '')).length, 1);
  });
  await mount(overview([workstream('a', {}, [running('1')])]), async ({ host }) => {
    assert.equal(moving(host).length, 2);
    for (const el of moving(host)) assert.doesNotMatch(el.className, /(?<!motion-safe:)animate-/);
  });
});

test('the line of a workstream still unfolds its detail', async () => {
  await mount(overview([workstream('a')]), async ({ text, button, click }) => {
    await click(button(/Goal a/));
    assert.match(text(), /Finished when/);
  });
});

test('work of no workstream is split by state, and the finished ones past four are folded', async () => {
  const finished = Array.from({ length: 6 }, (_, i) => workstream(`f${i}`, { state: 'delivered', closedAt: Date.UTC(2026, 11, 30) }));
  const unlinked = [
    { id: 'task:b', title: 'Stuck work', projects: ['web'], state: 'blocked' }, { id: 'task:w', title: 'Loose work', projects: ['web'], state: 'working' },
    { id: 'task:d', title: 'Old work', projects: ['web'], state: 'done' },
  ];
  await mount(overview([workstream('q', { state: 'queued' }), ...finished], unlinked), async ({ host, text, button, click }) => {
    const section = (title: string) => Array.from(host.querySelectorAll('section section')).find((el) => el.querySelector('h3')?.textContent === title)?.textContent ?? '';
    assert.match(section('Up next'), /Goal q/);
    assert.match(section('Blocked outside workstreams'), /Stuck work/);
    assert.match(section('In progress outside workstreams'), /Loose work/);
    assert.doesNotMatch(text(), /Old work/);
    assert.match(section('Finished this week'), /Goal f3/);
    assert.doesNotMatch(text(), /Goal f4/);
    await click(button(/^Show 2 more$/));
    assert.match(text(), /Goal f5/);
    await click(button(/^Show less$/));
    assert.doesNotMatch(text(), /Goal f5/);
  });
});

test('the filter keeps one project, whose name is then not repeated', async () => {
  await mount(overview([workstream('a'), workstream('b', { project: 'app' })]), async ({ host, text, click }) => {
    assert.match(text(), /Goal aWebsite/);
    await click(host.querySelector('[role="combobox"]')!);
    await click(Array.from(document.querySelectorAll('[role="option"]')).find((el) => el.textContent === 'Website')!);
    assert.match(text(), /Goal a/);
    assert.doesNotMatch(text(), /Goal aWebsite|Goal b/);
  });
});

test('only the end of a mission on screen asks for a new reading', async () => {
  const data = overview([workstream('a', {}, [running('1')])]);
  await mount(data, async ({ part, send, reads }) => {
    assert.equal(part.touchesRunning(data, { missionId: 'm-1' }), true);
    for (const event of [{ missionId: 'other' }, {}, null]) assert.equal(part.touchesRunning(data, event), false);
    assert.equal(part.touchesRunning(null, { missionId: 'm-1' }), false);
    const timers: number[] = [];
    const { setTimeout: real } = window;
    window.setTimeout = ((_run: () => void, ms: number) => timers.push(ms)) as unknown as typeof window.setTimeout;
    try {
      send('turn_complete', { missionId: 'other' });
      assert.deepEqual(timers, []);
      send('turn_complete', { missionId: 'm-1' });
      assert.equal(timers.length, 1);
    } finally { window.setTimeout = real; }
    assert.equal(reads(), 1);
  });
});
