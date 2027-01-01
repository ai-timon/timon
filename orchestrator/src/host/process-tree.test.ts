/**
 * `process-tree`: the table is read from the real OS on the platform under
 * test, the parsers and the tree walk are checked on fixed input for the others.
 */
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, win32 } from 'node:path';
import { spawn } from 'node:child_process';
import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.TIMON_HOME = mkdtempSync(join(tmpdir(), 'timon-process-tree-'));
const {
  backgroundDescendants, cliBaseline, isLanguageServer, parsePsArgs, cliProcessPid, descendantsOf,
  parseCimCsv, parseProcStat, parsePsOutput, parseTasklistCsv, processImage, readProcessTable,
} = await import('./process-tree.js');
const { getHost } = await import('./index.js');

const proc = (pid: number, ppid: number, name = 'x') => ({ pid, ppid, name });

test('parseProcStat reads the fields after the last parenthesis of comm', () => {
  assert.deepEqual(parseProcStat('4242 (node) S 17 4242 4242 0 -1'), proc(4242, 17, 'node'));
  assert.deepEqual(parseProcStat('9 (a (b) c) R 3 9 9'), proc(9, 3, 'a (b) c'));
  assert.equal(parseProcStat('garbage'), null);
});

test('parsePsOutput keeps the base name of a path with spaces', () => {
  const out = parsePsOutput('  1     0 /sbin/launchd\n 501   1 /Applications/Some App/bin/helper\nnot a row\n');
  assert.deepEqual(out, [proc(1, 0, 'launchd'), proc(501, 1, 'helper')]);
});

test('parseCimCsv skips the header and rows it cannot read', () => {
  const csv = '"ProcessId","ParentProcessId","Name"\r\n"10","4","cmd.exe"\r\n"11","10","node.exe"\r\n';
  assert.deepEqual(parseCimCsv(csv), [proc(10, 4, 'cmd.exe'), proc(11, 10, 'node.exe')]);
});

test('parseCimCsv reads the null and multi-line command lines PowerShell 5.1 writes', () => {
  const csv = '\uFEFF"ProcessId","ParentProcessId","Name","CommandLine"\r\n'
    + '"4","0","System",\r\n'
    + '"10","4","powershell.exe","powershell -Command ""a, b""\r\nWrite-Host ""c""\n""5"",""6"",""x"""\r\n'
    + '"11","10","node.exe","node x.js"\r\n';
  assert.deepEqual(parseCimCsv(csv), [
    proc(4, 0, 'System'),
    { ...proc(10, 4, 'powershell.exe'), cmd: 'powershell -Command "a, b"\r\nWrite-Host "c"\n"5","6","x"' },
    { ...proc(11, 10, 'node.exe'), cmd: 'node x.js' },
  ]);
});

test('parseCimCsv reads a BOM without a header, an unquoted header, and a cut or blank end', () => {
  const row = '"10","4","cmd.exe","cmd"\r\n';
  const expected = [{ ...proc(10, 4, 'cmd.exe'), cmd: 'cmd' }];
  assert.deepEqual(parseCimCsv(`\uFEFF${row}`), expected);
  assert.deepEqual(parseCimCsv(`ProcessId,ParentProcessId,Name,CommandLine\r\n${row}`), expected);
  assert.deepEqual(parseCimCsv(row.trimEnd()), expected, 'no final line break');
  for (const tail of ['\r\n\r\n', '"11"', '"11","10",', '"11","10","no', '"11","10","node.exe","node -e ""a\r\nb']) {
    assert.deepEqual(parseCimCsv(row + tail), expected, JSON.stringify(tail));
  }
  assert.deepEqual(parseCimCsv(''), []);
});

test('readProcessTable gives the Windows table room for long command lines', async () => {
  let maxBuffer: number | undefined;
  const table = await readProcessTable({
    platform: 'win32',
    execAsync: async (_name, _args, opts) => {
      maxBuffer = opts?.maxBuffer;
      return { code: 0, stdout: '"4","0","System",\r\n', stderr: '' };
    },
  });
  assert.deepEqual(table, [proc(4, 0, 'System')]);
  assert.equal(maxBuffer, 16 * 1024 * 1024);
});

test('descendantsOf walks the whole subtree and survives a cycle', () => {
  const table = [proc(2, 1), proc(3, 2), proc(4, 3), proc(5, 99), proc(1, 4)];
  assert.deepEqual(descendantsOf(table, 1).map((p) => p.pid).sort(), [2, 3, 4]);
});

