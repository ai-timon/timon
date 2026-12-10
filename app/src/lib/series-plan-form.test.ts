/**
 * The series planner card, mounted for real (slice 12): one two-sided card per
 * bloc, a labelled Destination menu in three groups, the models folded under
 * it, held blocs with the person's note, Launch at the right above and below
 * the blocs, the branch below them when a bloc goes to the Kanban, and the
 * receipt once sent.
 *
 * Every model cell is the shared ModelPicker (`docs/MODEL-PICKER.md`): its
 * inherit entry stands for "no setting", and a subscription account is picked
 * by its own instance id.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { waitUntil } from './test-wait';
import type { SeriesPlanAnswer, SeriesPlanFormPayload } from '../components/series-plan-form';
import { planReceiptOf, type PlanReceipt } from './series-plan-blocs';

const CATALOG = {
  defaultBackend: 'claude',
  backends: [
    { id: 'claude', label: 'Claude', brand: 'anthropic', models: [{ slug: 'opus', label: 'Opus' }, { slug: 'sonnet', label: 'Sonnet' }] },
    { id: 'codex', label: 'Codex', brand: 'openai', models: [{ slug: 'gpt-5.5', label: 'GPT-5.5' }] },
    {
      id: 'claude@krz', label: 'Claude', vendor: 'Anthropic', brand: 'anthropic', instanceOf: 'claude',
      account: { id: 'krz', name: 'KRZDIGITAL' }, models: [{ slug: 'opus', label: 'Opus' }],
    },
    {
      id: 'claude@perso', label: 'Claude', vendor: 'Anthropic', brand: 'anthropic', instanceOf: 'claude',
      account: { id: 'perso', name: 'Perso', state: 'reauth' }, models: [{ slug: 'opus', label: 'Opus' }],
    },
  ],
};

/** What the daemon's branch check answers, and what it was asked. */
let branchRoute: (branch: string, kind?: string) => Response = () => new Response(null, { status: 404 });
const branchChecks: Array<{ url: string; branch: string; kind?: string }> = [];
/** What the daemon's list of Kanban pipelines answers; an empty list by default, so
 *  the card lists the built-ins it always knows. */
let pipelinesRoute: () => Response | Promise<Response> = () => Response.json({ pipelines: [] });

// Catalog bodies read so far. The store caches the catalog for the whole
// process: only the first mount fetches it, later ones paint it at once.
let served = 0;

type MountOptions = {
  /** Scope of the session draft; none by default, as before the draft existed. */
  missionId?: string;
  /** Stands for the tab's `sessionStorage`, shared across mounts to play a reload. */
  storage?: Storage;
  /** What the card's `resolve` answers: `false` = the plan did not reach the daemon. */
  delivered?: boolean;
  /** Mount an answered card. */
  pending?: boolean;
  receipt?: PlanReceipt | null;
};

async function mount(form: SeriesPlanFormPayload, opts: MountOptions = {}) {
  const { JSDOM } = await import('jsdom');
  const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost/', pretendToBeVisual: true });
  if (opts.storage) Object.defineProperty(dom.window, 'sessionStorage', { value: opts.storage, configurable: true });
  const install = (key: string, v: unknown) => Object.defineProperty(globalThis, key, { value: v, configurable: true, writable: true });
  for (const key of [
    'window', 'document', 'navigator', 'HTMLElement', 'HTMLButtonElement', 'HTMLTextAreaElement', 'HTMLInputElement',
    'HTMLDivElement', 'HTMLSelectElement', 'SVGElement', 'Element', 'Node', 'Event', 'CustomEvent', 'KeyboardEvent', 'MouseEvent', 'FocusEvent',
    'MutationObserver', 'getComputedStyle', 'DOMRect', 'DocumentFragment', 'Text', 'ShadowRoot',
  ] as const) {
    install(key, (dom.window as unknown as Record<string, unknown>)[key]);
  }
  install('requestAnimationFrame', (cb: () => void) => setTimeout(cb, 0));
  install('cancelAnimationFrame', (id: number) => clearTimeout(id));
  install('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  const proto = dom.window.Element.prototype as unknown as Record<string, unknown>;
  proto.hasPointerCapture = () => false;
  proto.setPointerCapture = () => {};
  proto.releasePointerCapture = () => {};
  proto.scrollIntoView = () => {};
  install('IS_REACT_ACT_ENVIRONMENT', true);
  install('fetch', async (url: string, init?: RequestInit) => {
    if (url === '/api/ui/prefs/model-favorites') return Response.json({ favorites: [] });
    if (url === '/api/ui/prefs/plan-presets') return Response.json({ presets: [] });
    if (url === '/api/ui/kanban/pipelines') return pipelinesRoute();
    if (url.endsWith('/integration/branch')) {
      const { branch, kind } = JSON.parse(String(init?.body ?? '{}')) as { branch: string; kind?: string };
      branchChecks.push({ url, branch, kind });
      return branchRoute(branch, kind);
    }
    if (url !== '/api/ui/backends/catalog') return new Response(null, { status: 404 });
    const response = Response.json(CATALOG);
    const read = response.json.bind(response);
    response.json = async () => { const body: unknown = await read(); served += 1; return body; };
    return response;
  });
  const React = await import('react');
  install('React', React);
  const { createRoot } = await import('react-dom/client');
  const { SeriesPlanForm } = await import('../components/series-plan-form');
  const answers: SeriesPlanAnswer[] = [];
  const root = createRoot(document.getElementById('root')!);
  const until = (condition: () => boolean, what: string) => waitUntil(React.act, condition, what);
  const render = (pending: boolean, receipt: PlanReceipt | null = opts.receipt ?? null) => root.render(React.createElement(SeriesPlanForm, {
    form, pending, busy: false, missionId: opts.missionId, onCancel: () => {}, receipt,
    onSubmit: async (a: SeriesPlanAnswer) => { answers.push(a); return opts.delivered ?? true; },
  }));
  await React.act(async () => { render(opts.pending ?? true); });
  await until(() => served > 0, 'the backend catalog to be read');
  // One more turn: the store publishes the catalog after reading it.
  await until(() => true, 'the catalog to reach the form');
  const click = async (el: HTMLElement) => { await React.act(async () => { el.click(); }); };
  const key = async (el: HTMLElement, name: string) => {
    await React.act(async () => {
      el.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }));
      el.dispatchEvent(new dom.window.KeyboardEvent('keyup', { key: name, bubbles: true, cancelable: true }));
    });
  };
  /** The rows of the open picker: the inherit entry first, then the models of the provider shown. */
  const options = () => Array.from(document.querySelectorAll<HTMLButtonElement>('[role="dialog"] [data-picker-row]'));
  /** A row's name, without the slug printed under it. */
  const optionLabel = (o: Element) => o.querySelector('span > span')?.textContent ?? '';
  const rail = () => Array.from(document.querySelectorAll<HTMLButtonElement>('[role="dialog"] nav button'));
  const openMenu = async (trigger: HTMLElement) => {
    await click(trigger);
    await until(() => options().length > 0, 'the model picker to open');
  };
  const closeMenu = async () => {
    await key(document.activeElement as HTMLElement, 'Escape');
    await until(() => options().length === 0, 'the model picker to close');
  };
  /** Opens a picker and clicks the row named `label`, on the provider `provider`
   *  (its rail label, "Anthropic · KRZDIGITAL") or on the first one offering it. */
  const choose = async (trigger: HTMLElement, label: string, provider?: string) => {
    await openMenu(trigger);
    const find = () => options().find((o) => optionLabel(o) === label && !o.disabled);
    for (const button of rail().slice(1)) {
      if (!provider && find()) break;
      if (provider && button.getAttribute('aria-label') !== provider) continue;
      await click(button);
      if (provider) break;
    }
    const option = find();
    assert.ok(option, `option ${label} not offered (offered: ${options().map(optionLabel).join(', ')})`);
    await click(option);
    await until(() => options().length === 0, 'the model picker to close on its pick');
  };
  const pickersIn = (el: Element) => Array.from(el.querySelectorAll<HTMLButtonElement>('button[aria-haspopup="dialog"]'));
  const launch = async () => {
    const button = launchButton();
    assert.equal(button.disabled, false, 'Launch is enabled');
    const before = answers.length;
    await click(button);
    await until(() => answers.length > before, 'the plan to be submitted');
  };
  /** The card once the daemon answered: no longer pending, with the receipt
   *  its `permission_resolved` event carried, if any. */
  const settle = async (receipt: PlanReceipt | null = null) => { await React.act(async () => { render(false, receipt); }); };
  const type = async (el: HTMLTextAreaElement | HTMLInputElement, value: string) => {
    await React.act(async () => {
      const ctor = el instanceof dom.window.HTMLInputElement ? dom.window.HTMLInputElement : dom.window.HTMLTextAreaElement;
      const setter = Object.getOwnPropertyDescriptor(ctor.prototype, 'value')!.set!;
      setter.call(el, value);
      el.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
    });
  };
  const select = async (el: HTMLSelectElement, value: string) => {
    await React.act(async () => {
      const setter = Object.getOwnPropertyDescriptor(dom.window.HTMLSelectElement.prototype, 'value')!.set!;
      setter.call(el, value);
      el.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
    });
  };
  const unmount = async () => { await React.act(async () => { root.unmount(); }); dom.window.close(); };
  return { answers, until, click, key, type, select, options, optionLabel, rail, openMenu, closeMenu, choose, pickersIn, launch, settle, unmount, window: dom.window };
}

