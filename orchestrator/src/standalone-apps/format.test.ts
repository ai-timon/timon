/**
 * The formats of a standalone app are a contract the desktop and the web
 * client copy: every value is pinned here, so changing one is a decision.
 */
import '../test-home.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  STANDALONE_APP_ID_RE, STANDALONE_LAUNCHER_FOLDER, isStandaloneAppId, linuxWmClass, macBundleId, newStandaloneAppId,
  parseStandaloneAppLink, standaloneAppLink, standaloneAppNameProblem, standalonePagePath, standaloneWindowRoute,
  windowsAppUserModelId,
} from './format.js';

const ID = 'app_0123456789abcdef';

test('ids are minted in the frozen shape, and do not repeat', () => {
  assert.equal(STANDALONE_APP_ID_RE.source, '^app_[a-z0-9]{16}$');
  const seen = new Set<string>();
  for (let i = 0; i < 500; i += 1) {
    const id = newStandaloneAppId();
    assert.ok(isStandaloneAppId(id), id);
    seen.add(id);
  }
  assert.equal(seen.size, 500);
  for (const bad of ['app_0123456789ABCDEF', 'app_0123456789abcde', 'app_0123456789abcdef0', 'xapp_0123456789abcdef', 7, null]) {
    assert.equal(isStandaloneAppId(bad), false, String(bad));
  }
});

test('the link, the window route and the system identifiers are frozen', () => {
  assert.equal(standaloneAppLink(ID), 'timon://app/app_0123456789abcdef');
  assert.equal(standaloneAppLink(ID, { window: true }), 'timon://app/app_0123456789abcdef?window=1');
  assert.equal(standaloneWindowRoute(ID), '/standalone/app_0123456789abcdef');
  assert.equal(windowsAppUserModelId(ID), 'com.timon.app.app_0123456789abcdef');
  assert.equal(macBundleId(ID), 'com.timon.app.app_0123456789abcdef');
  assert.equal(linuxWmClass(ID), 'timon-app-app_0123456789abcdef');
  assert.equal(STANDALONE_LAUNCHER_FOLDER, 'Timon Apps');
  assert.throws(() => standaloneAppLink('app_x'));
  assert.throws(() => standaloneWindowRoute('../admin'));
});

test('a link reads back only when it is exactly one', () => {
  assert.deepEqual(parseStandaloneAppLink(`timon://app/${ID}`), { id: ID, window: false });
  assert.deepEqual(parseStandaloneAppLink(`timon://app/${ID}?window=1`), { id: ID, window: true });
  for (const link of [
    `timon://app/${ID}?window=0`, `timon://app/${ID}?window=1&x=1`, `timon://app/${ID}?x=1`, `timon://app/${ID}/`,
    `timon://app/${ID}#x`, `timon://user@app/${ID}`, `timon://app:80/${ID}`, `TIMON://app/${ID}`, `https://app/${ID}`,
    `timon://apps/${ID}`, `timon://app/${ID}/more`, `timon:app/${ID}`, ` timon://app/${ID}`,
  ]) {
    assert.equal(parseStandaloneAppLink(link), null, link);
  }
});

test('the page of a window is the plugin route, then the standalone route', () => {
  assert.equal(standalonePagePath('/acme-mail', ''), '/acme-mail');
  assert.equal(standalonePagePath('/acme-mail', 'inbox/unread'), '/acme-mail/inbox/unread');
});

test('a name says why it cannot be a file name', () => {
  assert.equal(standaloneAppNameProblem('Mail'), null);
  assert.match(standaloneAppNameProblem('PRN') ?? '', /Windows reserves/);
  assert.match(standaloneAppNameProblem('CONIN$') ?? '', /Windows reserves/);
  assert.match(standaloneAppNameProblem('conout$.txt') ?? '', /Windows reserves/);
  assert.equal(standaloneAppNameProblem('Price $'), null);
  assert.match(standaloneAppNameProblem('a:b') ?? '', /cannot hold/);
  assert.match(standaloneAppNameProblem('Mail\t') ?? '', /control character/);
  // A two-byte letter, built from its code point so the source stays ASCII: the bound counts characters.
  const accented = String.fromCodePoint(0xe9);
  assert.match(standaloneAppNameProblem(accented.repeat(65)) ?? '', /longer than 64/);
  assert.equal(standaloneAppNameProblem(accented.repeat(64)), null);
});
