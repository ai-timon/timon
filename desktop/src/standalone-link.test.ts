import assert from 'node:assert/strict';
import test from 'node:test';
import { parseStandaloneAppLink, STANDALONE_APP_LINK_MAX, standaloneWindowRoute } from './app-install-format.js';
import { standaloneLinkFromArgv } from './standalone-link.js';

const daemon = await import(new URL('../../orchestrator/src/standalone-apps/format.ts', import.meta.url).href) as typeof import('../../orchestrator/src/standalone-apps/format.js');

const ID = 'app_0123456789abcdef';

const LINKS = [
  `timon://app/${ID}`,
  `timon://app/${ID}?window=1`,
  `timon://app/${ID}?window=0`,
  `timon://app/${ID}?window=1&x=1`,
  `timon://app/${ID}?x=1&window=1`,
  `timon://app/${ID}?window=1#x`,
  `timon://app/${ID}#window=1`,
  `timon://app/${ID}/`,
  `timon://app/${ID}/x`,
  `timon://app/${ID}%2F..`,
  `timon://app/${ID}?window=1\n`,
  `timon://app/${ID} `,
  ` timon://app/${ID}`,
  `TIMON://app/${ID}`,
  `timon://APP/${ID}`,
  `timon://app/${ID.toUpperCase()}`,
  `timon://user@app/${ID}`,
  `timon://app:80/${ID}`,
  `timon://other/${ID}`,
  `timon:app/${ID}`,
  `timon:///app/${ID}`,
  'timon://app/app_0123456789abcde',
  'timon://app/app_0123456789abcdef0',
  'timon://app/app_../../../etc/passwd',
  'timon://app/',
  'timon://app',
  `http://app/${ID}`,
  `timon://app/${ID}?window=1`.padEnd(200, 'x'),
  '',
];

test('the desktop reads timon:// links exactly as the daemon does', () => {
  for (const link of LINKS) {
    assert.deepEqual(parseStandaloneAppLink(link), daemon.parseStandaloneAppLink(link), JSON.stringify(link));
  }
  assert.deepEqual(parseStandaloneAppLink(`timon://app/${ID}?window=1`), { id: ID, window: true });
  assert.deepEqual(parseStandaloneAppLink(`timon://app/${ID}`), { id: ID, window: false });
  assert.equal(standaloneWindowRoute(ID), daemon.standaloneWindowRoute(ID));
});

test('a link longer than the longest a launcher writes is refused before it is matched', () => {
  assert.equal(`timon://app/${ID}?window=1`.length, STANDALONE_APP_LINK_MAX);
  assert.equal(parseStandaloneAppLink(`timon://app/${ID}?window=1x`), null);
  for (const value of [null, undefined, 42, {}, [`timon://app/${ID}`]]) assert.equal(parseStandaloneAppLink(value), null);
});

test('a launch opens the one link among its arguments, never a guess', () => {
  const link = `timon://app/${ID}?window=1`;
  // Windows: the executable, Chromium's switches, then the link.
  assert.deepEqual(standaloneLinkFromArgv(['C:\\Timon\\Timon.exe', '--allow-file-access-from-files', link]), { id: ID, window: true });
  // From the sources: Electron, the script, then the link.
  assert.deepEqual(standaloneLinkFromArgv(['/usr/bin/electron', '/repo/desktop/dist/main.js', link]), { id: ID, window: true });
  assert.equal(standaloneLinkFromArgv(['/opt/Timon/timon-desktop']), null);
  assert.equal(standaloneLinkFromArgv(['/opt/Timon/timon-desktop', '--new-window']), null);
  // Two links, a broken one, one in another case: nothing opens.
  assert.equal(standaloneLinkFromArgv(['timon', link, `timon://app/${'app_fedcba9876543210'}`]), null);
  assert.equal(standaloneLinkFromArgv(['timon', link, 'TIMON://app/x']), null);
  assert.equal(standaloneLinkFromArgv(['timon', `${link}&x=1`]), null);
  assert.equal(standaloneLinkFromArgv(['timon', `Timon://app/${ID}`]), null);
  assert.deepEqual(standaloneLinkFromArgv(['timon', 42, null, link]), { id: ID, window: true });
});