const blocCards = () => Array.from(document.querySelectorAll<HTMLElement>('[data-testid="plan-bloc"]'));
const bloc = (name: string) => document.querySelector<HTMLElement>(`[data-testid="plan-bloc"][data-bloc="${name}"]`)!;
const menu = (name: string) => bloc(name).querySelector<HTMLSelectElement>('[data-testid="bloc-destination"]')!;
const modelsLine = (name: string) => bloc(name).querySelector<HTMLButtonElement>('[data-testid="bloc-models"]');
const launchButtons = () => Array.from(document.querySelectorAll<HTMLButtonElement>('[data-testid="plan-launch"]'));
const launchButton = () => launchButtons()[0]!;

/** Two blocs the pilot proposed, one it held back, and a part of its own. */
const planned: SeriesPlanFormPayload = {
  kind: 'series_plan',
  chantier: 'Planner',
  volets: [
    { title: 'Bloc card', group: 'Card' },
    { title: 'Pipeline list', group: 'Card', description: 'in the project' },
    { title: 'Per-bloc pipeline', group: 'Engine' },
    { title: 'Order in a bloc', group: 'Order' },
  ],
  blocs: {
    Card: { destination: 'full', reason: 'Two interface tasks, one file.' },
    Engine: { destination: 'code-self' },
    Order: { destination: 'full', ready: false, missing: 'Nobody looked at the engine yet.' },
  },
  defaults: { code: { model: 'claude / sonnet', fallback: 'codex / gpt-5.5' } },
};

test('one two-sided card per bloc: its name, why, parts, and a labelled Destination menu', async () => {
  const r = await mount(planned);
  try {
    assert.deepEqual(blocCards().map((c) => c.getAttribute('data-bloc')), ['Card', 'Engine', 'Order']);
    const card = bloc('Card');
    assert.equal(card.querySelector('[data-testid="bloc-name"]')!.textContent, 'Card');
    assert.equal(card.querySelector('[data-testid="bloc-why"]')!.textContent, 'Two interface tasks, one file.');
    assert.deepEqual(Array.from(card.querySelectorAll('[data-testid="bloc-parts"] li')).map((li) => li.textContent), ['Bloc card', 'Pipeline list — in the project']);
    // Two sides: the parts, then the destination, each its own surface.
    assert.equal(card.children.length, 2);
    const label = card.querySelector('label')!;
    assert.equal(label.textContent, 'Destination');
    assert.equal(document.getElementById(label.htmlFor), menu('Card'));
    assert.equal(menu('Card').value, 'full');
    assert.equal(menu('Engine').value, 'code-self');
    assert.equal(menu('Order').value, 'wait');
  } finally { await r.unmount(); }
});

test('the menu holds three groups: the pipelines (never code-group), in sequence, and not this round', async () => {
  const r = await mount(planned);
  try {
    const groups = Array.from(menu('Card').querySelectorAll('optgroup'));
    assert.deepEqual(groups.map((g) => g.label), ['A pipeline, on the Kanban', 'Without a pipeline, in sequence', 'Not launched this round']);
    assert.deepEqual(Array.from(groups[0]!.querySelectorAll('option')).map((o) => o.value), ['full', 'code-self']);
    assert.deepEqual(Array.from(groups[1]!.querySelectorAll('option')).map((o) => [o.value, o.textContent]), [['here', 'In this mission'], ['new-mission', 'In a new mission']]);
    assert.deepEqual(Array.from(groups[2]!.querySelectorAll('option')).map((o) => [o.value, o.textContent]), [['wait', 'Not ready, we talk again']]);
  } finally { await r.unmount(); }
});

test('untouched, the answer names every bloc where the pilot proposed it, with no models', async () => {
  const r = await mount(planned);
  try {
    await r.launch();
    assert.deepEqual(r.answers[0], {
      mode: 'kanban-full',
      roles: {},
      blocs: { Card: { kind: 'pipeline', pipeline: 'full' }, Engine: { kind: 'pipeline', pipeline: 'code-self' }, Order: { kind: 'wait' } },
      note: undefined,
    });
  } finally { await r.unmount(); }
});

