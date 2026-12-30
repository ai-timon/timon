/**
 * The Workstreams card (`plugins/jobs`), mounted for real from its sources: one
 * row and one button for each active workstream, what it unfolds in one column,
 * the app's running dots for the missions that run, the rest folded in one row,
 * the project filter.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import type { ComponentType } from 'react';
import type * as Model from '../../../plugins/jobs/src/workstreams/widget-model';
import type { LinkedWork, Milestone, RunningWork, WorkstreamDetail, WorkstreamOverview, WorkstreamSummary } from '../../../plugins/jobs/src/workstreams/types';
import { packagePart } from '@/lib/package-client-test-dom';

type Part = typeof Model & { workstreamsWidget(ctx: unknown): ComponentType<Record<string, unknown>> };

const running = (id: string, extra: Partial<RunningWork> = {}): RunningWork => ({
  source: `task:${id}`, title: `Task ${id}`, agent: 'web.coder', missionId: `m-${id}`, live: true, ...extra,
});
function workstream(id: string, extra: Partial<WorkstreamSummary> = {}, runningWork: RunningWork[] = []): WorkstreamSummary {
  return {
    id, ownerUserId: 'ada', project: 'web', title: `Goal ${id}`, doneWhen: 'Online', state: 'active', rank: 0, nextAction: null, waitingOn: null,
    pilotAgent: null, lastMissionId: null, deliveryProposedAt: null, deliveryNote: null, createdAt: 0, updatedAt: 0, closedAt: null, closedBy: null,
    progress: { percent: 14, validated: 1, total: 5, readyMilestoneIds: [] },
    activity: {
      state: runningWork.length ? 'working' : 'idle', running: { tasks: runningWork.length, missions: 0 }, runningWork,
      waitingFor: [], blockers: [], lastMovementAt: null,
    },
    ...extra,
  };
}
const overview = (workstreams: WorkstreamSummary[], unlinked: WorkstreamOverview['unlinked'] = []): WorkstreamOverview =>
  ({ workstreams, active: { count: 1 }, unlinked });

type Card = {
  host: HTMLElement;
  text: () => string;
  button: (name: RegExp) => HTMLElement;
  click: (el: Element) => Promise<void>;
  send: (kind: string, event: unknown) => void;
  reads: () => number;
  part: Part;
};

/** The marks of activity: the dots of the Tasks card, and no animation of the card's own. A count of the kit fades in once, which is not one. */
const moving = (host: HTMLElement) => {
  assert.equal(Array.from(host.querySelectorAll('*')).filter((el) => /animate-(\[|pulse|ping|spin|bounce)/.test(el.getAttribute('class') ?? '')).length, 0);
  return Array.from(host.querySelectorAll('.timon-running'));
};
const listOf = (toggle: HTMLElement): HTMLElement => {
  const list = document.getElementById(toggle.getAttribute('aria-controls') ?? '');
  assert.ok(list);
  return list;
};

async function mount(data: WorkstreamOverview, run: (card: Card) => Promise<void>, detail: Partial<WorkstreamDetail> = {}) {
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
    api: async (path: string) => { if (path === 'workstreams') reads += 1; return Response.json(path === 'workstreams' ? data : { ...data.workstreams[0], milestones: [], work: [], ...detail }); },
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

test('an active workstream is one row and one button: progress, title, project, milestones, running dots', async () => {
  await mount(overview([workstream('a', { nextAction: 'Test the build' }, [running('1'), running('2')])]), async ({ host, text, button }) => {
    assert.match(text(), /No decision to make/);
    const row = button(/Goal a/);
    assert.equal(row.textContent, '14%Goal aWebsite1/5 milestones');
    // The ring says the percentage and nothing else.
    assert.equal(row.firstElementChild!.textContent, '14%');
    assert.equal(row.getAttribute('aria-expanded'), 'false');
    assert.equal(moving(row).length, 1);
    assert.equal(row.querySelectorAll('.lucide-chevron-down').length, 1);
    assert.equal(row.closest('li')!.querySelectorAll('button, a').length, 1);
    assert.doesNotMatch(host.textContent!, /Test the build|Task 1|active mission/);
  });
});

test('nothing moves when no mission runs', async () => {
  await mount(overview([workstream('a', {}, [running('1', { live: false })]), workstream('b')]), async ({ host, button, click }) => {
    assert.equal(moving(host).length, 0);
    await click(button(/Goal a/));
    assert.equal(moving(host).length, 0);
    assert.ok(host.querySelector('[aria-label="Waiting"]'));
  });
});

test('unfolded, one column: next step, missions, finished when, milestones, linked work, actions', async () => {
  // An older daemon still sends the opening of the brief: it never reaches the screen.
  const briefed = { detail: 'Owner bug report, project views:' } as Partial<RunningWork>;
  const work = [running('1', briefed), running('2', { live: false }), running('3', { source: 'mission:m-3' })];
  const milestone = (id: string, extra: Partial<Milestone> = {}): Milestone =>
    ({ id, workstreamId: 'a', title: `Step ${id}`, weight: 1, position: 0, validatedAt: null, proof: null, ...extra });
  const linked: LinkedWork = {
    link: { id: 'l', workstreamId: 'a', milestoneId: null, kind: 'task', ref: '9', label: null, createdAt: 0 },
    title: 'Linked task', state: 'done', running: { tasks: 0, missions: 0 }, waitingFor: [], blockers: [], lastMovementAt: null,
  };
  const item = workstream('a', { nextAction: 'Test the build', pilotAgent: 'tim', deliveryProposedAt: 1 }, work);
  await mount(overview([item]), async ({ host, text, button, click }) => {
    const row = button(/^14%Goal a/);
    await click(row);
    assert.equal(row.getAttribute('aria-expanded'), 'true');
    const unfolded = row.nextElementSibling!;
    assert.equal(unfolded.textContent, [
      'Test the build', 'Task 1', 'Task 2', 'Task 3', 'Finished when', 'Online', 'Milestones', 'Step 1', 'Step 2', 'Step 3',
      'Linked work', 'Linked task', 'Done', 'Is this workstream delivered?', 'Confirm the delivery', 'Not yet', 'Open the conversation',
    ].join(''));
    // Never side by side, and no surface of its own at rest.
    const classes = Array.from(unfolded.querySelectorAll('*')).filter((el) => !el.closest('a[class*="ml-2"], button')).map((el) => el.getAttribute('class') ?? '');
    assert.deepEqual(classes.filter((name) => /(^|\s)(grid|bg-foreground\/\[|bg-primary|bg-card|border)/.test(name)), []);
    assert.equal(unfolded.querySelectorAll('[aria-expanded]').length, 0);

    const missions = Array.from(unfolded.querySelectorAll('ul')[0]!.children);
    assert.deepEqual(missions.map((line) => moving(line as HTMLElement).length), [1, 0, 1]);
    assert.ok(missions[1]!.querySelector('[aria-label="Waiting"]'));
    assert.deepEqual(missions.map((line) => line.querySelector('a')?.getAttribute('href')), ['/chat?task=1', '/chat?task=2', '/chat?mission=m-3']);
    assert.equal(unfolded.querySelectorAll('ul')[0]!.querySelectorAll('button').length, 0);

    // The proof stays on the mark of the milestone.
    assert.equal(host.querySelector('[role="img"][aria-label="validated"]')?.getAttribute('title'), 'Merged in 0a1b2c3');
    assert.ok(host.querySelector('[role="img"][aria-label="work done, to validate"]'));
    await click(row);
    assert.doesNotMatch(text(), /Finished when/);
  }, {
    milestones: [milestone('1', { validatedAt: 1, proof: 'Merged in 0a1b2c3' }), milestone('2'), milestone('3')],
    progress: { percent: 14, validated: 1, total: 3, readyMilestoneIds: ['2'] },
    work: [linked],
  });
});

test('what blocks a workstream comes before its next step', async () => {
  const item = workstream('a', { nextAction: 'Test the build' });
  const blockers = [{ source: 'task:x', title: 'Task x', reason: 'No access', at: 1 }];
  await mount(overview([{ ...item, activity: { ...item.activity, blockers } }]), async ({ text, button, click }) => {
    assert.doesNotMatch(text(), /No access/);
    await click(button(/Goal a/));
    assert.match(text(), /Blocked: No access/);
    assert.doesNotMatch(text(), /Test the build/);
  });
});

test('past four, what waits for the person is a button away', async () => {
  const waitingFor = Array.from({ length: 6 }, (_, i) => ({ source: `mission:w${i}`, title: `Ask ${i}`, kind: 'question' as const, id: `q${i}`, at: i }));
  const item = workstream('a');
  await mount(overview([{ ...item, activity: { ...item.activity, waitingFor } }]), async ({ text, button, click }) => {
    assert.match(text(), /Your turn6/);
    assert.match(text(), /Ask 3/);
    assert.doesNotMatch(text(), /Ask 4/);
    await click(button(/^Show 2 more$/));
    assert.match(text(), /Ask 5/);
  });
});

test('a delivery to confirm opens its workstream, even in a fold', async () => {
  await mount(overview([workstream('q', { state: 'queued', deliveryProposedAt: 1 })]), async ({ text, button, click }) => {
    await click(button(/^Goal qDelivery to confirm$/));
    assert.equal(button(/^Up next/).getAttribute('aria-expanded'), 'true');
    assert.match(text(), /Finished when/);
  });
});

test('the rest is folded by state, and the finished ones past four are a button away', async () => {
  const finished = Array.from({ length: 6 }, (_, i) => workstream(`f${i}`, { state: 'delivered', closedAt: Date.UTC(2026, 11, 30) }));
  const unlinked = [
    { id: 'task:b', title: 'Stuck work', projects: ['web'], state: 'blocked' }, { id: 'task:w', title: 'Loose work', projects: ['web'], state: 'working' },
    { id: 'task:d', title: 'Old work', projects: ['web'], state: 'done' },
  ];
  await mount(overview([workstream('q', { state: 'queued' }), ...finished], unlinked), async ({ text, button, click }) => {
    assert.doesNotMatch(text(), /Goal q|Stuck work|Loose work|Old work|Goal f/);
    const unfold = async (name: RegExp) => { const toggle = button(name); await click(toggle); return listOf(toggle).textContent ?? ''; };
    assert.match(await unfold(/^Up next1$/), /Goal q/);
    assert.match(await unfold(/^Blocked outside workstreams1$/), /Stuck work/);
    assert.match(await unfold(/^In progress outside workstreams1$/), /Loose work/);
    assert.match(await unfold(/^Finished this week6$/), /Goal f3/);
    assert.doesNotMatch(text(), /Old work|Stuck work|Goal f4/);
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
