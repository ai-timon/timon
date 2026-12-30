import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { LEAVE, UNLOAD_CALL_CHANNEL, unloadPrompt, watchUnloadCall } from './unload-prompt.js';

test('the unload question keeps the changes by default, in the user\'s language', () => {
  const en = unloadPrompt('en-US', 'Timon');
  assert.equal(en.buttons[LEAVE], 'Leave without saving');
  assert.equal(en.defaultId, 1, 'Enter stays');
  assert.equal(en.cancelId, 1, 'Escape stays');
  assert.equal(unloadPrompt('fr-FR', 'Timon').buttons[LEAVE], 'Quitter sans enregistrer');
});

test('a call alone is asked about as a call, staying by default, in every shipped language', () => {
  const en = unloadPrompt('en-US', 'Timon', true);
  assert.equal(en.message, 'A call is in progress.');
  assert.equal(en.buttons[LEAVE], 'Hang up and leave');
  assert.equal(en.defaultId, 1, 'Enter stays on the call');
  assert.equal(en.cancelId, 1, 'Escape stays on the call');
  // `.generated`, written by the app's locale build, is not a language.
  const tags = readdirSync(new URL('../../app/src/locales', import.meta.url)).filter((tag) => !tag.startsWith('.'));
  assert.ok(tags.includes('fr'));
  for (const tag of tags) {
    const call = unloadPrompt(tag, 'Timon', true);
    const changes = unloadPrompt(tag, 'Timon');
    assert.notEqual(call.message, changes.message, tag);
    assert.notEqual(call.detail, changes.detail, tag);
    assert.notEqual(call.buttons[LEAVE], changes.buttons[LEAVE], tag);
    if (tag !== 'en') assert.notEqual(call.message, en.message, `${tag} reads in English`);
  }
});

test('what the page said about a call is answered at once, and read by one question only', () => {
  let listener!: (event: { returnValue?: unknown }, alone: unknown) => void;
  const heldByCall = watchUnloadCall({ ipc: { on: (channel: string, fn: typeof listener) => {
    assert.equal(channel, UNLOAD_CALL_CHANNEL);
    listener = fn;
  } } } as unknown as Parameters<typeof watchUnloadCall>[0]);
  assert.equal(heldByCall(), false, 'a page that said nothing has unsaved changes');
  const event: { returnValue?: unknown } = {};
  listener(event, true);
  assert.equal(event.returnValue, null, 'the page waits on a synchronous message until it is answered');
  assert.equal(heldByCall(), true);
  assert.equal(heldByCall(), false);
  for (const said of [false, 'true', 1, undefined]) {
    listener({}, true);
    listener({}, said);
    assert.equal(heldByCall(), false, String(said));
  }
});

test('every page of a UI window answers will-prevent-unload, or a modified document would block quitting in silence', () => {
  const source = readFileSync(new URL('./main.ts', import.meta.url), 'utf8');
  // Multi-window V4: the interface lives in one view per machine, each built by `createPage`.
  const createPage = source.slice(source.indexOf('function createPage('), source.indexOf('function enterMachine('));
  assert.match(createPage, /contents\.on\('will-prevent-unload'/);
  assert.match(createPage, /unloadPrompt\(uiLocale\(\), DISPLAY_NAME, call\)/);
  // A page is closed through its own beforeunload, never torn down unasked while its window lives.
  assert.match(source, /contents\.close\(\{ waitForBeforeUnload: true \}\)/);
});
