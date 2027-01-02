import assert from 'node:assert/strict';
import test from 'node:test';
import { act, createElement as h, useState } from 'react';
import { createPortal } from 'react-dom';
import { mount, type Mounted } from '../test-support';
import { AgentWheel, type AgentWheelProps, type WheelProject } from './agent-wheel';

const tim = (name: string, state: 'idle' | 'working' | 'waiting' | 'done' = 'idle', detail?: string) => ({ name, state, detail });
const PROJECTS: WheelProject[] = [
  { id: 'atlas', name: 'Atlas', color: '#3b82f6', agents: [tim('Sable', 'waiting', 'Which photo?'), tim('Maple', 'working'), tim('Indigo')] },
  { id: 'nova', name: 'Nova', agents: [tim('Moss', 'done'), tim('Plum')] },
  { id: 'void', name: 'Void', agents: [] },
];
const wait = (ms: number) => act(() => new Promise((done) => { setTimeout(done, ms); }));

async function wheel(props: Partial<AgentWheelProps> = {}) {
  const calls: string[] = [];
  const element = (more: Partial<AgentWheelProps> = {}) => h(AgentWheel, {
    agents: [...PROJECTS[0]!.agents], projects: PROJECTS,
    onChoose: (agent) => calls.push(agent.name), onShowAll: () => calls.push('search'), onNew: (project) => calls.push(`new in ${project}`),
    ...props, ...more,
  });
  const page = await mount(element());
  const { document } = page;
  /** Where the finger is, jsdom having no layout. */
  let under: Element | null = null;
  document.elementFromPoint = () => under;
  const fab = () => page.get('button[aria-haspopup="dialog"]');
  const pointer = (type: string, target: Element, at: { x?: number; y?: number; over?: Element | null; pointerType?: string } = {}) => act(async () => {
    under = at.over ?? null;
    const { PointerEvent } = document.defaultView! as unknown as { PointerEvent: typeof globalThis.PointerEvent };
    target.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 1, button: 0, clientX: at.x ?? 0, clientY: at.y ?? 0, pointerType: at.pointerType ?? 'touch' }));
  });
  /** The click the browser makes once the finger is up. */
  const echo = (target: Element) => act(async () => { target.dispatchEvent(new (document.defaultView as unknown as { MouseEvent: typeof MouseEvent }).MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 })); });
  const open = () => document.querySelector('[data-kit-wheel]:not([inert]) [role="dialog"]') !== null;
  const names = () => Array.from(document.querySelectorAll('[role="listbox"] > :not([aria-hidden]) [role="option"]')).map((el) => el.getAttribute('title'));
  const on = (selector: string) => page.get(selector);
  const project = () => page.get('[role="tab"][aria-selected="true"]').getAttribute('aria-label');
  const aimed = () => {
    const id = page.get('[role="listbox"]').getAttribute('aria-activedescendant');
    return id && document.getElementById(id)?.getAttribute('title');
  };
  return { ...page, calls, element, fab, pointer, echo, open, names, on, project, aimed };
}
const tab = (page: Mounted, name: string) => page.get(`[role="tab"][aria-label="${name}"]`);

test('everything by keyboard: open, go through the TIMs and the projects, choose, and get the focus back', async () => {
  const page = await wheel();
  page.fab().focus();
  await page.click(page.fab());
  assert.ok(page.document.activeElement === page.get('[role="listbox"]'));
  assert.equal(page.fab().getAttribute('aria-expanded'), 'true');
  assert.equal(page.aimed(), 'Sable', 'the first TIM');
  assert.match(page.get('[role="option"]').getAttribute('aria-label')!, /^Sable, Waiting/);
  await page.key('ArrowDown');
  assert.equal(page.aimed(), 'Maple');
  await page.key('i');
  assert.equal(page.aimed(), 'Indigo', 'a letter goes to a name');
  await page.key('ArrowDown');
  assert.equal(page.aimed(), 'Sable', 'round again');
  // Away from the right hand is the next project.
  await page.key('ArrowLeft');
  assert.equal(page.project(), 'Nova');
  assert.deepEqual(page.names(), ['Moss', 'Plum']);
  assert.equal(page.get('[aria-live="polite"]').textContent, 'Nova, 2 TIMs');
  assert.ok(page.document.activeElement === page.get('[role="listbox"]'), 'the focus stays');
  await page.key('ArrowDown');
  await page.key('Enter');
  assert.deepEqual(page.calls, ['Moss']);
  assert.equal(page.open(), false);
  assert.ok(page.document.activeElement === page.fab());
  await page.unmount();
});

