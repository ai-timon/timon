/** Shell text split into words: parameter expansions and line continuations. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { expand, shellCommands } from './shell-words';

test('only the operators with a colon take an empty variable for an unset one', () => {
  const cases: [body: string, unset: string, empty: string, set: string][] = [
    ['V+alt', '', 'alt', 'alt'],
    ['V:+alt', '', '', 'alt'],
    ['V-def', 'def', '', 'x'],
    ['V:-def', 'def', 'def', 'x'],
    ['V=def', 'def', '', 'x'],
    ['V:=def', 'def', 'def', 'x'],
    // An empty default leaves an unset variable open, to be asked for.
    ['V-', '${V}', '', 'x'],
    ['V:-', '${V}', '${V}', 'x'],
  ];
  for (const [body, unset, empty, set] of cases) {
    const text = `\${${body}}`;
    assert.equal(expand(text, () => undefined), unset, `${text}, V unset`);
    assert.equal(expand(text, () => ''), empty, `${text}, V empty`);
    assert.equal(expand(text, () => 'x'), set, `${text}, V set`);
  }
});

test('a continued line is joined, inside double quotes or not, whatever its line end', () => {
  for (const text of ['echo "foo\\\nbar"', 'echo "foo\\\r\nbar"', 'echo foo\\\nbar', 'echo foo\\\r\nbar']) {
    const words = [...shellCommands(text, () => undefined)].map((command) => command.words);
    assert.deepEqual(words, [['echo', 'foobar']], JSON.stringify(text));
  }
});

test('a backslash before a lone carriage return is kept inside double quotes', () => {
  const [command] = shellCommands('echo "foo\\\rbar"', () => undefined);
  assert.deepEqual(command?.words, ['echo', 'foo\\\rbar']);
});
