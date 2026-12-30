/**
 * What the desktop is told before the document of a live call is left: the
 * call alone, or unsaved changes as well, whenever their guard was added.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';
import { holdPageForCall } from './unload-guard';

function page(desktop = true) {
  const { window } = new JSDOM('');
  const said: boolean[] = [];
  if (desktop) Object.assign(window, { timonDesktop: { unloadHeldByCall: (alone: boolean) => { said.push(alone); } } });
  const unload = () => {
    const from = said.length;
    const event = new window.Event('beforeunload', { cancelable: true });
    window.dispatchEvent(event);
    // The desktop keeps the last thing said.
    return { held: event.defaultPrevented, alone: said.length > from ? said.at(-1) : undefined };
  };
  return { window: window as unknown as Window, unload };
}

const unsaved = (event: Event) => { event.preventDefault(); };

test('a call alone holds the page and says so, each time it is left, until it ends', () => {
  const { window, unload } = page();
  const end = holdPageForCall(window);
  assert.deepEqual(unload(), { held: true, alone: true });
  assert.deepEqual(unload(), { held: true, alone: true });
  end();
  assert.deepEqual(unload(), { held: false, alone: undefined });
});

test('unsaved changes keep their own warning, whether their guard came before or after the call', () => {
  for (const [before, capture] of [[true, false], [false, false], [true, true], [false, true]] as const) {
    const { window, unload } = page();
    if (before) window.addEventListener('beforeunload', unsaved, capture);
    const end = holdPageForCall(window);
    if (!before) window.addEventListener('beforeunload', unsaved, capture);
    const when = `${before ? 'before' : 'after'} the call, capture ${capture}`;
    assert.deepEqual(unload(), { held: true, alone: false }, when);
    window.removeEventListener('beforeunload', unsaved, capture);
    assert.deepEqual(unload(), { held: true, alone: true }, when);
    end();
  }
});

test('an `onbeforeunload` of the page counts as unsaved changes: it cancels without calling anything', () => {
  const { window, unload } = page();
  const end = holdPageForCall(window);
  window.onbeforeunload = () => 'unsaved';
  assert.equal(unload().alone, false);
  window.onbeforeunload = null;
  assert.equal(unload().alone, true);
  end();
});

test('in a browser, which words the question itself, the call still holds the page', () => {
  const { window, unload } = page(false);
  const end = holdPageForCall(window);
  assert.equal(unload().held, true);
  end();
});
