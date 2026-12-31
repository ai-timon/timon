import assert from 'node:assert/strict';
import test from 'node:test';
import { initials, nodeCaption, nodeInitials, nodeName, truncate } from './graph-labels';

test("a project's orchestrator is captioned by its project, once", () => {
  const lead = { id: 'web-shop.main', kind: 'orchestrator', project: 'web-shop' };
  assert.equal(nodeCaption(lead), 'web-shop');
  assert.equal(nodeInitials(lead), 'WS');
});

test('a role keeps its full name, the main agent and a pole theirs', () => {
  assert.equal(nodeCaption({ id: 'timon.coder', kind: 'coder', project: 'timon' }), 'timon.coder');
  assert.equal(nodeCaption({ id: '_main.perso', kind: 'orchestrator', isMain: true, project: 'perso' }), '_main.perso');
  assert.equal(nodeCaption({ id: 'workspace:design-studio', kind: 'workspace', pole: { name: 'Design Studio' } }), 'Design Studio');
  assert.equal(nodeInitials({ id: 'workspace:design-studio', kind: 'workspace', pole: { name: 'Design Studio' } }), 'DS');
});

test("a lead-less project's node is captioned by the project's name", () => {
  const group = { id: 'project:web-shop', kind: 'workspace', projectGroup: { name: 'Web Shop' } };
  assert.equal(nodeCaption(group), 'Web Shop');
  assert.equal(nodeInitials(group), 'WS');
  assert.equal(nodeName(group), 'Web Shop');
});

test('long captions are cut, initials never exceed two letters', () => {
  assert.equal(truncate('timon.workflow-architect'), 'timon.workflow-ar…');
  assert.equal(truncate('timon.workflow-architect').length, 18);
  assert.equal(initials('_main.perso'), 'MP');
  assert.equal(initials('timon'), 'TI');
  assert.equal(initials('...'), '?');
});

test('an agent the user named is captioned by that name, its project orchestrator included', () => {
  const named = { id: 'web-shop.main', kind: 'orchestrator', project: 'web-shop', displayName: 'Ada (v2) 🚀' };
  assert.equal(nodeCaption(named), 'Ada (v2) 🚀');
  assert.equal(nodeInitials(named), 'AV');
  assert.equal(nodeName(named), 'Ada (v2) 🚀');
  assert.equal(nodeName({ id: 'timon.coder', kind: 'coder' }), 'timon.coder');
  assert.equal(nodeInitials({ id: 'x', kind: 'coder', displayName: '马斯克' }), '马斯');
});

test('initials keep the accent of a decomposed (NFD) name', () => {
  assert.equal(initials('E\u0301lodie'), '\u00c9L');
  assert.equal(initials('E\u0301lodie Martin'), '\u00c9M');
  assert.equal(initials('\u00c9lodie Martin'), '\u00c9M');
  // No precomposed letter exists for this pair: the mark stays with its base.
  assert.equal(initials('x\u0301yz'), 'X\u0301Y');
});

test('a caption with no room is empty, never cut from the end', () => {
  assert.equal(truncate('abc', 0), '');
  assert.equal(truncate('abc', -2), '');
  assert.equal(truncate('abc', 1), '\u2026');
  assert.equal(truncate('abc', 2), 'a\u2026');
  assert.equal(truncate('abc', 3), 'abc');
});

test('a caption is cut between graphemes: accents and joined emoji stay whole', () => {
  assert.equal(truncate('e\u0301e\u0301e\u0301', 3), 'e\u0301e\u0301e\u0301');
  assert.equal(truncate('e\u0301e\u0301e\u0301', 2), 'e\u0301\u2026');
  const technician = '\u{1F469}\u200D\u{1F4BB}';
  assert.equal(truncate(technician.repeat(3), 2), `${technician}\u2026`);
});

test('a caption is cut between characters, never inside an emoji', () => {
  const cut = truncate(`${'🚀'.repeat(20)}`);
  assert.equal([...cut].length, 18);
  assert.equal(cut, `${'🚀'.repeat(17)}…`);
});
