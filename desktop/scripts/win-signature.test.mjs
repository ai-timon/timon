import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  checkWindowsSignatures, electronBuilderSignArgs, signScript, signatureProblems, winSigningConfig,
} from './win-signature.mjs';

const ENV = { TIMON_WIN_SIGN_ENDPOINT: 'https://example.codesigning.azure.net/', TIMON_WIN_SIGN_ACCOUNT: 'account', TIMON_WIN_SIGN_PROFILE: 'profile' };
const signed = (path, over = {}) => ({ path, status: 'Valid', subject: 'CN=Timon, O=Timon, C=FR', timestamped: true, ...over });

test('signing settings are all or nothing', () => {
  assert.equal(winSigningConfig({}), null);
  assert.deepEqual(winSigningConfig(ENV), { endpoint: ENV.TIMON_WIN_SIGN_ENDPOINT, account: 'account', profile: 'profile' });
  assert.throws(() => winSigningConfig({ TIMON_WIN_SIGN_ACCOUNT: 'account' }), /go together/);
});

test('electron-builder gets the four required signing options', () => {
  assert.deepEqual(electronBuilderSignArgs(winSigningConfig(ENV)), [
    '--config.win.azureSignOptions.publisherName=Timon',
    `--config.win.azureSignOptions.endpoint=${ENV.TIMON_WIN_SIGN_ENDPOINT}`,
    '--config.win.azureSignOptions.codeSigningAccountName=account',
    '--config.win.azureSignOptions.certificateProfileName=profile',
  ]);
});

test('the signing script timestamps, and quotes the path as a literal', () => {
  const script = signScript("C:\\a'b\\x.exe", winSigningConfig(ENV));
  assert.match(script, /-TimestampRfc3161 'http:\/\/timestamp\.acs\.microsoft\.com'/);
  assert.match(script, /-Files 'C:\\a''b\\x\.exe'$/);
});

test('an unsigned, untimestamped or foreign executable is a problem; node.exe keeps its own publisher', () => {
  const files = ['a.exe', 'b.exe', 'c.exe', join('r', 'node.exe'), 'd.exe'];
  const report = [
    signed('a.exe', { status: 'NotSigned', subject: '' }),
    signed('b.exe', { timestamped: false }),
    signed('c.exe', { subject: 'CN=Somebody, O=Somebody' }),
    signed(join('r', 'node.exe'), { subject: 'CN=OpenJS Foundation, O=OpenJS Foundation' }),
  ];
  const problems = signatureProblems(report, files);
  assert.equal(problems.length, 4);
  assert.match(problems[0], /a\.exe: signature NotSigned/);
  assert.match(problems[1], /b\.exe: not timestamped/);
  assert.match(problems[2], /c\.exe: signed by CN=Somebody/);
  assert.match(problems[3], /d\.exe: no signature was read/);
});

test('the check covers the installers and every executable of the unpacked app', () => {
  const work = mkdtempSync(join(tmpdir(), 'timon-win-sign-'));
  try {
    mkdirSync(join(work, 'win-unpacked', 'resources'), { recursive: true });
    for (const file of ['Setup.exe', join('win-unpacked', 'Timon.exe'), join('win-unpacked', 'resources', 'helper.exe')]) writeFileSync(join(work, file), '');
    assert.equal(checkWindowsSignatures(work, ['Setup.exe'], (files) => files.map((path) => signed(path))), 3);
    assert.throws(() => checkWindowsSignatures(work, ['Setup.exe'], (files) => files.map((path) => signed(path, { status: 'NotSigned' }))), /signed Windows package is required/);
    assert.throws(() => checkWindowsSignatures(work, [], () => []), /cannot check/);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
});
