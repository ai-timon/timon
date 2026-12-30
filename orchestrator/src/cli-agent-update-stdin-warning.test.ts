/**
 * `timon agent create|update` used to take any piped stdin as the system prompt,
 * even next to setting flags. Where stdin is the script itself (`ssh host
 * 'bash -s'`, CI, `while read`), the rest of the script replaced the prompt
 * (#680): next to a setting, stdin is now read only with `--prompt-stdin`, and
 * the CLI says on stderr when the prompt comes from it.
 *
 * HTTP witness on `127.0.0.1:0`, never the daemon of the machine.
 */
import { closeSync, mkdtempSync, openSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import { once } from 'node:events';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { AddressInfo } from 'node:net';
import { spawn } from 'node:child_process';
import { after, test } from 'node:test';
import assert from 'node:assert/strict';

const TIMON = fileURLToPath(new URL('../bin/timon', import.meta.url));
const UPDATE = ['agent', 'update', 'a', '--model', 'new'];
const BARE = ['agent', 'update', 'a'];
const CREATE = ['agent', 'create', 'b'];
const WARNING = /timon: warning: replacing the system prompt of "a"/;
const PROMPT = 'echo "a → b"\n';

const home = mkdtempSync(join(tmpdir(), 'timon-cli-agent-update-stdin-test-'));
after(() => rmSync(home, { recursive: true, force: true }));

interface Seen { method: string; url: string; body: string }

/** `stdin: null` leaves the pipe open, so a CLI that reads it never ends; a
 *  number is a file descriptor the CLI inherits, offset included. */
async function run(args: string[], stdin: string | number | null) {
  const seen: Seen[] = [];
  const server = http.createServer(async (req, res) => {
    req.setEncoding('utf8');
    let body = '';
    for await (const chunk of req) body += chunk;
    seen.push({ method: req.method ?? '', url: req.url ?? '', body });
    // `create` probes a name that must be free.
    const missing = req.method === 'GET' && req.url === '/api/agents/b';
    res.writeHead(missing ? 404 : 200, { 'content-type': 'application/json' });
    res.end(JSON.stringify(missing ? { error: 'agent not found' } : { name: 'a', model: 'old' }));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const { port } = server.address() as AddressInfo;
    const env: NodeJS.ProcessEnv = { ...process.env, TIMON_HOME: home, TIMON_API: `http://127.0.0.1:${port}` };
    delete env.TIMON_API_TOKEN;
    const child = spawn(process.execPath, [TIMON, ...args], {
      env, stdio: [typeof stdin === 'number' ? stdin : 'pipe', 'pipe', 'pipe'],
    });
    const guard = setTimeout(() => child.kill('SIGKILL'), 8_000);
    try {
      child.stdin?.on('error', () => { /* The CLI may close its end first. */ });
      if (typeof stdin === 'string') child.stdin?.end(stdin);
      let stdout = '';
      let stderr = '';
      child.stdout?.setEncoding('utf8').on('data', (chunk: string) => { stdout += chunk; });
      child.stderr?.setEncoding('utf8').on('data', (chunk: string) => { stderr += chunk; });
      const [code, signal] = await once(child, 'close');
      assert.equal(signal, null, `CLI did not exit within the test guard. Stderr: ${stderr}`);
      return { code, stdout, stderr, seen };
    } finally {
      clearTimeout(guard);
    }
  } finally {
    server.close();
    server.closeAllConnections();
  }
}

function posted(seen: Seen[]) {
  const post = seen.find((s) => s.method === 'POST');
  assert.ok(post, 'the full upsert was sent');
  return JSON.parse(post.body) as { system_prompt: string; config?: { model?: string } };
}

function assertModelOnly(r: Awaited<ReturnType<typeof run>>) {
  assert.equal(r.code, 0, r.stderr);
  assert.deepEqual(r.seen.map(({ method }) => method), ['GET', 'PATCH']);
  assert.deepEqual(JSON.parse(r.seen[1]!.body), { model: 'new' });
  assert.equal(r.stderr, '');
}

test('next to a setting, a piped text leaves the prompt alone', async () => {
  for (const stdin of [PROMPT, '', null]) assertModelOnly(await run(UPDATE, stdin));
});

test('next to a setting, the rest of a script stays on stdin', async () => {
  const file = join(home, 'script.sh');
  writeFileSync(file, 'echo "this line must still run"\n');
  const fd = openSync(file, 'r');
  try {
    assertModelOnly(await run(UPDATE, fd));
    assert.equal(readFileSync(fd, 'utf8'), 'echo "this line must still run"\n');
  } finally {
    closeSync(fd);
  }
});

test('a misspelled or empty-valued flag does not open stdin either', async () => {
  for (const extra of [['--modle', 'new'], ['--skills', '']]) {
    const r = await run([...BARE, ...extra], PROMPT);
    assert.equal(r.code, 64, r.stderr);
    assert.match(r.stderr, /nothing to update/);
    assert.deepEqual(r.seen.map(({ method }) => method), ['GET']);
  }
});

for (const extra of [[], ['--json']]) {
  test(`--prompt-stdin replaces the prompt and says so on stderr${extra.length ? ' (--json)' : ''}`, async () => {
    const r = await run([...UPDATE, '--prompt-stdin', ...extra], PROMPT);
    assert.equal(r.code, 0, r.stderr);
    assert.equal(posted(r.seen).system_prompt, PROMPT);
    assert.equal(posted(r.seen).config?.model, 'new');
    assert.match(r.stderr, WARNING);
    assert.ok(r.stderr.includes(`${Buffer.byteLength(PROMPT)} bytes read from stdin`), r.stderr);
    assert.ok(!r.stderr.includes('< /dev/null'), 'the prompt was asked for');
    assert.equal(r.stderr.trimEnd().split('\n').length, 1, 'one line, once');
    assert.deepEqual(JSON.parse(r.stdout), { name: 'a', model: 'old' }, 'stdout stays the daemon answer');
  });
}

test('with the name alone, a piped prompt is still sent, with a warning', async () => {
  for (const extra of [[], ['--json'], ['--restart-missions'], ['--timeout', '5']]) {
    const r = await run([...BARE, ...extra], PROMPT);
    assert.equal(r.code, 0, r.stderr);
    assert.equal(posted(r.seen).system_prompt, PROMPT);
    assert.match(r.stderr, WARNING);
    assert.ok(r.stderr.includes('< /dev/null'), 'the warning says how to keep the prompt');
    assert.equal(r.stderr.trimEnd().split('\n').length, 1, 'one line, once');
  }
});

test('--prompt-stdin refuses a blank pipe before any write', async () => {
  const r = await run([...UPDATE, '--prompt-stdin'], ' \n\t\n');
  assert.equal(r.code, 64);
  assert.match(r.stderr, /empty system prompt/);
  assert.deepEqual(r.seen.map(({ method }) => method), ['GET']);
});

test('--prompt-file does not read stdin, and does not warn', async () => {
  const file = join(home, 'prompt.md');
  writeFileSync(file, 'From the file.\n');
  for (const stdin of ['From the pipe.\n', null]) {
    const r = await run([...UPDATE, '--prompt-file', file], stdin);
    assert.equal(r.code, 0, r.stderr);
    assert.equal(posted(r.seen).system_prompt, 'From the file.\n');
    assert.equal(r.stderr, '');
  }
});

test('--prompt-file and --prompt-stdin together are refused', async () => {
  for (const args of [UPDATE, CREATE]) {
    const r = await run([...args, '--prompt-stdin', '--prompt-file', TIMON], PROMPT);
    assert.equal(r.code, 64, r.stderr);
    assert.match(r.stderr, /give the prompt once/);
    assert.deepEqual(r.seen.map(({ method }) => method), ['GET']);
  }
});

test('create: next to a setting, stdin is not read without --prompt-stdin', async () => {
  for (const stdin of [PROMPT, null]) {
    const r = await run([...CREATE, '--model', 'new'], stdin);
    assert.equal(r.code, 64, r.stderr);
    assert.match(r.stderr, /--prompt-stdin/);
    assert.deepEqual(r.seen.map(({ method }) => method), ['GET']);
  }
});

test('create: the prompt comes from stdin with --prompt-stdin or the name alone', async () => {
  for (const args of [[...CREATE, '--model', 'new', '--prompt-stdin'], CREATE]) {
    const r = await run(args, PROMPT);
    assert.equal(r.code, 0, r.stderr);
    assert.equal(posted(r.seen).system_prompt, PROMPT);
    assert.equal(r.stderr, `timon: system prompt of "b" read from stdin (${Buffer.byteLength(PROMPT)} bytes)\n`);
  }
});

test('the help says when stdin is read', async () => {
  const r = await run(['agent', 'update', '--help'], '');
  assert.equal(r.code, 0, r.stderr);
  assert.match(r.stdout, /--prompt-file PATH \| --prompt-stdin/);
  assert.match(r.stdout, /stdin is read only with/);
  assert.deepEqual(r.seen, [], 'the help contacts nothing');
});