test('the left hand mirrors the arrows; Tab stays in the wheel; Escape and the cross close it', async () => {
  const page = await wheel({ variant: 'left-handed' });
  page.fab().focus();
  await page.click(page.fab());
  await page.key('ArrowRight');
  assert.equal(page.project(), 'Nova');
  const seen = new Set<string | null>();
  for (let step = 0; step < 5; step += 1) {
    await page.key('Tab');
    const el = page.document.activeElement!;
    assert.ok(page.get('[role="dialog"]').contains(el));
    seen.add(el.getAttribute('aria-label'));
  }
  assert.deepEqual([...seen].sort(), ['Close', 'New TIM', 'Nova', 'Find a TIM'].sort(), 'and the list, named after its project');
  await page.key('Escape');
  assert.equal(page.open(), false);
  assert.ok(page.document.activeElement === page.fab());
  await page.click(page.fab());
  await page.click(page.get('[data-kit-wheel] button[aria-label="Close"]'));
  assert.equal(page.open(), false);
  assert.deepEqual(page.calls, []);
  await page.unmount();
});

test('the two satellites, the scrim, and a project without a TIM', async () => {
  const page = await wheel({ project: 'void' });
  await page.click(page.fab());
  assert.equal(page.project(), 'Void');
  assert.deepEqual(page.names(), []);
  assert.match(page.get('[role="dialog"]').textContent!, /No TIM here yet/);
  await page.key('ArrowDown');
  await page.key('Enter');
  assert.equal(page.open(), true, 'nobody to choose');
  await page.click(page.on('[data-wheel-aim="new"]'));
  await page.click(page.fab());
  await page.key('/');
  assert.deepEqual(page.calls, ['new in void', 'search']);
  await page.click(page.fab());
  await page.click(page.on('[data-kit-wheel] > [aria-hidden="true"]'));
  assert.equal(page.open(), false);
  await page.unmount();
});

test('without a list to open there is no search; a "+" of the page stays, and so does what it opens', async () => {
  const typed: string[] = [];
  const Add = () => {
    const [on, setOn] = useState(false);
    return h('span', null, h('button', { id: 'add', onClick: () => setOn(true) }, '+'),
      on && createPortal(h('input', { id: 'find', onKeyDown: (event: { key: string }) => { typed.push(event.key); } }), document.body));
  };
  const page = await wheel({ onShowAll: undefined, onNew: undefined, add: h(Add), agents: PROJECTS[0]!.agents });
  await page.click(page.fab());
  assert.equal(page.document.querySelectorAll('[data-wheel-aim="search"], [data-wheel-aim="new"]').length, 0);
  await page.key('/');
  assert.equal(page.open(), true, 'no search to go to');
  await page.click(page.on('#add'));
  const find = page.on('#find');
  find.focus();
  let kept = false;
  find.addEventListener('keydown', (event) => { queueMicrotask(() => { kept = !event.defaultPrevented; }); });
  await page.key('m');
  await page.key('ArrowLeft');
  assert.deepEqual(typed, ['m', 'ArrowLeft']);
  assert.equal(kept, true, 'its keys are its own');
  assert.equal(page.project(), 'Atlas');
  assert.equal(page.aimed(), 'Sable', 'the letter aimed at nobody');
  await page.click(find);
  assert.equal(page.open(), true);
  await page.unmount();
});

test('the ring opens on its first TIMs, even when the chosen one is further on', async () => {
  const many = Array.from({ length: 9 }, (_, index) => tim(`t${index}`));
  const page = await wheel({ projects: [{ id: 'all', name: 'All', agents: many }], chosen: 't6' });
  const fab = page.fab();
  await page.pointer('pointerdown', fab);
  await page.pointer('pointerup', fab);
  await page.echo(fab);
  await wait(900);
  const shown = many.map(({ name }) => name).filter((name) => page.on(`li:has(> div > [data-phone-agent="${name}"])`).style.opacity === '1');
  assert.deepEqual(shown, ['t0', 't1', 't2', 't3']);
  assert.equal(page.on('[aria-selected="true"][role="option"]').getAttribute('title'), 't6');
  await page.unmount();
});

