import assert from 'node:assert/strict';
import { test } from 'node:test';

import { AREA_SPACES, isAreaRouteAllowed, offeredSpaces, spaceGranted } from './area-spaces';
import type { Capabilities } from './capabilities';
import {
  connectorHref, connectorsLocation, legacyAreaTarget, skillHref, skillsLocation, spaceOfPath, spaceSearchHref,
} from './plugins-routes';

/** What the daemon answers: the surfaces of a role, and the zones the layout hides. */
function viewer(surfaces: { pages?: string[]; plugins?: string[] } | 'all', hidden: string[] = []): Capabilities {
  return {
    modules: [],
    ui: { hidden, home: '/' },
    surfaces: surfaces === 'all' ? { all: true } : { all: false, pages: [], plugins: [], widgets: [], nav: [], themes: [], ...surfaces },
  } as unknown as Capabilities;
}

const ADMIN = viewer('all');
const SKILLS_ONLY = viewer({ pages: ['/skills'] });

test('each tab asks what the page it replaces asked', () => {
  assert.deepEqual(offeredSpaces(ADMIN), ['plugins', 'connectors', 'skills']);
  assert.deepEqual(offeredSpaces(SKILLS_ONLY), ['skills']);
  assert.deepEqual(offeredSpaces(viewer({ pages: ['/mcp'] })), ['connectors']);
  assert.deepEqual(offeredSpaces(viewer({ pages: ['/marketplace'] })), ['plugins']);
  assert.deepEqual(offeredSpaces(viewer({ plugins: ['@timon/plugins'] })), ['plugins']);
  assert.deepEqual(offeredSpaces(viewer({})), []);
  assert.deepEqual(offeredSpaces(null), [...AREA_SPACES]);
});

test('a zone the layout hides leaves the tab out, not the deep link', () => {
  const caps = viewer('all', ['nav.mcp']);
  assert.deepEqual(offeredSpaces(caps), ['plugins', 'skills']);
  assert.equal(spaceGranted(caps, 'connectors'), true);
  assert.equal(isAreaRouteAllowed(caps, '/marketplace/connectors'), true);
});

test('whoever holds the skills alone gets in, and only there', () => {
  assert.equal(isAreaRouteAllowed(SKILLS_ONLY, '/marketplace'), true, 'the area then leads them to their space');
  assert.equal(isAreaRouteAllowed(SKILLS_ONLY, '/marketplace/skills'), true);
  assert.equal(isAreaRouteAllowed(SKILLS_ONLY, '/marketplace/skills/item/x'), true);
  assert.equal(isAreaRouteAllowed(SKILLS_ONLY, '/marketplace/connectors'), true, 'a home');
  assert.equal(isAreaRouteAllowed(SKILLS_ONLY, '/marketplace/connectors/connected'), false);
  assert.equal(isAreaRouteAllowed(SKILLS_ONLY, '/marketplace/installed'), false);
  assert.equal(isAreaRouteAllowed(viewer({}), '/marketplace'), false);
  assert.equal(isAreaRouteAllowed(viewer({}), '/kanban'), null);
});

test('one address per view, apart from those of a plugin', () => {
  assert.equal(spaceOfPath('/marketplace/connectors/category/x'), 'connectors');
  assert.equal(spaceOfPath('/marketplace/skills'), 'skills');
  assert.equal(spaceOfPath('/marketplace/catalog/connectors'), 'plugins', 'a plugin named like a space');
  assert.equal(spaceOfPath('/marketplace/connectors-hub'), 'plugins');
  assert.deepEqual(connectorsLocation(connectorHref('mcp:a b')), { view: 'item', id: 'mcp:a b' });
  assert.equal(skillsLocation(skillHref('x', 'user', 'claude')).view, 'item');
  assert.equal(spaceSearchHref('plugins', 'git'), '/marketplace/search?q=git');
  assert.equal(spaceSearchHref('connectors', 'git hub'), '/marketplace/connectors/search?q=git+hub');
  assert.equal(spaceSearchHref('skills', 'git'), '/marketplace/skills/search?q=git');
});

test('every old address still leads to its space, parameters kept', () => {
  const to = (page: 'capabilities' | 'mcp' | 'skills', query = '') => legacyAreaTarget(page, new URLSearchParams(query));
  assert.equal(to('capabilities'), '/marketplace/skills');
  assert.equal(to('capabilities', 'tab=skills'), '/marketplace/skills');
  assert.equal(to('capabilities', 'tab=mcp'), '/marketplace/connectors');
  assert.equal(to('capabilities', 'tab=mcp&new=1'), '/marketplace/connectors?new=1');
  // A sign-in comes back to the page of its connector.
  assert.equal(to('capabilities', 'oauth=error&id=x&error=nope'), '/marketplace/connectors/item/x?oauth=error&error=nope');
  assert.equal(to('skills'), '/marketplace/skills');
  assert.equal(to('skills', 'new=1'), '/marketplace/skills?new=1');
  assert.equal(to('mcp'), '/marketplace/connectors');
  assert.equal(to('mcp', 'oauth=success&id=linear'), '/marketplace/connectors/item/linear?oauth=success');
  assert.equal(to('mcp', 'oauth=error&error=nope'), '/marketplace/connectors?oauth=error&error=nope');
  // An id never leaves the connectors' own path.
  assert.equal(to('mcp', 'oauth=success&id=..%2F..%2Fsettings'), '/marketplace/connectors/item/..%2F..%2Fsettings?oauth=success');
});