test('a plan in the earlier shape opens every part as its own bloc on full', async () => {
  const r = await mount({ kind: 'series_plan', chantier: 'Job', volets: [{ title: 'A' }, { title: 'B' }] });
  try {
    assert.deepEqual(blocCards().map((c) => c.getAttribute('data-bloc')), ['A', 'B']);
    await r.launch();
    assert.deepEqual(r.answers[0]!.blocs, { A: { kind: 'pipeline', pipeline: 'full' }, B: { kind: 'pipeline', pipeline: 'full' } });
  } finally { await r.unmount(); }
});

test('a held bloc is dimmed with what is missing, and returns the person\'s note to the pilot', async () => {
  const r = await mount(planned);
  try {
    const order = bloc('Order');
    assert.equal(order.getAttribute('data-state'), 'wait');
    assert.match(order.querySelector('[data-testid="bloc-parts"]')!.className, /opacity-55/);
    assert.equal(order.querySelector('[data-testid="bloc-why"]')!.textContent, 'For the pilot: Nobody looked at the engine yet.');
    assert.ok(!modelsLine('Order'), 'a held bloc carries no models');
    const note = order.querySelector<HTMLInputElement>('[data-testid="bloc-note"]')!;
    assert.equal(note.placeholder, 'Your answer to the pilot, if you have it');
    await r.type(note, 'Look at the dispatcher first');
    await r.launch();
    assert.deepEqual(r.answers[0]!.blocs!.Order, { kind: 'wait', note: 'Look at the dispatcher first' });
  } finally { await r.unmount(); }
});

test('the person may send a bloc the pilot held back, and hold back one it proposed', async () => {
  const r = await mount(planned);
  try {
    await r.select(menu('Order'), 'full');
    assert.equal(bloc('Order').getAttribute('data-state'), 'ready');
    assert.equal(bloc('Order').querySelector('[data-testid="bloc-why"]')!.textContent, 'You send it despite the pilot\'s reservation.');
    await r.select(menu('Engine'), 'wait');
    const note = bloc('Engine').querySelector<HTMLInputElement>('[data-testid="bloc-note"]')!;
    assert.equal(note.placeholder, 'What is wrong? The pilot will read it.');
    await r.launch();
    assert.deepEqual(r.answers[0]!.blocs, { Card: { kind: 'pipeline', pipeline: 'full' }, Engine: { kind: 'wait' }, Order: { kind: 'pipeline', pipeline: 'full' } });
  } finally { await r.unmount(); }
});

test('Launch sits above and below the blocs, counts the ready tasks, says what waits, and is disabled when nothing is ready', async () => {
  const r = await mount(planned);
  try {
    assert.equal(launchButtons().length, 2);
    for (const button of launchButtons()) assert.equal(button.textContent, 'Launch 3 tasks');
    const bar = document.querySelector('[data-testid="plan-launch-bar"]')!;
    const blocs = document.querySelector('[data-testid="plan-blocs"]')!;
    assert.ok(bar.compareDocumentPosition(blocs) & r.window.Node.DOCUMENT_POSITION_FOLLOWING, 'one bar above the blocs');
    assert.equal(document.querySelector('[data-testid="plan-waiting"]')!.textContent, '1 bloc is not ready: we talk about it after.');
    await r.select(menu('Card'), 'wait');
    await r.select(menu('Engine'), 'wait');
    for (const button of launchButtons()) {
      assert.equal(button.textContent, 'Nothing to launch');
      assert.equal(button.disabled, true);
    }
    assert.equal(document.querySelector('[data-testid="plan-waiting"]')!.textContent, '3 blocs are not ready: we talk about them after.');
    await r.select(menu('Order'), 'here');
    assert.equal(launchButton().textContent, 'Launch 1 task');
    assert.equal(launchButton().disabled, false);
  } finally { await r.unmount(); }
});

test('the models line is folded; unfolded, one row per step role with model and fallback; a change applies to that bloc and resets in one click', async () => {
  const r = await mount(planned);
  try {
    const line = modelsLine('Card')!;
    assert.equal(line.getAttribute('aria-expanded'), 'false');
    assert.equal(line.textContent, 'Models: the pipeline\'s');
    assert.ok(!bloc('Card').querySelector('[data-testid="bloc-models-panel"]'));
    await r.click(line);
    const panel = bloc('Card').querySelector<HTMLElement>('[data-testid="bloc-models-panel"]')!;
    assert.deepEqual(Array.from(panel.querySelectorAll('[data-bloc-row]')).map((row) => row.getAttribute('data-bloc-row')), ['code', 'review', 'merge', 'doc']);
    const [codeMain, codeFallback] = r.pickersIn(panel);
    assert.equal(codeMain!.title, 'Model of the Coder for Card');
    // The inherit entry names what applies today.
    assert.match(codeMain!.textContent!, /Sonnet/);
    await r.choose(codeMain!, 'Opus', 'Anthropic');
    await r.choose(codeFallback!, 'GPT-5.5');
    assert.equal(codeMain!.getAttribute('data-changed'), 'true');
    assert.equal(modelsLine('Card')!.textContent, 'Models: 2 changed for this bloc');
    // The other blocs are untouched.
    assert.equal(modelsLine('Engine')!.textContent, 'Models: the pipeline\'s');
    await r.launch();
    assert.deepEqual(r.answers[0]!.groups, {
      Card: { code: { backend: 'claude', model: 'opus', fallbackBackend: 'codex', fallbackModel: 'gpt-5.5' } },
    });
    await r.click(bloc('Card').querySelector<HTMLButtonElement>('[data-testid="bloc-models-reset"]')!);
    assert.equal(modelsLine('Card')!.textContent, 'Models: the pipeline\'s');
    await r.launch();
    assert.equal('groups' in r.answers[1]!, false);
  } finally { await r.unmount(); }
});

test('a new destination starts from its own models: a new mission has one model row and no fallback', async () => {
  const r = await mount(planned);
  try {
    await r.click(modelsLine('Card')!);
    await r.choose(r.pickersIn(bloc('Card'))[0]!, 'Opus', 'Anthropic');
    await r.select(menu('Card'), 'new-mission');
    assert.equal(modelsLine('Card')!.textContent, 'Model: the usual one');
    await r.click(modelsLine('Card')!);
    const panel = bloc('Card').querySelector<HTMLElement>('[data-testid="bloc-models-panel"]')!;
    assert.deepEqual(Array.from(panel.querySelectorAll('[data-bloc-row]')).map((row) => row.getAttribute('data-bloc-row')), ['mission']);
    assert.equal(r.pickersIn(panel).length, 1);
    await r.choose(r.pickersIn(panel)[0]!, 'GPT-5.5');
    await r.launch();
    assert.deepEqual(r.answers[0]!.blocs!.Card, { kind: 'new-mission' });
    assert.deepEqual(r.answers[0]!.groups, { Card: { mission: { backend: 'codex', model: 'gpt-5.5' } } });
  } finally { await r.unmount(); }
});

