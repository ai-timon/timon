import '../test-home.js';
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { binaryProblems, expandDirectory } from './provider-declarations.js';

const windows = (env: NodeJS.ProcessEnv = {}, home = 'C:\\Users\\Alice') => ({ platform: 'win32' as const, home, env });
const linux = (env: NodeJS.ProcessEnv = {}, home = '/home/alice') => ({ platform: 'linux' as const, home, env });

test('a drive-letter template becomes a native Windows folder', () => {
  assert.equal(expandDirectory('C:/Foo/Bar', windows()), 'C:\\Foo\\Bar');
  assert.equal(expandDirectory('d:/Foo//Bar/', windows()), 'd:\\Foo\\Bar');
  assert.equal(expandDirectory('C:\\Foo\\Bar', windows()), 'C:\\Foo\\Bar');
});

test('a drive alone is its root, never the drive-relative current folder', () => {
  assert.equal(expandDirectory('C:/', windows()), 'C:\\');
  assert.equal(expandDirectory('C:', windows()), 'C:\\');
});

test('a variable holding a Windows folder or a bare drive expands to a native folder', () => {
  assert.equal(expandDirectory('${USERPROFILE}/.app', windows({ USERPROFILE: 'C:/Users/Alice' })), 'C:\\Users\\Alice\\.app');
  assert.equal(expandDirectory('${USERPROFILE}/.app', windows({ USERPROFILE: 'C:\\Users\\Alice' })), 'C:\\Users\\Alice\\.app');
  assert.equal(expandDirectory('${SystemDrive}/Tools', windows({ SystemDrive: 'C:' })), 'C:\\Tools');
  assert.equal(expandDirectory('${SystemDrive}/', windows({ SystemDrive: 'C:' })), 'C:\\');
});

test('the home and a UNC root keep the Windows separator', () => {
  assert.equal(expandDirectory('~/.app/bin', windows()), 'C:\\Users\\Alice\\.app\\bin');
  assert.equal(expandDirectory('${SHARE}/bin', windows({ SHARE: '\\\\server\\share' })), '\\\\server\\share\\bin');
});

test('POSIX folders keep the slash, on a simulated Windows too', () => {
  assert.equal(expandDirectory('/home/alice/.app', linux()), '/home/alice/.app');
  assert.equal(expandDirectory('~/.app', linux()), '/home/alice/.app');
  assert.equal(expandDirectory('${XDG_DATA_HOME}/app', linux({ XDG_DATA_HOME: '/data' })), '/data/app');
  assert.equal(expandDirectory('~/.app', windows({}, '/home/alice')), '/home/alice/.app');
});

test('an unset or empty variable is not searched, and the next alternative is used', () => {
  assert.equal(expandDirectory('${MISSING}/bin', windows()), null);
  assert.equal(expandDirectory('${MISSING}/bin', linux({ MISSING: '' })), null);
  assert.equal(expandDirectory('C:/Foo/${NAME}', windows({ NAME: 'bar' })), null);
  assert.equal(expandDirectory('~/.app', windows({}, '')), null);
  assert.equal(expandDirectory('${MISSING}/bin|C:/Foo/bin', windows()), 'C:\\Foo\\bin');
});

test('validation accepts a drive-letter template and still refuses the unsafe ones', () => {
  const problems = (template: string) => binaryProblems({ names: ['app'], searchDirs: { win32: [template] } });
  assert.deepEqual(problems('C:/Foo/Bar'), []);
  assert.deepEqual(problems('C:/'), []);
  assert.match(problems('C:\\Foo\\Bar').join('\n'), /uses a backslash/);
  assert.match(problems('C:/Foo/../Bar').join('\n'), /goes up with/);
  assert.match(problems('Foo/Bar').join('\n'), /must start with/);
});