test('cliProcessPid goes through a Windows cmd.exe shim, and only there', () => {
  const table = [proc(10, 1, 'cmd.exe'), proc(11, 10, 'node.exe'), proc(12, 11, 'bash.exe')];
  assert.equal(cliProcessPid(table, 10, 'win32'), 11);
  assert.equal(cliProcessPid(table, 10, 'linux'), 10);
  // cmd.exe with two children is not a shim: it stays the root.
  assert.equal(cliProcessPid([...table, proc(13, 10, 'conhost.exe')], 10, 'win32'), 10);
});

test('cliProcessPid goes through timon-job-run.exe, past its conhost.exe and a cmd.exe shim', () => {
  const direct = [proc(10, 1, 'timon-job-run.exe'), proc(11, 10, 'conhost.exe'), proc(12, 10, 'node.exe')];
  assert.equal(cliProcessPid(direct, 10, 'win32'), 12);
  assert.equal(cliProcessPid(direct, 10, 'linux'), 10);
  assert.equal(cliProcessPid([proc(10, 1, 'Timon-Job-Run.EXE'), proc(12, 10, 'node.exe')], 10, 'win32'), 12);

  const shim = [
    proc(10, 1, 'timon-job-run.exe'), proc(11, 10, 'conhost.exe'), proc(12, 10, 'cmd.exe'),
    proc(13, 12, 'node.exe'), proc(14, 13, 'node.exe'),
  ];
  assert.equal(cliProcessPid(shim, 10, 'win32'), 13);

  // The program has not started, or it cannot be told which child it is.
  assert.equal(cliProcessPid(direct.slice(0, 2), 10, 'win32'), 10);
  assert.equal(cliProcessPid([...direct, proc(15, 10, 'claude.exe')], 10, 'win32'), 10);
  // Recycled pids that loop must not hang the walk.
  assert.ok([10, 11].includes(cliProcessPid([proc(10, 11, 'timon-job-run.exe'), proc(11, 10, 'cmd.exe')], 10, 'win32')));
});

test('a background job of a CLI started by timon-job-run.exe is seen', () => {
  for (const shim of [false, true]) {
    const table = [
      proc(10, 1, 'timon-job-run.exe'), proc(11, 10, 'conhost.exe'),
      ...(shim ? [proc(12, 10, 'cmd.exe')] : []),
      proc(20, shim ? 12 : 10, 'node.exe'), proc(21, 20, 'node.exe'),
    ];
    const cli = cliProcessPid(table, 10, 'win32');
    const baseline = cliBaseline(table, cli);
    assert.deepEqual(baseline, [21], 'the MCP server, not the CLI itself');
    assert.deepEqual(backgroundDescendants(table, cli, baseline), []);
    const later = [...table, proc(30, 20, 'bash.exe'), proc(31, 30, 'npm.exe'), proc(22, 21, 'chrome.exe')];
    assert.deepEqual(backgroundDescendants(later, cli, baseline).map((p) => p.pid).sort(), [30, 31]);
  }
});

test('backgroundDescendants ignores the CLI baseline and everything under it', () => {
  const cli = 100;
  const table = [
    proc(cli, 1, 'claude'),
    proc(101, cli, 'npm'), proc(102, 101, 'sh'), proc(103, 102, 'chrome-devtools-mcp'),
    proc(104, cli, 'node'),
  ];
  const baseline = cliBaseline(table, cli);
  assert.deepEqual(backgroundDescendants(table, cli, baseline), [], 'plumbing only');

  // A tool shell appears after the baseline, plus what MCP plumbing spawns later.
  const later = [...table, proc(200, cli, 'bash'), proc(201, 200, 'npm'), proc(202, 201, 'node'), proc(105, 103, 'chrome')];
  assert.deepEqual(
    backgroundDescendants(later, cli, baseline).map((p) => p.pid).sort(),
    [200, 201, 202],
  );
});

test('readProcessTable sees a real grandchild under this process', async () => {
  const child = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 60000)'], { stdio: 'ignore' });
  try {
    assert.ok(child.pid);
    const table = await readProcessTable(getHost());
    assert.ok(table.length > 0, 'the table is not empty');
    assert.ok(descendantsOf(table, process.pid).some((p) => p.pid === child.pid));
  } finally {
    child.kill('SIGKILL');
  }
});

test('an unreadable table is an empty one, never an error', async () => {
  const table = await readProcessTable({
    platform: 'darwin',
    execAsync: async () => { throw new Error('ps: not found'); },
  });
  assert.deepEqual(table, []);
});