test('a bloc coded in this mission has no models line; with no bloc on the Kanban the branch is not asked', async () => {
  const r = await mount(landed(PR_LANDING));
  try {
    assert.ok(branchSection());
    await r.select(menu('A'), 'here');
    assert.ok(!modelsLine('A'));
    assert.equal(branchSection(), null);
    await r.launch();
    assert.deepEqual(r.answers[0], { mode: 'sequential-here', roles: {}, blocs: { A: { kind: 'here' } }, note: undefined });
  } finally { await r.unmount(); }
});

test('a bloc points to a subscription account by its instance id; an account to sign in again is listed but not pickable', async () => {
  const r = await mount({ kind: 'series_plan', chantier: 'Job', volets: [{ title: 'A' }] });
  try {
    await r.click(modelsLine('A')!);
    const [codeMain, codeFallback] = r.pickersIn(bloc('A'));
    await r.choose(codeMain!, 'Opus', 'Anthropic · KRZDIGITAL');
    assert.equal(codeMain!.querySelector('span[title]')!.getAttribute('title'), 'Anthropic · KRZDIGITAL / Opus');
    await r.openMenu(codeFallback!);
    const personal = r.rail().find((b) => b.getAttribute('aria-label') === 'Anthropic · Perso')!;
    assert.ok(personal, 'the account to sign in again stays on the rail');
    await r.click(personal);
    assert.deepEqual(r.options().slice(1).map((o) => [r.optionLabel(o), o.disabled]), [['Opus', true]]);
    await r.closeMenu();
    await r.launch();
    assert.deepEqual(r.answers[0]!.groups, { A: { code: { backend: 'claude@krz', model: 'opus' } } });
  } finally { await r.unmount(); }
});

test('once the daemon took it, the card is the receipt: what left and where, what stays in discussion; not editable', async () => {
  const r = await mount(planned);
  try {
    await r.type(bloc('Order').querySelector<HTMLInputElement>('[data-testid="bloc-note"]')!, 'Tomorrow');
    await r.launch();
    const answer = r.answers[0]!;
    // Refused by the daemon (no receipt): the card stays the plan, never a receipt of tasks that did not leave.
    await r.settle(null);
    assert.ok(!document.querySelector('[data-testid="plan-receipt"]'));
    assert.equal(blocCards().length, 3);
    // Taken: the event carries the receipt the daemon kept.
    const receipt = planReceiptOf({
      behavior: 'allow',
      updatedInput: {
        plan: answer,
        receipt: {
          round: 1, earlier_tasks: 0,
          blocs: [
            { bloc: 'Card', volets: ['Bloc card', 'Pipeline list'], destination: answer.blocs!.Card },
            { bloc: 'Engine', volets: ['Per-bloc pipeline'], destination: answer.blocs!.Engine },
            { bloc: 'Order', volets: ['Order in a bloc'], destination: answer.blocs!.Order, missing: 'Nobody looked at the engine yet.' },
          ],
        },
      },
    });
    await r.settle(receipt);
    assert.equal(blocCards().length, 0);
    assert.equal(launchButtons().length, 0);
    const view = document.querySelector('[data-testid="plan-receipt"]')!;
    const line = (name: string) => view.querySelector(`[data-receipt-bloc="${name}"]`)!.textContent;
    assert.match(view.textContent!, /^Launched this round/);
    assert.equal(line('Card'), 'Card2 tasks → Code, review, merge, docOn the Kanban');
    assert.match(line('Engine')!, /^Engine1 task → .*On the Kanban$/);
    assert.match(view.textContent!, /Still under discussion/);
    assert.equal(line('Order'), 'OrderTomorrow');
  } finally { await r.unmount(); }
});

test('an answered card shows the receipt the daemon kept, round included, after a reload', async () => {
  const receipt: PlanReceipt = {
    round: 2, earlierTasks: 3,
    blocs: [
      { bloc: 'Card', parts: 2, destination: { kind: 'new-mission' }, changed: 1 },
      { bloc: 'Order', parts: 1, destination: { kind: 'wait' }, missing: 'Nobody looked at the engine yet.', changed: 0 },
    ],
  };
  const r = await mount(planned, { pending: false, receipt });
  try {
    assert.equal(document.querySelector('[data-testid="plan-round"]')!.textContent, 'Round 2 · 3 tasks already launched in earlier rounds');
    const receiptView = document.querySelector('[data-testid="plan-receipt"]')!;
    assert.equal(receiptView.querySelector('[data-receipt-bloc="Card"]')!.textContent, 'Card2 tasks → In a new mission · 1 model changedNew mission');
    assert.equal(receiptView.querySelector('[data-receipt-bloc="Order"]')!.textContent, 'OrderNobody looked at the engine yet.');
  } finally { await r.unmount(); }
});

test('a later round says so above the blocs; the first one does not', async () => {
  const r = await mount({ ...planned, round: { number: 3, earlier_tasks: 1 } });
  try {
    assert.equal(document.querySelector('[data-testid="plan-round"]')!.textContent, 'Round 3 · 1 task already launched in earlier rounds');
  } finally { await r.unmount(); }
  const first = await mount(planned);
  try { assert.ok(!document.querySelector('[data-testid="plan-round"]')); } finally { await first.unmount(); }
});

/** A `Storage` that outlives one jsdom window: the tab's sessionStorage across a reload. */
function tabStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() { return map.size; },
    key: (i: number) => Array.from(map.keys())[i] ?? null,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => { map.set(k, v); },
    removeItem: (k: string) => { map.delete(k); },
    clear: () => { map.clear(); },
  };
}