test('a project taken with the finger changes the TIMs, and those of the last one leave', async () => {
  const page = await wheel();
  await page.click(page.fab());
  await page.click(tab(page, 'Nova'));
  assert.deepEqual(page.names(), ['Moss', 'Plum']);
  assert.equal(page.document.querySelectorAll('[role="listbox"] > [inert]').length, 1, 'the others are on their way out');
  await wait(300);
  assert.equal(page.document.querySelectorAll('[role="listbox"] > [inert]').length, 0);
  await page.click(page.on('[data-phone-agent="Plum"]'));
  assert.deepEqual(page.calls, ['Plum']);
  await page.unmount();
});

test('press, slide to a project, rest on it, lift on a TIM', async () => {
  const page = await wheel();
  const fab = page.fab();
  await page.pointer('pointerdown', fab);
  assert.equal(page.open(), false, 'not as soon as it is pressed');
  await page.pointer('pointermove', fab, { x: 4 });
  assert.equal(page.open(), false, 'nor for a finger that trembles');
  await page.pointer('pointermove', fab, { x: 20 });
  assert.equal(page.open(), true);
  await page.pointer('pointermove', fab, { x: 60, over: tab(page, 'Nova') });
  assert.equal(page.project(), 'Atlas', 'passing over a project does not choose it');
  await wait(200);
  assert.equal(page.project(), 'Nova');
  const plum = page.on('[data-phone-agent="Plum"]');
  await page.pointer('pointermove', fab, { x: 90, over: plum });
  assert.equal(page.aimed(), 'Plum');
  await page.pointer('pointerup', fab, { x: 90, over: plum });
  await page.echo(fab);
  assert.deepEqual(page.calls, ['Plum']);
  assert.equal(page.open(), false, 'the click that follows does not open it again');
  await page.unmount();
});

test('lifting over nothing leaves it open; lifting over a satellite takes it', async () => {
  const page = await wheel();
  const fab = page.fab();
  await page.pointer('pointerdown', fab);
  await page.pointer('pointermove', fab, { x: 30 });
  await page.pointer('pointerup', fab, { x: 30 });
  await page.echo(fab);
  assert.equal(page.open(), true);
  await page.key('Escape');
  await page.pointer('pointerdown', fab);
  await page.pointer('pointermove', fab, { x: 30 });
  await page.pointer('pointerup', fab, { x: 50, over: page.on('[data-wheel-aim="search"]') });
  assert.deepEqual(page.calls, ['search']);
  await page.unmount();
});

test('a tap opens when the finger lifts; a finger that rests first opens nothing, moving or lifting', async () => {
  const page = await wheel();
  const fab = page.fab();
  await page.pointer('pointerdown', fab);
  await wait(480);
  await page.pointer('pointerup', fab);
  await page.echo(fab);
  assert.equal(page.open(), false, 'a long press');
  await page.pointer('pointerdown', fab);
  await wait(480);
  await page.pointer('pointermove', fab, { x: 60 });
  await page.pointer('pointerup', fab, { x: 60 });
  await page.echo(fab);
  assert.equal(page.open(), false, 'a long press, then a slide');
  await page.pointer('pointerdown', fab);
  await page.pointer('pointerup', fab);
  await page.echo(fab);
  assert.equal(page.open(), true, 'a tap');
  assert.equal(page.aimed(), null, 'a finger aims at nobody');
  await page.unmount();
});

