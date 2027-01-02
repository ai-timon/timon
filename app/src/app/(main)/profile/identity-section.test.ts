/**
 * The first and last name on the profile save on leaving the field, one after
 * the other: going from one to the other while the first save runs keeps the
 * focus and what is typed, and neither save puts the old half back.
 */
import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';

async function mount(ctx: TestContext, initial: string) {
  const { JSDOM } = await import('jsdom');
  const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost/profile', pretendToBeVisual: true });
  const saved = new Map<string, PropertyDescriptor | undefined>();
  const install = (key: string, value: unknown) => {
    if (!saved.has(key)) saved.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  };
  install('self', dom.window);
  for (const key of ['window', 'document', 'navigator', 'HTMLElement', 'HTMLInputElement', 'Element', 'Node', 'Event', 'MouseEvent', 'MutationObserver', 'getComputedStyle', 'DocumentFragment', 'CustomEvent', 'KeyboardEvent', 'FocusEvent', 'requestAnimationFrame', 'cancelAnimationFrame']) {
    install(key, key === 'window' ? dom.window : Reflect.get(dom.window, key));
  }
  install('IS_REACT_ACT_ENVIRONMENT', true);

  let name = initial;
  /** The saves waiting for the daemon, in the order they were sent. */
  const waiting: ((accept: boolean) => void)[] = [];
  const names: string[] = [];
  install('fetch', async (input: string | URL, init?: RequestInit) => {
    if (init?.method !== 'PATCH') {
      return String(input).startsWith('/api/ui/auth/me')
        ? Response.json({ user: { id: 'u1', name, email: 'member@example.com', avatar_url: null, is_superadmin: false }, can: {} })
        : Response.json({});
    }
    const sent = (JSON.parse(String(init.body)) as { name: string }).name;
    names.push(sent);
    const accepted = await new Promise<boolean>((resolve) => { waiting.push(resolve); });
    if (!accepted) return Response.json({ error: 'refused' }, { status: 400 });
    name = sent;
    return Response.json({ ok: true });
  });

  const React = await import('react');
  install('React', React);
  const { createRoot } = await import('react-dom/client');
  const { setLocale } = await import('@/lib/i18n');
  setLocale('en');
  const { refreshMe, useMe } = await import('@/hooks/use-me');
  const { IdentitySection } = await import('./profile-client');
  const Harness = () => {
    const user = useMe()?.user;
    return user ? React.createElement(IdentitySection, { user }) : null;
  };
  const root = createRoot(dom.window.document.getElementById('root')!);
  const act = (fn: () => void | Promise<unknown>) => React.act(async () => { await fn(); });
  const flush = () => act(async () => { for (let i = 0; i < 8; i += 1) await new Promise((r) => setTimeout(r, 0)); });
  ctx.after(async () => {
    await act(() => root.unmount());
    dom.window.close();
    for (const [key, d] of saved) { if (d) Object.defineProperty(globalThis, key, d); else Reflect.deleteProperty(globalThis, key); }
  });
  // The account is shared by the module: read again, or the previous test's would show.
  await act(() => refreshMe());
  await act(() => { root.render(React.createElement(Harness)); });
  await flush();

  const doc = dom.window.document;
  const setter = Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, 'value')!.set!;
  const field = (autoComplete: string) => doc.querySelector<HTMLInputElement>(`input[autocomplete="${autoComplete}"]`)!;
  return {
    doc, names,
    first: () => field('given-name'),
    last: () => field('family-name'),
    focus: (el: HTMLElement) => act(() => { el.focus(); }),
    type: (el: HTMLInputElement, value: string) => act(() => {
      setter.call(el, value);
      el.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
    }),
    enter: (el: HTMLInputElement) => act(() => { el.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); }),
    flush,
    answer: async (accept = true) => { await act(() => { waiting.shift()!(accept); }); await flush(); },
  };
}

test('leaving the first name for the last one keeps the focus and what is typed there', async (t) => {
  const w = await mount(t, 'Ada Byron');
  await w.focus(w.first());
  await w.type(w.first(), 'Augusta');
  await w.focus(w.last());
  await w.flush();
  assert.deepEqual(w.names, ['Augusta Byron']);
  assert.equal(w.last().disabled, false);
  assert.equal(w.doc.activeElement, w.last());

  await w.type(w.last(), 'King');
  await w.answer();
  assert.equal(w.doc.activeElement, w.last());
  assert.equal(w.last().value, 'King', 'the first save leaves the other field alone');
  await w.enter(w.last());
  await w.flush();
  assert.deepEqual(w.names, ['Augusta Byron', 'Augusta King']);
  await w.answer();
  assert.deepEqual([w.first().value, w.last().value], ['Augusta', 'King']);
});

test('two saves asked close together go one after the other, each with the whole name', async (t) => {
  const w = await mount(t, 'Ada Byron');
  await w.focus(w.first());
  await w.type(w.first(), 'Augusta');
  await w.focus(w.last());
  await w.type(w.last(), 'King');
  await w.enter(w.last());
  await w.flush();
  assert.deepEqual(w.names, ['Augusta Byron'], 'the second waits');
  await w.answer();
  assert.deepEqual(w.names, ['Augusta Byron', 'Augusta King'], 'and does not put the old first name back');
  await w.answer();
  assert.deepEqual([w.first().value, w.last().value], ['Augusta', 'King']);
});

test('a first name in two words stays in its field while the last name is typed', async (t) => {
  const w = await mount(t, 'Ada');
  await w.focus(w.first());
  await w.type(w.first(), 'Jean Pierre');
  await w.focus(w.last());
  await w.type(w.last(), 'Du');
  await w.answer();
  assert.deepEqual([w.first().value, w.last().value], ['Jean Pierre', 'Du']);
  await w.type(w.last(), 'Dupont');
  await w.enter(w.last());
  await w.flush();
  assert.equal(w.names.at(-1), 'Jean Pierre Dupont');
  await w.answer();
  assert.deepEqual([w.first().value, w.last().value], ['Jean Pierre', 'Dupont']);
});

test('Enter then leaving the field saves once, and a refused name goes back to the saved one', async (t) => {
  const w = await mount(t, 'Ada Byron');
  await w.focus(w.first());
  await w.type(w.first(), 'Augusta');
  await w.enter(w.first());
  await w.focus(w.last());
  await w.flush();
  assert.deepEqual(w.names, ['Augusta Byron']);
  await w.type(w.last(), 'King');
  await w.answer(false);
  assert.deepEqual([w.first().value, w.last().value], ['Ada', 'King'], 'only the refused field goes back');
  await w.enter(w.last());
  await w.flush();
  assert.equal(w.names.at(-1), 'Ada King');
  await w.answer();
});