test('parseTasklistCsv reads image and pid, and skips the localized "no task" notice', () => {
  const out = [
    '"grepai.exe","4242","Console","1","12 345 K"',
    '"node.exe","17","Services","0","1 644 Ko"',
    'INFO: No tasks are running which match the specified criteria.',
    '',
  ].join('\r\n');
  assert.deepEqual(parseTasklistCsv(out), [{ pid: 4242, name: 'grepai.exe' }, { pid: 17, name: 'node.exe' }]);
});

test('processImage asks tasklist for that pid only, and says null when the list is unreadable', () => {
  const calls: string[][] = [];
  const answering = (stdout: string, code = 0) => ({
    platform: 'win32' as const,
    exec: (name: string, args: string[]) => { calls.push([name, ...args]); return { code, stdout, stderr: '' }; },
  });
  assert.equal(processImage(answering('"grepai.exe","10","Console","1","1 K"\r\n'), 10), 'grepai.exe');
  assert.deepEqual(calls[0], ['tasklist', '/FI', 'PID eq 10', '/FO', 'CSV', '/NH']);
  assert.equal(processImage(answering('INFO: No tasks are running which match the specified criteria.\r\n'), 10), '');
  assert.equal(processImage(answering('', 1), 10), null);
  assert.equal(processImage({ platform: 'win32', exec: () => { throw new Error('no tasklist'); } }, 10), null);
});

test('processImage reads the base name from ps elsewhere, and an empty answer for a gone pid', () => {
  const answering = (stdout: string, code = 0) => ({
    platform: 'darwin' as const,
    exec: () => ({ code, stdout, stderr: '' }),
  });
  assert.equal(processImage(answering('/opt/homebrew/bin/grepai\n'), 10), 'grepai');
  assert.equal(processImage(answering('', 1), 10), '');
  assert.equal(processImage(answering('', 2), 10), null);
});

test('processImage names this very process', { skip: process.platform === 'linux' && 'Linux reads /proc, not this' }, () => {
  const image = process.platform === 'win32' ? win32.basename(process.execPath) : basename(process.execPath);
  const name = processImage(getHost(), process.pid);
  assert.equal(name?.toLowerCase(), image.toLowerCase());
});

const withCmd = (pid: number, ppid: number, name: string, cmd: string) => ({ pid, ppid, name, cmd });

test('a lazily started language server is plumbing, on Windows with its wrappers', () => {
  const cli = 100;
  const base = [proc(cli, 1, 'node.exe'), proc(101, cli, 'node.exe')];
  const baseline = cliBaseline(base, cli);
  const table = [
    ...base,
    withCmd(300, cli, 'cmd.exe', 'C:\\Windows\\system32\\cmd.exe /d /s /c pyright-langserver.cmd --stdio'),
    withCmd(301, 300, 'conhost.exe', '\\??\\C:\\Windows\\system32\\conhost.exe 0x4'),
    withCmd(302, 300, 'node.exe', '"C:\\Program Files\\nodejs\\node.exe" C:\\x\\pyright\\dist\\langserver.index.js --stdio'),
  ];
  assert.deepEqual(backgroundDescendants(table, cli, baseline), []);
});

test('a language server does not hide a real background job beside it', () => {
  const cli = 100;
  const baseline = cliBaseline([proc(cli, 1), proc(101, cli, 'node')], cli);
  const table = [
    proc(cli, 1), proc(101, cli, 'node'),
    withCmd(300, cli, 'pyright-langserver', 'pyright-langserver --stdio'),
    withCmd(400, cli, 'bash', 'bash -c "npm run dev"'), withCmd(401, 400, 'node', 'node server.js'),
  ];
  assert.deepEqual(backgroundDescendants(table, cli, baseline).map((p) => p.pid).sort(), [400, 401]);
});

test('a tool shell running a dev server and a language server stays background work', () => {
  const cli = 100;
  const baseline = cliBaseline([proc(cli, 1), proc(101, cli, 'node')], cli);
  const table = [
    proc(cli, 1), proc(101, cli, 'node'),
    withCmd(400, cli, 'bash', 'bash -c "npm run dev & gopls"'),
    withCmd(401, 400, 'node', 'node server.js'), withCmd(402, 400, 'gopls', 'gopls serve'),
  ];
  assert.deepEqual(backgroundDescendants(table, cli, baseline).map((p) => p.pid).sort(), [400, 401, 402]);
});

