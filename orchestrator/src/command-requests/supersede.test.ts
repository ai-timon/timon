/**
 * Two conversations often propose the same command (the same rebuild). Once the
 * person ran or pasted it from one card, the others still pending would run it
 * again, or bring back an older state: they close as superseded.
 */
import { createTestAccount } from '../../tests/helpers/accounts.js';
import '../test-home.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tmpdir } from 'node:os';

await import('../../tests/helpers/paid-license.js');

const { dbApi } = await import('../db.js');
const { bus } = await import('../bus.js');
const { upsertAgent } = await import('../agent.js');
const { startNotificationResolver } = await import('../notifications.js');
const {
  cardReply, commandRequestView, createCommandRequest, expectLateAnswer, reportCommandRun, resolveCommandRequest, waitForDecision,
} = await import('./requests.js');

const stopResolver = startNotificationResolver();
test.after(() => stopResolver());

const owner = createTestAccount(dbApi, { email: 'owner@example.com', name: 'owner', passwordHash: 'x', isSuperadmin: true });
const other = createTestAccount(dbApi, { email: 'other@example.com', name: 'other', passwordHash: 'x', isSuperadmin: false });
for (const [name, project] of [['alpha.coder', 'alpha'], ['alpha.lead', 'alpha'], ['beta.coder', 'beta']] as const) {
  upsertAgent({ name, system_prompt: 'witness', config: { backend: 'claude', project, cwd: tmpdir(), skills: [], mcp_servers: [] } });
}

let seq = 0;
/** A card waiting in a mission of its own. A command unique to its test keeps the tests apart. */
function card(command: string, agent = 'alpha.coder', ownerId = owner.id) {
  const missionId = `m-twin-${++seq}`;
  dbApi.createMission(missionId, agent, 'work', undefined, ownerId);
  return createCommandRequest({
    id: crypto.randomUUID(), mission: dbApi.getMission(missionId)!, owner: dbApi.getUserById(ownerId)!, command, model: 'mcp-bridge',
  });
}

const statusOf = (id: string): string => dbApi.getCommandRequest(id)!.status;
const supersededBy = (id: string): string | null => dbApi.getCommandRequest(id)!.superseded_by;

test('pasting a card closes the identical one pending in another mission, and tells its agent', () => {
  const first = card('npm run build');
  const twin = card('npm run build', 'alpha.lead');
  const otherCommand = card('npm run lint');
  const otherProject = card('npm run build', 'beta.coder');
  const otherOwner = card('npm run build', 'alpha.coder', other.id);
  expectLateAnswer(twin.id);

  const events: Array<{ missionId?: string; payload?: Record<string, unknown> }> = [];
  const listen = (ev: { kind: string; type?: string; missionId?: string; payload?: Record<string, unknown> }) => {
    if (ev.kind === 'event' && ev.type === 'command_request_resolved') events.push(ev);
  };
  const told: Array<[string, string]> = [];
  bus.on('event', listen);
  try {
    assert.ok(resolveCommandRequest(first.id, 'paste', 'ui_card_paste', { deliver: (m, text) => told.push([m, text]) }).ok);
  } finally {
    bus.off('event', listen);
  }

  assert.equal(statusOf(twin.id), 'deny');
  assert.equal(supersededBy(twin.id), first.id);
  for (const untouched of [otherCommand, otherProject, otherOwner]) assert.equal(statusOf(untouched.id), 'pending');

  const expected = { missionId: first.mission_id, missionTitle: first.mission_title };
  assert.deepEqual(commandRequestView(dbApi.getCommandRequest(twin.id)!).supersededBy, expected);
  const event = events.find((e) => e.missionId === twin.mission_id)!;
  assert.deepEqual(event.payload?.supersededBy, expected, 'the other conversation learns it live');
  assert.equal(event.payload?.origin, 'superseded');
  assert.deepEqual(told.map(([m]) => m), [twin.mission_id]);
  assert.match(told[0]![1], /already ran it.*Do not run it/);

  const anchors = dbApi.listActiveNotifications('action_required').map((n) => n.anchor);
  assert.ok(!anchors.includes(twin.id), 'its notification is closed');
  for (const decision of ['paste', 'allow'] as const) {
    assert.deepEqual(resolveCommandRequest(twin.id, decision, 'ui_card', { permissionModel: () => 'mcp-bridge' }),
      { ok: false, error: 'already_decided' }, `no one-click ${decision} left`);
  }
  assert.deepEqual(reportCommandRun(twin.id, 'out', 'ui_card_done'), { ok: false, error: 'already_decided' });
});

test('an agent still waiting in its call hears its card was superseded', async () => {
  const first = card('make install');
  const twin = card('make install');
  const waiting = waitForDecision(twin.id, 10_000);
  assert.ok(resolveCommandRequest(first.id, 'paste', 'ui_card_paste').ok);
  const row = (await waiting)!;
  assert.equal(row.superseded_by, first.id);
  assert.match(cardReply(row), /closed/);
});

test('dismissing a card leaves its twins pending', () => {
  const first = card('make dismissed');
  const twin = card('make dismissed');
  assert.ok(resolveCommandRequest(first.id, 'deny', 'ui_card_deny').ok);
  assert.equal(statusOf(twin.id), 'pending');
});

test('a command that moves to an absolute folder itself is the same from any project', () => {
  const command = 'cd /srv/app && npm run build';
  const first = card(command);
  const elsewhere = card(command, 'beta.coder');
  assert.ok(resolveCommandRequest(first.id, 'paste', 'ui_card_paste').ok);
  assert.equal(supersededBy(elsewhere.id), first.id);
});

test('an Allow in a mission with a folder of its own only ran a relative command there', () => {
  const allowed = card('npm run generate');
  dbApi.setMissionCwdOverride(allowed.mission_id, tmpdir());
  const twin = card('npm run generate');
  // The agent waiting in its call is what keeps "Allow" offered.
  void waitForDecision(allowed.id, 10_000);
  assert.ok(resolveCommandRequest(allowed.id, 'allow', 'ui_card_allow').ok);
  assert.equal(statusOf(twin.id), 'pending');

  const pasted = card('npm run generate');
  assert.ok(resolveCommandRequest(pasted.id, 'paste', 'ui_card_paste').ok);
  assert.equal(supersededBy(twin.id), pasted.id, 'a paste lands in the project terminal');
});

test('"I ran it" also closes the twins raised since the paste', () => {
  const first = card('make deploy');
  assert.ok(resolveCommandRequest(first.id, 'paste', 'ui_card_paste').ok);
  const later = card('make deploy');
  assert.equal(statusOf(later.id), 'pending');
  assert.ok(reportCommandRun(first.id, 'done', 'ui_card_done', { deliver: () => {} }).ok);
  assert.equal(supersededBy(later.id), first.id);
});
