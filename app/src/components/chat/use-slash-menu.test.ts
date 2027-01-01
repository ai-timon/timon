/**
 * The page loads the skills only once a slash is typed. The composer owns the
 * draft, so the slash menu is what tells the page: a slash under the caret
 * must call `onSlashTyped`, plain words must not.
 *
 * The menu also offers the chat's own command, `/btw`, before the skills.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { SkillItem } from './chat-types';

async function menuAt(input: string, caret: number, skills: SkillItem[] = []): Promise<{ calls: number; items: string[] }> {
  const { JSDOM } = await import('jsdom');
  const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost/chat' });
  const keys = ['window', 'document', 'IS_REACT_ACT_ENVIRONMENT'] as const;
  const saved = keys.map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)] as const);
  const values = { window: dom.window, document: dom.window.document, IS_REACT_ACT_ENVIRONMENT: true };
  for (const key of keys) Object.defineProperty(globalThis, key, { value: values[key], configurable: true, writable: true });
  try {
    const React = await import('react');
    const { createRoot } = await import('react-dom/client');
    const { useSlashMenu } = await import('./use-slash-menu');
    let calls = 0;
    let items: string[] = [];
    const onSlashTyped = () => { calls += 1; };
    function Probe() {
      const taRef = React.useRef<HTMLTextAreaElement | null>(null);
      const slash = useSlashMenu(input, () => {}, skills, taRef, onSlashTyped);
      React.useEffect(() => { slash.setCaret(caret); }, [slash]);
      items = slash.slashOpen ? slash.slashSuggestions.map((item) => `${item.source}:${item.id}`) : [];
      return null;
    }
    const root = createRoot(dom.window.document.getElementById('root')!);
    await React.act(async () => { root.render(React.createElement(Probe)); });
    await React.act(async () => { root.unmount(); });
    return { calls, items };
  } finally {
    dom.window.close();
    for (const [key, descriptor] of saved) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
  }
}
const typedAt = async (input: string, caret: number) => (await menuAt(input, caret)).calls;

test('a lone slash under the caret tells the page to load the skills', async () => {
  assert.ok(await typedAt('/', 1) > 0);
});

test('a slash that starts a word mid-sentence tells it too', async () => {
  assert.ok(await typedAt('Ask Sable /ind', 14) > 0);
});

test('plain words do not', async () => {
  assert.equal(await typedAt('Ask Sable', 9), 0);
});

const SKILLS: SkillItem[] = [
  { id: 'btw', source: 'project' },
  { id: 'build', source: 'project' },
  { id: 'timon-task', source: 'timon' },
];

test('/btw comes first, in place of a skill of the same name', async () => {
  assert.deepEqual((await menuAt('/', 1, SKILLS)).items, ['builtin:btw', 'project:build', 'timon:timon-task']);
  assert.deepEqual((await menuAt('/btw', 4, SKILLS)).items, ['builtin:btw']);
  assert.deepEqual((await menuAt('/t', 2, SKILLS)).items, ['timon:timon-task'], 'found by its first letters only');
});

test('in the middle of a message /btw is not a command: only the skills are offered', async () => {
  assert.deepEqual((await menuAt('see /b', 6, SKILLS)).items, ['project:btw', 'project:build']);
});

test('the menu never grows past eight lines', async () => {
  const many = Array.from({ length: 12 }, (_, i): SkillItem => ({ id: `s${i}`, source: 'timon' }));
  const { items } = await menuAt('/', 1, many);
  assert.equal(items.length, 8);
  assert.equal(items[0], 'builtin:btw');
});