test('a mouse that leaves the button fast stays captured, and a press never lifted does not spoil the next one', async () => {
  const page = await wheel();
  const fab = page.fab();
  const captured: number[] = [];
  fab.setPointerCapture = (id) => { captured.push(id); };
  await page.pointer('pointerdown', fab, { pointerType: 'mouse' });
  assert.deepEqual(captured, [1], 'before any move');
  // No pointerup: the next press of the same pointer is a tap like any other, however late.
  await wait(480);
  await page.pointer('pointerdown', fab, { pointerType: 'mouse' });
  await page.pointer('pointerup', fab, { pointerType: 'mouse' });
  await page.echo(fab);
  assert.equal(page.open(), true);
  await page.key('Escape');
  await page.pointer('pointerdown', fab, { pointerType: 'mouse' });
  await page.pointer('lostpointercapture', fab, { pointerType: 'mouse' });
  await page.pointer('pointermove', fab, { x: 20, pointerType: 'mouse' });
  assert.equal(page.open(), false, 'the capture lost, the press is over');
  // The face under a finger hands its capture over to the button.
  await page.pointer('pointerdown', fab.firstElementChild!);
  await page.pointer('lostpointercapture', fab.firstElementChild!);
  await page.pointer('pointermove', fab, { x: 20 });
  assert.equal(page.open(), true, 'the finger still slides');
  await page.unmount();
});

test('the button of the page opens it, a field being written in keeps the focus', async () => {
  const changes: boolean[] = [];
  const page = await wheel({ anchor: null, onOpenChange: (open) => { changes.push(open); } });
  assert.equal(page.document.querySelectorAll('button').length, 0, 'no button of its own');
  const button = page.document.createElement('button');
  const field = page.document.createElement('textarea');
  page.document.body.append(button, field);
  await page.render(page.element({ anchor: button }));
  field.focus();
  await page.pointer('pointerdown', button);
  await page.pointer('pointerup', button);
  await page.echo(button);
  assert.equal(page.open(), true);
  assert.ok(page.document.activeElement === field);
  await page.key('Escape');
  assert.equal(page.open(), false);
  assert.ok(page.document.activeElement === field);
  await page.click(button);
  assert.ok(page.document.activeElement === page.get('[role="listbox"]'), 'from the keyboard, the wheel takes it');
  await page.key('Escape');
  assert.ok(page.document.activeElement === button);
  assert.deepEqual(changes, [true, false, true, false]);
  await page.unmount();
});

test('the page may hold it open, draw the heads and open menus; a menu takes Escape first', async () => {
  const menus: string[] = [];
  const page = await wheel({ open: true, renderHead: (agent) => h('b', null, `head of ${agent.name}`), onMenu: (agent) => { menus.push(agent.name); } });
  assert.equal(page.open(), true);
  assert.match(page.on('[data-phone-agent="Maple"]').textContent!, /head of Maple/);
  await page.key('ArrowDown');
  await page.key('F10', { shiftKey: true });
  assert.deepEqual(menus, ['Sable']);
  const menu = page.document.createElement('div');
  menu.setAttribute('role', 'menu');
  page.document.body.append(menu);
  const asked: boolean[] = [];
  await page.render(page.element({ open: true, onOpenChange: (open) => { asked.push(open); } }));
  await page.key('Escape');
  assert.deepEqual(asked, []);
  menu.remove();
  await page.key('Escape');
  assert.deepEqual(asked, [false], 'it asks, the page decides');
  assert.equal(page.open(), true);
  await page.unmount();
});

test('the page may keep the project on screen, and change it while the wheel is open', async () => {
  const asked: string[] = [];
  const onProject = (project: string) => { asked.push(project); };
  const page = await wheel({ project: 'atlas', onProject });
  await page.click(page.fab());
  await page.click(tab(page, 'Nova'));
  assert.deepEqual(asked, ['nova']);
  assert.equal(page.project(), 'Atlas', 'it asks, the page decides');
  await page.render(page.element({ project: 'nova', onProject }));
  assert.deepEqual(page.names(), ['Moss', 'Plum']);
  await page.unmount();
});

test('without a project, the TIMs alone: no outer ring, no tab, no light', async () => {
  const page = await wheel({ projects: [] });
  const bare = () => {
    assert.equal(page.document.querySelectorAll('[role="tab"], [role="tablist"], [data-wheel-follow]').length, 0);
    assert.deepEqual(page.names(), ['Sable', 'Maple', 'Indigo']);
  };
  await page.click(page.fab());
  bare();
  await page.key('ArrowLeft');
  assert.equal(page.open(), true, 'no project to go to');
  await page.key('ArrowDown');
  await page.key('Enter');
  await page.click(page.fab());
  await page.click(page.on('[data-wheel-aim="new"]'));
  await page.click(page.fab());
  await page.click(page.on('[data-phone-agent="Indigo"]'));
  assert.deepEqual(page.calls, ['Maple', 'new in ', 'Indigo']);
  // The last project goes while the wheel is open.
  await page.render(page.element({ projects: PROJECTS }));
  await page.click(page.fab());
  await page.render(page.element({ projects: [] }));
  bare();
  assert.equal(page.get('[aria-live="polite"]').textContent, '');
  await page.unmount();
});