test('isLanguageServer is narrow: a mention in an argument or a dev server is not one', () => {
  assert.equal(isLanguageServer(withCmd(1, 0, 'node', 'node /usr/lib/node_modules/typescript-language-server/lib/cli.mjs --stdio')), false, 'script is cli.mjs: by name only');
  assert.equal(isLanguageServer(withCmd(1, 0, 'typescript-language-server', '/usr/bin/node /usr/bin/typescript-language-server --stdio')), true);
  assert.equal(isLanguageServer(withCmd(1, 0, 'node', 'node /opt/pyright/langserver.index.js --stdio')), true);
  assert.equal(isLanguageServer(withCmd(1, 0, 'bash', 'bash -c "npm test -- pyright-langserver"')), false);
  assert.equal(isLanguageServer(withCmd(1, 0, 'node', 'node dev-server.js --stdio')), false);
  assert.equal(isLanguageServer(proc(1, 0, 'gopls')), true);
  assert.equal(isLanguageServer(proc(1, 0, 'node')), false);
});

test('isLanguageServer reads the command behind cmd /c, quoted whole or not', () => {
  const viaCmd = (cmd: string) => isLanguageServer(withCmd(1, 0, 'cmd.exe', cmd));
  for (const cmd of [
    'cmd.exe /d /s /c "C:\\npm\\pyright-langserver.cmd --stdio"',
    'cmd.exe /c node C:\\lsp\\pyright-langserver.js --stdio',
    'cmd.exe /c "C:\\Program Files\\lsp\\pyright-langserver.cmd"',
    'cmd.exe /c "C:\\Program Files\\lsp\\pyright-langserver.cmd" --stdio',
    // `/s /c "<line>"` around a line with quotes of its own.
    'cmd.exe /d /s /c ""C:\\Program Files\\nodejs\\node.exe" "C:\\my lsp\\pyright-langserver.js" --stdio"',
    // The same, as cross-spawn escapes it.
    'cmd.exe /d /s /c "C:\\npm\\pyright-langserver.cmd ^"--stdio^""',
    'cmd.exe /c cmd /c gopls serve',
  ]) assert.equal(viaCmd(cmd), true, cmd);
  for (const cmd of [
    'cmd.exe /c "npm test -- pyright-langserver"',
    'cmd.exe /c "npm test -- C:\\npm\\pyright-langserver.cmd"',
    'cmd.exe /c npm test -- pyright-langserver',
    'cmd.exe /c "C:\\npm\\npm.cmd test src\\pyright-langserver.js"',
    'cmd.exe /c "gopls version & npm run dev"',
    'cmd.exe /c gopls version && npm run dev',
    'cmd.exe /c node -e "pyright-langserver"',
    'cmd.exe /c',
    'cmd.exe',
    'cmd /c cmd /c cmd /c cmd /c gopls',
  ]) assert.equal(viaCmd(cmd), false, cmd);
});

test('isLanguageServer finds the script behind launcher options that take a value', () => {
  const launched = (cmd: string) => isLanguageServer(withCmd(1, 0, 'launcher', cmd));
  for (const cmd of [
    'node --max-old-space-size 4096 /opt/pyright-langserver.js --stdio',
    'node --max-old-space-size=4096 /opt/pyright-langserver.js --stdio',
    'node -r ./hook.js --import tsx /opt/pyright-langserver.js --stdio',
    'node --no-warnings -- /opt/pyright-langserver.js --stdio',
    'python3 -m pylsp',
    'python3 -X utf8 -W ignore -m pylsp',
  ]) assert.equal(launched(cmd), true, cmd);
  for (const cmd of [
    'node -e "pyright-langserver"',
    'node --eval "pyright-langserver"',
    'node -p pyright-langserver',
    'node -r /opt/pyright-langserver.js server.js',
    'node --max-old-space-size 4096 server.js pyright-langserver',
    'node --max-old-space-size',
    'python3 -c pylsp',
    'python3 -m pytest pylsp',
    'python3 - pylsp',
  ]) assert.equal(launched(cmd), false, cmd);
});

test('parseCimCsv reads an optional command line with doubled quotes; parsePsArgs maps pid to args', () => {
  const csv = '"10","4","cmd.exe","cmd /c ""a b"" --stdio"\r\n"11","10","node.exe",""\r\n';
  assert.deepEqual(parseCimCsv(csv), [{ pid: 10, ppid: 4, name: 'cmd.exe', cmd: 'cmd /c "a b" --stdio' }, proc(11, 10, 'node.exe')]);
  assert.equal(parsePsArgs('  5 /usr/bin/foo --x\n').get(5), '/usr/bin/foo --x');
});