test('TODO #515: a reload of a pending plan card gives back the destinations, the models, the held notes and the note', async () => {
  const storage = tabStorage();
  const long = 'Merge volet 2 before volet 3.\nKeep the migration out of tonight.';
  let r = await mount(planned, { missionId: 'm1', storage });
  try {
    await r.select(menu('Engine'), 'full');
    await r.click(modelsLine('Engine')!);
    await r.choose(r.pickersIn(bloc('Engine'))[0]!, 'GPT-5.5');
    await r.type(bloc('Order').querySelector<HTMLInputElement>('[data-testid="bloc-note"]')!, 'later');
    await r.type(document.querySelector('textarea')!, long);
  } finally { await r.unmount(); }

  r = await mount(planned, { missionId: 'm1', storage });
  try {
    assert.equal(menu('Engine').value, 'full');
    assert.equal(modelsLine('Engine')!.textContent, 'Models: 1 changed for this bloc');
    assert.equal(bloc('Order').querySelector<HTMLInputElement>('[data-testid="bloc-note"]')!.value, 'later');
    assert.equal(document.querySelector('textarea')!.value, long);
    await r.launch();
    assert.deepEqual(r.answers[0], {
      mode: 'kanban-full',
      roles: {},
      blocs: { Card: { kind: 'pipeline', pipeline: 'full' }, Engine: { kind: 'pipeline', pipeline: 'full' }, Order: { kind: 'wait', note: 'later' } },
      groups: { Engine: { code: { backend: 'codex', model: 'gpt-5.5' } } },
      note: long,
    });
  } finally { await r.unmount(); }

  // Sent: the next card of the same plan starts fresh.
  r = await mount(planned, { missionId: 'm1', storage });
  try {
    assert.equal(menu('Engine').value, 'code-self');
    assert.equal(document.querySelector('textarea')!.value, '');
  } finally { await r.unmount(); }
});

test('TODO #515: a plan the daemon did not receive keeps its draft; another mission or another plan starts empty', async () => {
  const storage = tabStorage();
  let r = await mount(planned, { missionId: 'm1', storage, delivered: false });
  try {
    await r.type(document.querySelector('textarea')!, 'keep me');
    await r.launch();
  } finally { await r.unmount(); }

  r = await mount(planned, { missionId: 'm1', storage });
  try { assert.equal(document.querySelector('textarea')!.value, 'keep me'); } finally { await r.unmount(); }
  r = await mount(planned, { missionId: 'm2', storage });
  try { assert.equal(document.querySelector('textarea')!.value, ''); } finally { await r.unmount(); }
  r = await mount({ ...planned, chantier: 'Another job' }, { missionId: 'm1', storage });
  try { assert.equal(document.querySelector('textarea')!.value, ''); } finally { await r.unmount(); }
});

/* The branch field: below the blocs when one goes to the Kanban; a new branch or an existing one, and where it ends up. */
const landed = (landing: NonNullable<SeriesPlanFormPayload['landing']>): SeriesPlanFormPayload => ({
  kind: 'series_plan', chantier: 'Branch job', volets: [{ title: 'A' }], landing,
});
const LANDING = { project: 'acme', prefix: 'feat/', branch: 'feat/branch-job', base_ref: 'origin/main', continues: false };
const BRANCHES = [
  { name: 'feat/kanban-pr-landing', committed_at: 3 },
  { name: 'main', committed_at: 2 },
  { name: 'fix/old', committed_at: 1 },
];
const PR_LANDING = { ...LANDING, mode: 'pr' as const, target: 'main', kind: 'new' as const, finish: 'merge' as const, branches: BRANCHES };
const LOCAL_LANDING = { ...PR_LANDING, mode: 'local' as const, base_ref: 'main' };
const branchSection = () => document.querySelector<HTMLElement>('[data-testid="plan-branch"]');
const branchHeader = () => branchSection()!.querySelector('button')!;
const branchInput = () => branchSection()!.querySelector<HTMLInputElement>('[data-testid="plan-branch-input"]')!;
const segment = (group: 'plan-branch-kind' | 'plan-finish', value: string) =>
  branchSection()!.querySelector<HTMLButtonElement>(`[data-testid="${group}"] button[data-value="${value}"]`)!;
const listed = () => Array.from(branchSection()!.querySelectorAll<HTMLButtonElement>('[data-testid="plan-branch-list"] [role="option"]'));
const summary = () => `${branchSection()!.querySelector('[data-testid="plan-branch-summary"]')!.textContent} ${branchSection()!.querySelector('[data-testid="plan-finish-summary"]')!.textContent}`;

async function typeTopic(r: Awaited<ReturnType<typeof mount>>, value: string, input: HTMLInputElement = branchInput()) {
  await r.type(input, value);
}

test('a job without a project shows no branch field and sends no branch', async () => {
  const r = await mount({ kind: 'series_plan', chantier: 'Job', volets: [{ title: 'A' }] });
  try {
    assert.equal(branchSection(), null);
    await r.launch();
    assert.equal('branch' in r.answers[0]!, false);
    assert.equal('finish' in r.answers[0]!, false);
  } finally { await r.unmount(); }
});

test('the branch and the finish sit below the blocs', async () => {
  const r = await mount(landed(LOCAL_LANDING));
  try {
    const blocs = document.querySelector('[data-testid="plan-blocs"]')!;
    assert.ok(blocs.compareDocumentPosition(branchSection()!) & r.window.Node.DOCUMENT_POSITION_FOLLOWING);
  } finally { await r.unmount(); }
});

test('a project that merges locally gets the field too: a new branch merged into its target by default', async () => {
  const r = await mount(landed(LOCAL_LANDING));
  try {
    assert.equal(branchHeader().getAttribute('aria-expanded'), 'false');
    assert.equal(summary(), 'feat/branch-job · merged into main');
    await r.click(branchHeader());
    assert.equal(segment('plan-branch-kind', 'new').getAttribute('aria-pressed'), 'true');
    assert.equal(branchSection()!.querySelector('[data-testid="plan-branch-prefix"]')!.textContent, 'feat/');
    assert.equal(segment('plan-finish', 'merge').textContent, 'Merge into main');
    assert.equal(segment('plan-finish', 'merge').getAttribute('aria-pressed'), 'true');
    assert.ok(!branchSection()!.querySelector('[data-testid="plan-resolves-issues"]'), 'no pull request, no issues to close');
    await r.launch();
    assert.deepEqual(r.answers[0]!.branch, { kind: 'new', name: 'feat/branch-job' });
    assert.equal(r.answers[0]!.finish, 'merge');
    assert.equal('resolves_issues' in r.answers[0]!, false);
  } finally { await r.unmount(); }
});

test('a pull request project folds the branch under Advanced, prefix shown, and sends the full name', async () => {
  branchChecks.length = 0;
  const r = await mount(landed(PR_LANDING));
  try {
    assert.match(branchHeader().textContent!, /^Advanced.*feat\/branch-job.*· PR to main$/);
    await r.click(branchHeader());
    assert.equal(branchInput().value, 'branch-job');
    assert.equal(segment('plan-finish', 'merge').textContent, 'Open a PR to main');
    await r.launch();
    assert.deepEqual(r.answers[0]!.branch, { kind: 'new', name: 'feat/branch-job' });
    assert.equal(r.answers[0]!.finish, 'merge');
    assert.deepEqual(branchChecks, [], 'the proposal judged at opening is not checked again');
  } finally { await r.unmount(); }
});

