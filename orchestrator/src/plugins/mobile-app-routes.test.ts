/** What the relay lets a phone ask of the daemon: the route, then the body. Everything else is refused. */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { isAllowed, webDestination, writeAllowed } from '../../../plugins/mobile-app/src/host/bridge.js';

// What the relay lets through: the route, then the body.
const relayed = (method: string, path: string, body?: unknown) =>
  isAllowed(method, path, 'phone') &&
  writeAllowed({
    method,
    path,
    body: body === undefined ? undefined : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body)),
  });

test('the phone can read the skills list, without being able to change it', () => {
  assert.equal(isAllowed('GET', '/api/skills?cwd=%2FUsers%2Fx', 'phone'), true);
  assert.equal(isAllowed('GET', '/api/skills', 'phone'), true);
  for (const method of ['POST', 'PUT', 'DELETE']) {
    assert.equal(isAllowed(method, '/api/skills', 'phone'), false, `${method} /api/skills`);
    assert.equal(isAllowed(method, '/api/skills/my-skill', 'phone'), false, `${method} /api/skills/<id>`);
  }
  assert.equal(isAllowed('GET', '/api/skills/my-skill', 'phone'), false);
});

test('the phone can sort and requeue, without deleting or promoting', () => {
  for (const [method, path] of [
    ['POST', '/api/tasks'],
    ['DELETE', '/api/project-todo/12'],
    ['POST', '/api/project-todo/12/promote'],
    ['POST', '/api/tasks/ab%2Fcd/retry'],
    ['PATCH', '/api/tasks/job'],
  ] as const)
    assert.equal(isAllowed(method, path, 'phone'), false);
});

test('read and reply to a specific document', () => {
  const root = '/api/ui-documents/12345678-1234-1234-1234-123456789012';
  assert.equal(isAllowed('GET', root + '/document'), true);
  assert.equal(isAllowed('POST', root + '/document'), false);
  assert.equal(isAllowed('POST', root + '/reply'), true);
  assert.equal(isAllowed('POST', '/api/ui-documents/other/reply'), false);
  assert.equal(isAllowed('GET', root + '/reply'), false);
  assert.equal(isAllowed('GET', '/api/ui-documents/other/document'), false);
  assert.equal(isAllowed('GET', '/api/ui-documents'), false);
  assert.equal(isAllowed('GET', '/api/webui-access'), true);
  assert.equal(isAllowed('POST', '/api/webui-access'), false);
});
test("the diagnostic is reduced to Timon's address alone, even with several services", () => {
  const dnsName = 'timon.example.ts.net';
  const info = {
    app: { port: 3010 },
    security: { users: 2 },
    tailscale: {
      state: 'Running',
      dnsName: dnsName + '.',
      serve: [
        { host: dnsName + ':8443', target: 'http://localhost:9000' },
        { host: 'other.ts.net:443', target: 'http://localhost:3010' },
        { host: dnsName + ':443', target: 'http://127.0.0.1:3010/' },
      ],
    },
  };
  assert.deepEqual(webDestination(info), { webOrigin: 'https://' + dnsName + ':443' });
  info.tailscale.serve.pop();
  assert.deepEqual(webDestination(info), { webOrigin: null });
});

test('only list and add attachments to a specific idea', () => {
  const idea = '/api/project-todo/28/attachments';
  assert.equal(isAllowed('GET', idea), true);
  assert.equal(isAllowed('POST', idea), true);
  for (const method of ['PATCH', 'PUT', 'DELETE']) assert.equal(isAllowed(method, idea), false);
  for (const path of [idea + '/f', idea.replace('28', '0'), idea.replace('28', 'x'), '/api/tasks/28/attachments'])
    for (const method of ['GET', 'POST', 'DELETE']) assert.equal(isAllowed(method, path), false);
});

test('thread actions take no purge options and disallow DELETE', () => {
  for (const action of ['pin', 'unpin', 'archive', 'unarchive', 'purge']) {
    const path = '/api/missions/test-12/' + action;
    assert.ok(isAllowed('POST', path, 'phone'));
    for (const method of ['GET', 'PATCH', 'DELETE']) assert.ok(!isAllowed(method, path, 'phone'));
    for (const wrong of [path + '?force=1', path + '/', path.replace('test-12', '..'), path.replace('test-12', 'a%2Fb')])
      assert.ok(!isAllowed('POST', wrong, 'phone'));
  }
  assert.ok(!isAllowed('DELETE', '/api/missions/test-12', 'phone'));
});

test('Reads documents of the agent’s folder only, a single relative path', () => {
  const root = '/api/agents/demo.main/files/raw';
  const path = root + '?path=';
  for (const file of ['docs/test/example.pdf', '\u00c9t\u00e9 2026/page.html', 'slides.pptx', 'images/photo.jpg', 'audio.mp3'])
    assert.equal(isAllowed('GET', path + encodeURIComponent(file)), true);
  for (const method of ['POST', 'PATCH', 'DELETE', 'PUT']) assert.equal(isAllowed(method, path + 'test.pdf'), false);
  for (const target of [
    root,
    root.replace('/raw', '/external/raw') + '?path=f.pdf',
    root.replace('demo.main', '..') + '?path=f.pdf',
    ...[
      '../f.pdf',
      '%2Fphoto.png',
      'a.pdf&path=b.pdf',
      '%2E%2E%2Fa.pdf',
      '%252E%252E%252Fa.pdf',
      '%FF.png',
      '.env',
      'a%2F.git%2Fconfig.pdf',
      'install.exe',
      'test.html#x',
    ].map((f) => path + f),
  ])
    assert.equal(isAllowed('GET', target), false, target);
});

