/** What the journal keeps of `open_app`: a path names the user's folders, so only its last part stays, on every system. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { journalArgs, reducedArgs } from './commands.js';

const PATHS: Array<[title: string, app: string, kept: string]> = [
  ['a Windows path', 'C:\\Users\\Alice\\AppData\\Local\\MyApp\\app.exe', 'app.exe'],
  ['a Windows path with forward slashes', 'C:/Users/Alice/app.exe', 'app.exe'],
  ['a Windows path with mixed separators', 'C:/Users/Alice\\Tools/tool.exe', 'tool.exe'],
  ['a Windows path ending on a separator', 'C:\\Program Files\\Demo\\', 'Demo'],
  ['a network path', '\\\\server\\Alice\\Tools\\tool.exe', 'tool.exe'],
  ['a macOS bundle', '/Applications/Safari.app', 'Safari.app'],
  ['a macOS bundle ending on a separator', '/Users/alice/Applications/Tool.app/', 'Tool.app'],
];

for (const [title, app, kept] of PATHS) {
  test(`open_app: ${title} is reduced to its last part`, () => {
    assert.deepEqual(reducedArgs('open_app', { app }), { app: kept, path: true });
  });
}

test('open_app: a name or a bundle identifier is kept as it is', () => {
  for (const app of ['Notepad', 'mspaint.exe', 'Safari', 'com.apple.Safari']) {
    assert.deepEqual(reducedArgs('open_app', { app }), { app });
  }
});

test('open_app: the journal entry aimed at another machine is reduced too', () => {
  assert.deepEqual(
    journalArgs('open_app', { app: 'C:\\Users\\Alice\\app.exe' }, 'office'),
    { app: 'app.exe', path: true, machine: 'office' },
  );
});