test('a payload without mode nor target reads as the pull request project it was', async () => {
  const r = await mount(landed(LANDING));
  try {
    assert.equal(summary(), 'feat/branch-job · PR to main');
    await r.click(branchHeader());
    assert.ok(branchSection()!.querySelector('[data-testid="plan-resolves-issues"]'));
  } finally { await r.unmount(); }
});

test('a typed name goes to the daemon: its refusal shows under the field and blocks the launch; its numbering is shown', async () => {
  branchChecks.length = 0;
  branchRoute = (branch) => (branch.includes('timon')
    ? Response.json({ error: 'reserved', code: 'plan_branch_refused', params: { detail: 'reserved for Timon' }, ok: false, refusal: 'reserved for Timon' }, { status: 400 })
    : Response.json({ ok: true, branch: `${branch}-2` }));
  const r = await mount(landed(PR_LANDING));
  try {
    await r.click(branchHeader());
    await typeTopic(r, 'timon-thing');
    await r.until(() => branchSection()!.querySelector('[data-testid="plan-branch-error"]') !== null, 'the refusal to show');
    assert.match(branchSection()!.querySelector('[data-testid="plan-branch-error"]')!.textContent!, /reserved for Timon/);
    assert.equal(branchInput().getAttribute('aria-invalid'), 'true');
    assert.equal(launchButton().disabled, true);
    assert.deepEqual(branchChecks.map((c) => [c.branch, c.kind]), [['feat/timon-thing', 'new']]);
    await typeTopic(r, 'taken');
    await r.until(() => /Created as feat\/taken-2/.test(branchSection()!.textContent!), 'the numbered name to show');
    assert.equal(launchButton().disabled, false);
    await r.launch();
    assert.deepEqual(r.answers[0]!.branch, { kind: 'new', name: 'feat/taken' });
  } finally { await r.unmount(); }
});

test('an empty name or a refused proposal opens the field with its error', async () => {
  const r = await mount(landed({ ...PR_LANDING, branch: 'feat/fix-bfd1c111de16', refusal: 'it carries an id' }));
  try {
    assert.equal(branchHeader().getAttribute('aria-expanded'), 'true');
    assert.match(branchSection()!.querySelector('[data-testid="plan-branch-error"]')!.textContent!, /it carries an id/);
    assert.equal(launchButton().disabled, true);
  } finally { await r.unmount(); }
  const unnamed = await mount(landed({ ...PR_LANDING, branch: 'feat/<topic>' }));
  try {
    assert.equal(branchInput().value, '');
    assert.match(branchSection()!.querySelector('[data-testid="plan-branch-error"]')!.textContent!, /Name the branch/);
  } finally { await unnamed.unmount(); }
});

test('"Existing" lists the repository\'s branches but the target, checks the pick and sends it as it is', async () => {
  for (const landing of [LOCAL_LANDING, PR_LANDING]) {
    branchChecks.length = 0;
    branchRoute = (branch, kind) => (branch === 'fix/old'
      ? Response.json({ error: 'landed', code: 'plan_branch_refused', params: { detail: 'fix/old already landed in main' } }, { status: 400 })
      : Response.json({ ok: true, branch, kind }));
    const r = await mount(landed(landing));
    try {
      await r.click(branchHeader());
      await r.click(segment('plan-branch-kind', 'existing'));
      assert.deepEqual(listed().map((o) => o.textContent), ['feat/kanban-pr-landing', 'fix/old'], 'newest first, never the target');
      assert.match(branchSection()!.querySelector('[data-testid="plan-branch-error"]')!.textContent!, /Pick the branch/);
      assert.equal(launchButton().disabled, true, 'nothing picked yet');
      await r.click(listed()[1]!);
      await r.until(() => branchSection()!.querySelector('[data-testid="plan-branch-error"]')?.textContent?.includes('already landed') === true, 'the refusal to show');
      assert.equal(launchButton().disabled, true);
      await r.click(listed()[0]!);
      await r.until(() => !launchButton().disabled, 'the pick to be accepted');
      assert.deepEqual(branchChecks.map((c) => [c.branch, c.kind]), [['fix/old', 'existing'], ['feat/kanban-pr-landing', 'existing']]);
      await r.launch();
      assert.deepEqual(r.answers[0]!.branch, { kind: 'existing', name: 'feat/kanban-pr-landing' });
    } finally { await r.unmount(); }
  }
});

test('a long branch list gets a search field; an empty one says so', async () => {
  const many = Array.from({ length: 12 }, (_, i) => ({ name: `feat/topic-${i}`, committed_at: 100 - i }));
  const r = await mount(landed({ ...LOCAL_LANDING, branches: [...many, { name: 'fix/needle', committed_at: 1 }] }));
  try {
    await r.click(branchHeader());
    await r.click(segment('plan-branch-kind', 'existing'));
    assert.equal(listed().length, 13);
    const search = branchSection()!.querySelector<HTMLInputElement>('[data-testid="plan-branch-search"]')!;
    await typeTopic(r, 'NEED', search);
    assert.deepEqual(listed().map((o) => o.textContent), ['fix/needle']);
    await typeTopic(r, 'nothing-like-it', search);
    assert.equal(listed().length, 0);
    assert.match(branchSection()!.textContent!, /No branch matches/);
  } finally { await r.unmount(); }
  const none = await mount(landed({ ...LOCAL_LANDING, branches: [{ name: 'main', committed_at: 1 }] }));
  try {
    await none.click(branchHeader());
    await none.click(segment('plan-branch-kind', 'existing'));
    assert.match(branchSection()!.querySelector('[data-testid="plan-branch-none"]')!.textContent!, /no other branch/);
    assert.equal(launchButton().disabled, true);
  } finally { await none.unmount(); }
});

test('"Keep on the branch" is sent, said in the summary, and drops the issues box', async () => {
  for (const [landing, merged] of [[LOCAL_LANDING, 'merged into main'], [PR_LANDING, 'PR to main']] as const) {
    const r = await mount(landed(landing));
    try {
      await r.click(branchHeader());
      assert.equal(summary(), `feat/branch-job · ${merged}`);
      if (landing.mode === 'pr') await r.click(branchSection()!.querySelector<HTMLInputElement>('[data-testid="plan-resolves-issues"]')!);
      await r.click(segment('plan-finish', 'keep'));
      assert.equal(summary(), 'feat/branch-job · kept on the branch');
      assert.ok(!branchSection()!.querySelector('[data-testid="plan-resolves-issues"]'));
      await r.launch();
      assert.equal(r.answers[0]!.finish, 'keep');
      assert.equal('resolves_issues' in r.answers[0]!, false, 'no pull request, nothing to close');
    } finally { await r.unmount(); }
  }
});

