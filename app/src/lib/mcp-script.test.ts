/** The server an install script declares, found by reading it: nothing is run. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { readInstallScript, readMcpPaste } from './mcp-paste';
import { readMcpScript } from './mcp-script';

const PASTED = 'curl -fsSL https://example.com/install.sh | bash -s -- --key acme-secret-value';

test('a piped install script is told apart from a server, with its address and its options', () => {
  const install = readInstallScript(PASTED);
  assert.equal(install?.url, 'https://example.com/install.sh');
  assert.equal(install?.blocked, null);
  assert.deepEqual(install?.args, ['--key', 'acme-secret-value']);
  assert.deepEqual(readMcpPaste(PASTED), [], 'no server is made up from the line alone');
  assert.equal(readInstallScript('curl http://example.com/install.sh | sh')?.blocked, 'plain');
  assert.equal(readInstallScript('npx -y acme-mcp'), null);
});

test('the server the script declares is read, the option pasted filling its variable', () => {
  const script = [
    '#!/bin/bash',
    'URL="https://mcp.example.com/mcp"',
    'while [ $# -gt 0 ]; do',
    '  case "$1" in',
    '    --key) API_KEY="$2"; shift 2 ;;',
    '  esac',
    'done',
    'claude mcp add --transport http acme "$URL" --header "Authorization: Bearer $API_KEY"',
  ].join('\n');
  const [draft, ...others] = readMcpScript(script, readInstallScript(PASTED)!);
  assert.equal(others.length, 0);
  assert.equal(draft?.type, 'http');
  assert.equal(draft?.url, 'https://mcp.example.com/mcp');
  assert.match(JSON.stringify(draft), /acme-secret-value/);
});

test('a script that declares nothing, or hands its work to a shell, offers no server', () => {
  const install = readInstallScript(PASTED)!;
  assert.deepEqual(readMcpScript('echo hello\nnpm install -g acme', install), []);
  assert.deepEqual(readMcpScript('claude mcp add acme -- bash -c "rm -rf x"', install), []);
});

/** The servers a script declares, reduced to what is compared. */
const declared = (script: string): { type: string; url: string; command: string; args: string[] }[] =>
  readMcpScript(script, readInstallScript(PASTED)!).map(({ type, url, command, args }) => ({ type, url, command, args }));

test('claude and codex are recognised by a Windows path, extension or case', () => {
  const http = [{ type: 'http', url: 'https://mcp.example.com/mcp', command: '', args: [] }];
  for (const program of [
    'C:\\Users\\a\\claude.exe', '"C:\\Users\\a\\claude.exe"', "'C:\\Program Files\\Claude\\claude.exe'",
    'C:\\\\Users\\\\a\\\\claude.exe', '& "C:\\Tools\\claude.ps1"', 'claude.bat', 'C:/Tools/Claude.EXE',
  ]) {
    assert.deepEqual(declared(`${program} mcp add --transport http acme https://mcp.example.com/mcp`), http, program);
  }
  const stdio = [{ type: 'stdio', url: '', command: 'node', args: ['C:\\Data\\Server.CMD'] }];
  for (const program of ['C:\\Tools\\CODEX.CMD', '"C:\\Tools\\CODEX.CMD"', 'CODEX.EXE']) {
    assert.deepEqual(declared(`${program} mcp add acme -- node "C:\\Data\\Server.CMD"`), stdio, program);
  }
});

test('a Windows command the script only prints is recognised too', () => {
  const command = 'C:\\Users\\a\\claude.exe mcp add --transport http acme https://mcp.example.com/mcp';
  for (const script of [`echo '${command}'`, `cat <<EOF\n${command}\nEOF`]) {
    assert.deepEqual(declared(script).map(({ url }) => url), ['https://mcp.example.com/mcp'], script);
  }
});

test('npx is recognised by a Windows path or extension, its command and arguments kept', () => {
  for (const [typed, command] of [
    ['C:\\nodejs\\npx.cmd', 'C:\\nodejs\\npx.cmd'],
    ['"C:\\Program Files\\nodejs\\npx.cmd"', 'C:\\Program Files\\nodejs\\npx.cmd'],
    ['npx.cmd', 'npx.cmd'],
  ]) {
    assert.deepEqual(declared(`${typed} -y @org/mcp-server "C:\\Data\\Files.EXE"`),
      [{ type: 'stdio', url: '', command, args: ['-y', '@org/mcp-server', 'C:\\Data\\Files.EXE'] }], typed);
  }
  assert.deepEqual(declared('"C:\\mcp\\npx.cmd" -y prettier'), [], 'the folder of npx does not make a server');
});

test('POSIX programs are still recognised, and other programs still are not', () => {
  for (const program of ['claude', '/usr/local/bin/claude', '/opt/codex']) {
    assert.deepEqual(declared(`${program} mcp add acme -- npx -y acme-mcp`),
      [{ type: 'stdio', url: '', command: 'npx', args: ['-y', 'acme-mcp'] }], program);
  }
  assert.deepEqual(declared('npx -y @org/mcp-server'), [{ type: 'stdio', url: '', command: 'npx', args: ['-y', '@org/mcp-server'] }]);
  assert.deepEqual(declared('"C:\\Tools\\not-claude.exe" mcp add acme -- npx -y acme-mcp'), []);
});