test('100 TIMs, 40 projects, or none at all', async () => {
  const many = Array.from({ length: 40 }, (_, index) => ({ id: `p${index}`, name: `Project ${index}`, agents: Array.from({ length: index === 0 ? 100 : 1 }, (_, at) => tim(`t${index}-${at}`)) }));
  const page = await wheel({ projects: many });
  await page.click(page.fab());
  const shown = (selector: string) => Array.from(page.document.querySelectorAll<HTMLElement>(selector)).filter((el) => Number(el.style.opacity) > 0.9).length;
  assert.equal(page.names().length, 100);
  assert.equal(shown('[role="tab"]'), 5);
  await page.key('ArrowRight');
  assert.equal(page.project(), 'Project 39', 'the last one, the short way');
  assert.equal(tab(page, 'Project 39').style.opacity, '1', 'and in sight');
  await page.render(page.element({ projects: [], agents: [] }));
  assert.match(page.get('[role="dialog"]').textContent!, /No TIM here yet/);
  await page.unmount();
});

test('the dots of a ring that turns fade in with the rest', async () => {
  const five = [{ id: 'atlas', name: 'Atlas', agents: ['Alex', 'Sable', 'Cannelle', 'Indigo', 'Mousse'].map((name) => tim(name)) }];
  const page = await wheel({ projects: five });
  await page.click(page.fab());
  const dots = page.document.querySelector('[data-kit-wheel] span.rounded-full.size-1')!.parentElement!;
  const classes = dots.className;
  // Before the assert: a wheel left open would fail the next test too.
  await page.unmount();
  assert.match(classes, /motion-safe:fade-in/, 'or they stand alone, before the ring and the faces');
});

test('the rings sweep in from behind the corner; out of it they only fade, or a straight edge would cut them', async () => {
  for (const [variant, side] of [['right-handed', 1], ['left-handed', -1]] as const) {
    const page = await wheel({ variant });
    const { innerWidth: width, innerHeight: height } = page.document.defaultView!;
    const sweeps = async (top: number) => {
      page.fab().getBoundingClientRect = () => ({ left: side === 1 ? width - 64 : 16, top, width: 48, height: 48 }) as DOMRect;
      await page.click(page.fab());
      const turns = Array.from(page.document.querySelectorAll('[data-kit-wheel] svg > defs')).map(({ parentElement: band }) => ({
        from: parseFloat(band!.style.getPropertyValue('--wheel-from')),
        cut: band!.parentElement!.classList.contains('overflow-hidden'),
      }));
      await page.click(page.fab());
      await wait(150);
      return turns;
    };
    const corner = await sweeps(height - 64);
    const moved = await sweeps(height / 2);
    await page.unmount();
    assert.deepEqual(corner, [{ from: 90 * side, cut: true }, { from: -90 * side, cut: true }], variant);
    assert.deepEqual(moved, [{ from: 0, cut: false }, { from: 0, cut: false }], variant);
  }
});