test('the branch of the job under way is offered picked, and the person may name another one', async () => {
  for (const landing of [PR_LANDING, LOCAL_LANDING]) {
    branchChecks.length = 0;
    branchRoute = (branch, kind) => (branch.includes('0123abcd')
      ? Response.json({ error: 'id', code: 'plan_branch_refused', params: { detail: 'it carries an id' } }, { status: 400 })
      : Response.json({ ok: true, branch, kind }));
    const r = await mount(landed({ ...landing, branch: 'feat/started', continues: true, finish: 'keep' }));
    try {
      await r.click(branchHeader());
      assert.equal(segment('plan-branch-kind', 'existing').getAttribute('aria-pressed'), 'true');
      assert.equal(listed()[0]!.textContent, 'feat/started');
      assert.equal(listed()[0]!.getAttribute('aria-selected'), 'true');
      assert.match(branchSection()!.querySelector('[data-testid="plan-branch-continues"]')!.textContent!, /carries on/);
      assert.equal(summary(), 'feat/started · kept on the branch', 'the destination the series chose');
      assert.equal(launchButton().disabled, false);
      assert.deepEqual(branchChecks, [], 'the job under way needs no check');

      await r.click(segment('plan-branch-kind', 'new'));
      assert.equal(branchInput().value, '');
      assert.equal(launchButton().disabled, true, 'a new branch needs a name');
      await typeTopic(r, 'fix-0123abcd');
      await r.until(() => branchSection()!.querySelector('[data-testid="plan-branch-error"]')?.textContent?.includes('carries an id') === true, 'the refusal to show');
      assert.equal(launchButton().disabled, true);
      await typeTopic(r, 'release-automation');
      await r.until(() => !launchButton().disabled, 'the new name to be accepted');
      await r.click(segment('plan-finish', 'merge'));
      await r.launch();
      assert.deepEqual(r.answers[0]!.branch, { kind: 'new', name: 'feat/release-automation' });
      assert.equal(r.answers[0]!.finish, 'merge');
    } finally { await r.unmount(); }
  }
});

test('carrying on with the job under way sends its branch back as it is', async () => {
  const r = await mount(landed({ ...LOCAL_LANDING, branch: 'feat/started', continues: true }));
  try {
    await r.launch();
    assert.deepEqual(r.answers[0]!.branch, { kind: 'existing', name: 'feat/started' });
  } finally { await r.unmount(); }
});

test('"Resolves its issues entirely" sits under Advanced, only for a pull request, off by default, and is sent only when ticked', async () => {
  const r = await mount(landed(PR_LANDING));
  try {
    await r.launch();
    assert.equal('resolves_issues' in r.answers[0]!, false, 'untouched, the answer is the previous one');
  } finally { await r.unmount(); }
  const ticked = await mount(landed(PR_LANDING));
  try {
    await ticked.click(branchHeader());
    const box = branchSection()!.querySelector<HTMLInputElement>('[data-testid="plan-resolves-issues"]')!;
    assert.equal(box.checked, false);
    await ticked.click(box);
    await ticked.click(branchHeader());
    assert.equal(branchSection()!.querySelector('[data-testid="plan-resolves-summary"]')?.textContent, 'resolves its issues');
    await ticked.launch();
    assert.equal(ticked.answers[0]!.resolves_issues, true);
  } finally { await ticked.unmount(); }
});

test('the session draft keeps the kind of branch, the pick and the destination', async () => {
  const storage = tabStorage();
  branchRoute = (branch) => Response.json({ ok: true, branch });
  let r = await mount(landed(LOCAL_LANDING), { missionId: 'm1', storage });
  try {
    await r.click(branchHeader());
    await r.click(segment('plan-branch-kind', 'existing'));
    await r.click(listed()[0]!);
    await r.click(segment('plan-finish', 'keep'));
  } finally { await r.unmount(); }

  r = await mount(landed(LOCAL_LANDING), { missionId: 'm1', storage });
  try {
    assert.equal(summary(), 'feat/kanban-pr-landing · kept on the branch');
    await r.until(() => !launchButton().disabled, 'the restored pick to be checked again');
    await r.launch();
    assert.deepEqual(r.answers[0]!.branch, { kind: 'existing', name: 'feat/kanban-pr-landing' });
    assert.equal(r.answers[0]!.finish, 'keep');
  } finally { await r.unmount(); }
});

/* ── Pipelines: the account's own, one that cannot run here, and the list's state ── */

const step = (s: Record<string, unknown>) => ({
  instructions: '', output: {}, proof: [], on: {}, maxIterations: 3, terminal: false, scope: 'part', createdBy: 'daemon', ...s,
});
/** Built-ins as the daemon lists them, then pipelines of the person's own. */
const LISTED = [
  { id: 'full', name: 'Code, review, merge, doc', version: 1, builtin: true, owner_user_id: null, created_at: null, updated_at: null, steps: [
    step({ id: 'code', kind: 'code', role: 'code', on: { pass: 'review' } }),
    step({ id: 'review', kind: 'review', role: 'review', on: { pass: 'merge', fail: 'code' } }),
    step({ id: 'merge', kind: 'merge', role: 'merge', on: { pass: 'doc' }, terminal: true }),
    step({ id: 'doc', kind: 'doc', role: 'doc' }),
  ] },
  { id: 'ui-flow', name: 'UI change', version: 2, builtin: false, owner_user_id: 'u1', created_at: 1, updated_at: 2, steps: [
    step({ id: 'code', kind: 'code', role: 'code', on: { pass: 'review' } }),
    step({ id: 'review', kind: 'review', role: 'review', on: { fail: 'code' }, maxIterations: 2, terminal: true, backend: 'claude', model: 'opus' }),
  ] },
  { id: 'write', name: 'Writing, read by a person', version: 1, builtin: false, owner_user_id: 'u1', created_at: 1, updated_at: 2, steps: [
    step({ id: 'draft', kind: 'doc', role: 'doc', on: { pass: 'read' } }),
    step({ id: 'read', kind: 'human', terminal: true }),
  ] },
  { id: 'to-forge', name: 'To the forge', version: 1, builtin: false, owner_user_id: 'u1', created_at: 1, updated_at: 2, steps: [
    step({ id: 'code', kind: 'code', role: 'code', terminal: true }),
    step({ id: 'pr', kind: 'open_pr', role: 'merge', scope: 'job', createdBy: 'pilot' }),
  ] },
];

async function withPipelines<T>(run: () => Promise<T>, listed: readonly unknown[] = LISTED): Promise<T> {
  pipelinesRoute = () => Response.json({ pipelines: listed });
  try { return await run(); } finally { pipelinesRoute = () => Response.json({ pipelines: [] }); }
}

