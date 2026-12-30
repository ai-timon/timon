/**
 * What the library's tests share: a component mounted in a DOM of its own, and
 * the hand that uses it. One component per test file is enough; see
 * `actions/button.test.ts` for the shape of a test.
 */
import type { ReactElement } from 'react';

const GLOBALS = [
  'window', 'document', 'navigator', 'HTMLElement', 'HTMLInputElement', 'HTMLButtonElement', 'Element', 'Node', 'NodeFilter',
  'DocumentFragment', 'MutationObserver', 'CustomEvent', 'Event', 'KeyboardEvent', 'MouseEvent', 'FocusEvent',
  'getComputedStyle', 'requestAnimationFrame', 'cancelAnimationFrame',
] as const;

function install(key: string, value: unknown): void {
  Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
}

export interface Mounted {
  /** The whole page: an overlay opens in a portal, outside what was mounted. */
  document: Document;
  /** The first element that matches; fails the test when there is none. */
  get<T extends Element = HTMLElement>(selector: string): T;
  render(element: ReactElement): Promise<void>;
  click(target: Element): Promise<void>;
  /** A key pressed and released on the element that has the focus. */
  key(key: string, options?: KeyboardEventInit): Promise<void>;
  unmount(): Promise<void>;
}

export async function mount(element: ReactElement): Promise<Mounted> {
  const { JSDOM } = await import('jsdom');
  const dom = new JSDOM('<!doctype html><div id="root"></div>', { url: 'http://localhost/', pretendToBeVisual: true });
  for (const key of GLOBALS) install(key, (dom.window as unknown as Record<string, unknown>)[key]);
  install('IS_REACT_ACT_ENVIRONMENT', true);
  // The app compiles to the automatic JSX runtime, the test runner to the classic one.
  const React = await import('react');
  install('React', React);
  const { createRoot } = await import('react-dom/client');

  const { document } = dom.window;
  const root = createRoot(document.getElementById('root')!);
  const act = (run: () => void): Promise<void> => React.act(async () => { run(); });
  await act(() => root.render(element));

  return {
    document,
    get<T extends Element>(selector: string): T {
      const found = document.querySelector<T>(selector);
      if (!found) throw new Error(`nothing matches ${selector} in ${document.body.innerHTML}`);
      return found;
    },
    render: (next) => act(() => root.render(next)),
    click: (target) => act(() => { target.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true, cancelable: true })); }),
    key: (key, options) => act(() => {
      const target = document.activeElement ?? document.body;
      for (const type of ['keydown', 'keyup']) target.dispatchEvent(new dom.window.KeyboardEvent(type, { key, bubbles: true, cancelable: true, ...options }));
    }),
    unmount: async () => {
      await act(() => root.unmount());
      dom.window.close();
    },
  };
}
