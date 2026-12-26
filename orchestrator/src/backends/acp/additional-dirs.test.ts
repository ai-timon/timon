/**
 * The agent's extra folders as an ACP session's `additionalDirectories`: only the `write` ones, absolute
 * and normalised, under either system's rules; and the capability read as the agent announced it.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { posix, win32 } from 'node:path';
import { acpAdditionalDirectories, announcedAdditionalDirectories } from './additional-dirs.js';

test('only the write folders are handed over: a read one never joins the agent\'s workspace', () => {
  assert.deepEqual(acpAdditionalDirectories([
    { path: '/srv/shared', mode: 'write' },
    { path: '/srv/reference', mode: 'read' },
  ], posix), ['/srv/shared']);
  assert.deepEqual(acpAdditionalDirectories([{ path: '/srv/reference', mode: 'read' }], posix), []);
  assert.deepEqual(acpAdditionalDirectories(undefined, posix), []);
});

test('POSIX paths come out resolved, without a trailing slash, each once', () => {
  assert.deepEqual(acpAdditionalDirectories([
    { path: '/home/someone/work/../notes/', mode: 'write' },
    { path: '/home/someone/notes', mode: 'write' },
    { path: '/tmp//scratch/.', mode: 'write' },
  ], posix), ['/home/someone/notes', '/tmp/scratch']);
});

test('Windows paths come out resolved with their drive, UNC shares included', () => {
  assert.deepEqual(acpAdditionalDirectories([
    { path: 'C:\\Users\\someone\\work\\..\\notes\\', mode: 'write' },
    { path: 'C:/Users/someone/notes', mode: 'write' },
    { path: '\\\\server\\share\\docs', mode: 'write' },
    { path: 'D:\\reference', mode: 'read' },
  ], win32), ['C:\\Users\\someone\\notes', '\\\\server\\share\\docs']);
});

test('a relative path is dropped, never resolved against the daemon\'s own folder', () => {
  assert.deepEqual(acpAdditionalDirectories([{ path: 'notes', mode: 'write' }], posix), []);
  assert.deepEqual(acpAdditionalDirectories([{ path: 'notes\\x', mode: 'write' }, { path: 'C:notes', mode: 'write' }], win32), []);
});

test('the capability counts only when the agent announced it as the protocol writes it', () => {
  assert.equal(announcedAdditionalDirectories({ agentCapabilities: { sessionCapabilities: { additionalDirectories: {} } } }), true);
  assert.equal(announcedAdditionalDirectories({ agentCapabilities: { sessionCapabilities: { resume: {} } } }), false);
  assert.equal(announcedAdditionalDirectories({ agentCapabilities: { sessionCapabilities: { additionalDirectories: null } } }), false);
  assert.equal(announcedAdditionalDirectories({ agentCapabilities: { sessionCapabilities: { additionalDirectories: true } } }), false);
  assert.equal(announcedAdditionalDirectories({ agentCapabilities: {} }), false);
  assert.equal(announcedAdditionalDirectories({}), false);
});
