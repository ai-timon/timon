import assert from 'node:assert/strict';
import test from 'node:test';
import { levelAfter, parseComputerUseProposal } from './computer-use-proposals';

const payload = { agent: 'support.tim', level: 'write', before: { level: 'read', machine: { id: null, name: null } }, expiresAt: 5 };

test('a stored proposal is read, and anything else is not', () => {
  assert.deepEqual(parseComputerUseProposal(payload), payload);
  assert.equal(parseComputerUseProposal({ ...payload, before: null }), null);
  assert.equal(parseComputerUseProposal({ ...payload, before: { level: true } }), null);
  assert.equal(parseComputerUseProposal({ ...payload, level: 'admin' }), null, 'an unknown level is never drawn as another one');
  assert.equal(parseComputerUseProposal('x'), null);
});

test('a card that asked for applications one by one no longer reads as a proposal', () => {
  assert.equal(parseComputerUseProposal({
    agent: 'support.tim', addApps: [{ app: 'Discord', mode: 'foreground' }], removeApps: [], enable: true,
    before: { enabled: true, apps: [], defaultMode: 'foreground' }, expiresAt: 5,
  }), null);
});

test('the level after is the one asked for, or the unchanged one when only the computer changes', () => {
  assert.equal(levelAfter(parseComputerUseProposal(payload)!), 'write');
  const machineOnly = parseComputerUseProposal({ agent: 'support.tim', machine: { id: 'dev-1', name: 'Mac' }, before: payload.before, expiresAt: 5 })!;
  assert.equal(levelAfter(machineOnly), 'read');
  assert.deepEqual(machineOnly.machine, { id: 'dev-1', name: 'Mac' });
  assert.deepEqual(machineOnly.before.machine, { id: null, name: null });
});