test('Timon update: reading the state, the offer, the missions and the dismissed cards', () => {
  for (const path of ['/api/updates', '/api/updates/remote', '/api/updates/missions', '/api/prefs/dismissed-notices'])
    assert.ok(relayed('GET', path), path);
  for (const path of [
    '/api/updates/notices',
    '/api/updates/remote/state',
    '/api/updates/',
    '/api/updates/channel',
    '/api/prefs',
    '/api/prefs/notices-first-opened',
    '/api/prefs/theme',
    '/api/updatesx',
  ])
    for (const method of ['GET', 'POST', 'PATCH', 'PUT', 'DELETE']) assert.ok(!relayed(method, path, {}), `${method} ${path}`);
  for (const path of ['/api/updates', '/api/updates/remote', '/api/updates/missions'])
    for (const method of ['POST', 'PATCH', 'PUT', 'DELETE']) assert.ok(!relayed(method, path, {}), `${method} ${path}`);
});

test('Timon update: check, download and cancel with an empty object only', () => {
  for (const path of ['/api/updates/check', '/api/updates/remote/download', '/api/updates/remote/cancel']) {
    assert.ok(relayed('POST', path, {}), path);
    assert.ok(relayed('POST', path, ' { } '), path);
    for (const body of [undefined, '', 'null', '[]', '"x"', '{', { force: true }, { version: '1.2.3' }])
      assert.ok(!relayed('POST', path, body), `${path} ${JSON.stringify(body)}`);
    for (const wrong of [path + '?force=1', path + '?', path + '/', path + '/x']) assert.ok(!relayed('POST', wrong, {}), wrong);
    for (const method of ['GET', 'PATCH', 'PUT', 'DELETE']) assert.ok(!relayed(method, path, {}), `${method} ${path}`);
  }
});

test('Timon update: install or finish an exact version, optional boolean force', () => {
  for (const path of ['/api/updates/remote/install', '/api/updates/remote/apply']) {
    for (const body of [{ version: '1.2.3' }, { version: '10.20.30', force: true }, { version: '0.9.0-rc.2', force: false }])
      assert.ok(relayed('POST', path, body), `${path} ${JSON.stringify(body)}`);
    for (const body of [
      {},
      { force: true },
      undefined,
      '',
      '[]',
      'null',
      { version: '1.2.3', force: 'true' },
      { version: '1.2.3', force: 1 },
      { version: '1.2.3', force: null },
      { version: '1.2.3', extra: 1 },
      { version: '1.2.3', __proto__x: 1 },
      '{"version":"1.2.3","__proto__":{}}',
      { version: '1.2' },
      { version: 'v1.2.3' },
      { version: '1.2.3-beta.1' },
      { version: '1.2.3-rc' },
      { version: '1.2.3 ' },
      { version: '1.2.3\n' },
      { version: '../1.2.3' },
      { version: 123 },
      { version: '1'.repeat(15) + '.' + '2'.repeat(8) + '.' + '3'.repeat(8) },
    ])
      assert.ok(!relayed('POST', path, body), `${path} ${JSON.stringify(body)}`);
    assert.ok(!relayed('POST', path + '?force=1', { version: '1.2.3' }));
    assert.ok(!relayed('POST', path + '?', { version: '1.2.3' }));
    for (const method of ['GET', 'PATCH', 'PUT', 'DELETE']) assert.ok(!relayed(method, path, { version: '1.2.3' }));
  }
});

test('Timon update: dismiss a card with its key only', () => {
  const path = '/api/prefs/dismissed-notices';
  for (const id of ['timon-updates:update-1.2.3', '@timon/settings:github-star', 'a']) assert.ok(relayed('POST', path, { id }), id);
  for (const body of [
    {},
    undefined,
    '[]',
    { id: '' },
    { id: ':x' },
    { id: 'a b' },
    { id: 'a'.repeat(201) },
    { id: 12 },
    { id: 'timon-updates:update-1.2.3', extra: true },
    { ids: ['a'] },
  ])
    assert.ok(!relayed('POST', path, body), JSON.stringify(body));
  assert.ok(relayed('POST', path, { id: 'a'.repeat(200) }));
  assert.ok(!relayed('POST', path + '?id=x', { id: 'x' }));
  for (const method of ['PATCH', 'PUT', 'DELETE']) assert.ok(!relayed(method, path, { id: 'x' }));
});

test('the Kanban and notebook rules do not change', () => {
  assert.ok(relayed('POST', '/api/project-todo', { text: 'idea', urgency: 'high' }));
  assert.ok(!relayed('POST', '/api/project-todo', { text: 'idea', author: 'other' }));
  assert.ok(!relayed('POST', '/api/project-todo?x=1', { text: 'idea' }));
  assert.ok(relayed('PATCH', '/api/project-todo/3', { status: 'done' }));
  assert.ok(!relayed('PATCH', '/api/project-todo/3', { status: 'promoted' }));
  assert.ok(relayed('POST', '/api/tasks/abc/retry', {}));
  assert.ok(!relayed('POST', '/api/tasks/abc/retry', { agent: 'other' }));
  assert.ok(relayed('POST', '/api/missions/test-12/pin', {}));
  assert.ok(!relayed('POST', '/api/missions/test-12/purge', { force: true }));
});

test('a phone can revoke itself, and no other device', () => {
  assert.equal(isAllowed('DELETE', '/api/devices/mine', 'mine'), true);
  assert.equal(isAllowed('DELETE', '/api/devices/other', 'mine'), false);
  assert.equal(isAllowed('DELETE', '/api/devices/undefined'), false);
  assert.equal(isAllowed('GET', '/api/devices', 'mine'), false);
});