test('wherever a button stands in its corner, the edges that cut its rings are out of the window', async () => {
  for (const variant of ['right-handed', 'left-handed'] as const) {
    const page = await wheel({ variant });
    const { innerWidth: width, innerHeight: height } = page.document.defaultView!;
    // From the foot of the window to the middle of the button: on its own, over the home bar of a phone, with islands too, as high as the corner goes.
    for (const foot of [43, 69, 78, 103]) {
      page.fab().getBoundingClientRect = () => ({ left: variant === 'right-handed' ? width - 68 : 20, top: height - foot - 24, width: 48, height: 48 }) as DOMRect;
      await page.click(page.fab());
      const centre = page.get('[data-kit-wheel] [role="dialog"]').style;
      const frames = Array.from(page.document.querySelectorAll('[data-kit-wheel] svg > defs')).map(({ parentElement: band }) => {
        const { style } = band!.parentElement!;
        const left = parseFloat(centre.left) + parseFloat(style.left);
        return {
          cut: band!.parentElement!.classList.contains('overflow-hidden'),
          foot: parseFloat(centre.top) + parseFloat(style.top) + parseFloat(style.height),
          side: variant === 'right-handed' ? left + parseFloat(style.width) - width : -left,
          // The drawing has the size of its frame, or the rings would be scaled.
          drawn: band!.getAttribute('viewBox') === [style.left, style.top, style.width, style.height].map(parseFloat).join(' '),
        };
      });
      await page.click(page.fab());
      await wait(150);
      assert.equal(frames.length, 2);
      for (const frame of frames) {
        assert.ok(frame.cut && frame.drawn, `${variant}, ${foot} px`);
        assert.ok(frame.foot >= height, `${variant}, ${foot} px: cut ${height - frame.foot} px above the foot`);
        assert.ok(frame.side >= 0, `${variant}, ${foot} px: cut inside the edge`);
      }
    }
    await page.unmount();
  }
});

test('press, wait, then drag: the button goes where it is let go, and nothing opens', async () => {
  const places: unknown[] = [];
  const page = await wheel({ onMove: (place) => { places.push(place); } });
  const fab = page.fab();
  const { innerWidth: width, innerHeight: height } = page.document.defaultView!;
  fab.getBoundingClientRect = () => ({ left: width - 64, top: height - 64, width: 48, height: 48 }) as DOMRect;
  const lifted = () => fab.hasAttribute('data-wheel-lifted');
  await page.pointer('pointerdown', fab);
  await wait(480);
  assert.equal(lifted(), true, 'it says that it can be moved');
  await page.pointer('pointermove', fab, { x: -5 });
  assert.equal(fab.style.translate, '', 'a finger that trembles moves nothing');
  await page.pointer('pointermove', fab, { x: -width + 100, y: -300 });
  assert.equal(fab.style.translate, `${-width + 100}px -300px`, 'under the finger');
  await page.pointer('pointerup', fab, { x: -width + 100, y: -300 });
  await page.echo(fab);
  assert.deepEqual(places, [{ hand: 'left', height: (height - 340) / height }]);
  assert.equal(fab.style.translate, '');
  assert.equal(lifted(), false);
  assert.equal(page.open(), false, 'neither the lift nor its click');
  // The two other gestures are what they were.
  await page.pointer('pointerdown', fab);
  await page.pointer('pointermove', fab, { x: -30 });
  assert.equal(page.open(), true, 'a slide at once opens');
  await page.pointer('pointerup', fab, { x: -30 });
  await page.key('Escape');
  await page.pointer('pointerdown', fab);
  await page.pointer('pointerup', fab);
  await page.echo(fab);
  assert.equal(page.open(), true, 'a tap opens');
  assert.equal(places.length, 1);
  await page.unmount();
});

test('a move the system takes, a long press without one, a button that left: nothing is kept', async () => {
  const places: unknown[] = [];
  const page = await wheel({ onMove: (place) => { places.push(place); } });
  const fab = page.fab();
  for (const end of ['pointercancel', 'lostpointercapture']) {
    await page.pointer('pointerdown', fab);
    await wait(480);
    await page.pointer('pointermove', fab, { x: 60, y: 300 });
    assert.notEqual(fab.style.translate, '');
    await page.pointer(end, fab, { x: 60, y: 300 });
    assert.equal(fab.style.translate, '', `back where it was: ${end}`);
    assert.equal(fab.hasAttribute('data-wheel-lifted'), false);
  }
  await page.pointer('pointerdown', fab);
  await wait(480);
  await page.pointer('pointerup', fab);
  await page.echo(fab);
  assert.equal(page.open(), false);
  await page.pointer('pointerdown', fab);
  await page.unmount();
  await new Promise((done) => { setTimeout(done, 480); });
  assert.equal(fab.hasAttribute('data-wheel-lifted'), false, 'gone before it was lifted');
  assert.deepEqual(places, []);
});