/** The list fails its first read, then answers `listed`. */
async function withFailingList<T>(run: () => Promise<T>, listed: readonly unknown[]): Promise<T> {
  let reads = 0;
  pipelinesRoute = () => {
    reads += 1;
    return reads === 1 ? Response.json({ error: 'internal' }, { status: 500 }) : Response.json({ pipelines: listed });
  };
  try { return await run(); } finally { pipelinesRoute = () => Response.json({ pipelines: [] }); }
}

const optionOf = (name: string, id: string) => menu(name).querySelector<HTMLOptionElement>(`option[value="${id}"]`);

test('the account\'s pipelines join the menu; one picked sends it, and its step roles make the model rows', async () => {
  await withPipelines(async () => {
    const r = await mount({ kind: 'series_plan', chantier: 'Job', volets: [{ title: 'A' }] });
    try {
      await r.until(() => optionOf('A', 'ui-flow') !== null, 'the account\'s pipelines to be listed');
      assert.equal(optionOf('A', 'ui-flow')!.textContent, 'UI change');
      await r.select(menu('A'), 'ui-flow');
      await r.click(modelsLine('A')!);
      const panel = bloc('A').querySelector<HTMLElement>('[data-testid="bloc-models-panel"]')!;
      assert.deepEqual(Array.from(panel.querySelectorAll('[data-bloc-row]')).map((row) => row.getAttribute('data-bloc-row')), ['code', 'review']);
      // The review step sets its own model: the cell says it comes from the pipeline.
      assert.match(r.pickersIn(panel)[2]!.textContent!, /Opus/);
      await r.launch();
      assert.deepEqual(r.answers[0]!.blocs, { A: { kind: 'pipeline', pipeline: 'ui-flow' } });
    } finally { await r.unmount(); }
  });
});

test('a step run by a person shows that instead of a model', async () => {
  await withPipelines(async () => {
    const r = await mount({ kind: 'series_plan', chantier: 'Job', volets: [{ title: 'A' }], blocs: { A: { destination: 'write' } } });
    try {
      await r.until(() => optionOf('A', 'write') !== null, 'the account\'s pipelines to be listed');
      await r.click(modelsLine('A')!);
      const panel = bloc('A').querySelector<HTMLElement>('[data-testid="bloc-models-panel"]')!;
      assert.deepEqual(Array.from(panel.querySelectorAll('[data-bloc-row]')).map((row) => row.getAttribute('data-bloc-row')), ['doc']);
      assert.equal(panel.querySelector('[data-bloc-person]')!.textContent, 'Person\'s steprun by a person');
    } finally { await r.unmount(); }
  });
});

test('a pipeline no agent of the project can run is disabled with its reason; a bloc proposed on it falls back to full, said', async () => {
  await withPipelines(async () => {
    const form: SeriesPlanFormPayload = {
      kind: 'series_plan', chantier: 'Job', volets: [{ title: 'A' }], blocs: { A: { destination: 'ui-flow' } },
      pipeline_availability: { 'ui-flow': { step: 'review', kind: 'review', reason: 'agent_elsewhere', agent: 'globex.tester' } },
    };
    const r = await mount(form);
    try {
      await r.until(() => optionOf('A', 'ui-flow') !== null, 'the account\'s pipelines to be listed');
      assert.equal(optionOf('A', 'ui-flow')!.disabled, true);
      assert.equal(optionOf('A', 'ui-flow')!.textContent,
        'UI change — Not available in this project: globex.tester, who runs the review step, is not in this project');
      assert.equal(menu('A').value, 'full');
      assert.match(bloc('A').querySelector('[data-testid="bloc-pipeline-missing"]')!.textContent!,
        /The pipeline “ui-flow” cannot run in this project/);
      await r.launch();
      assert.deepEqual(r.answers[0]!.blocs, { A: { kind: 'pipeline', pipeline: 'full' } });
    } finally { await r.unmount(); }
  });
});

test('a list that could not be read keeps the proposed pipeline, holds the launch, and a retry settles it', async () => {
  await withFailingList(async () => {
    const r = await mount({ kind: 'series_plan', chantier: 'Job', volets: [{ title: 'A' }], blocs: { A: { destination: 'ui-flow' } } });
    const failed = () => document.querySelector<HTMLElement>('[data-testid="plan-pipelines-failed"]');
    try {
      await r.until(() => failed() !== null, 'the failed list to be said');
      assert.match(failed()!.textContent!, /“ui-flow” stays selected: Launch waits/);
      assert.equal(menu('A').value, 'ui-flow');
      assert.equal(launchButton().disabled, true);
      await r.click(document.querySelector<HTMLButtonElement>('[data-testid="plan-pipelines-retry"]')!);
      await r.until(() => failed() === null && !launchButton().disabled, 'the list to be read again');
      await r.launch();
      assert.deepEqual(r.answers[0]!.blocs, { A: { kind: 'pipeline', pipeline: 'ui-flow' } });
    } finally { await r.unmount(); }
  }, LISTED);
});

test('a bloc on a pipeline that opens a pull request shows the landing of a project that merges locally as a pull request', async () => {
  await withPipelines(async () => {
    const r = await mount(landed({ ...LOCAL_LANDING, pull_request: { base_ref: 'origin/main' } }));
    try {
      await r.until(() => optionOf('A', 'to-forge') !== null, 'the account\'s pipelines to be listed');
      assert.equal(summary(), 'feat/branch-job · merged into main', 'the project\'s own landing first');
      await r.select(menu('A'), 'to-forge');
      assert.equal(summary(), 'feat/branch-job · PR to main');
      assert.match(document.querySelector('[data-testid="plan-pipeline-pr"]')!.textContent!, /lands this job through a pull request into main/);
      await r.launch();
      assert.deepEqual(r.answers[0]!.blocs, { A: { kind: 'pipeline', pipeline: 'to-forge' } });
    } finally { await r.unmount(); }
  });
});

test('a project that cannot open the pull request its pipeline asks for says why and holds the launch', async () => {
  await withPipelines(async () => {
    const r = await mount(landed({ ...LOCAL_LANDING, pull_request: { base_ref: 'origin/main', refusal: 'no GitHub account' } }));
    try {
      await r.until(() => optionOf('A', 'to-forge') !== null, 'the account\'s pipelines to be listed');
      await r.select(menu('A'), 'to-forge');
      assert.match(document.querySelector('[data-testid="plan-pipeline-pr"] [role="alert"]')!.textContent!, /This project cannot open it yet: no GitHub account/);
      assert.equal(launchButton().disabled, true);
      await r.select(menu('A'), 'full');
      assert.equal(launchButton().disabled, false);
    } finally { await r.unmount(); }
  });
});
