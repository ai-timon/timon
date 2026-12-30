/**
 * A Codex compaction that ends without `turn/completed`: at the deadline or on an
 * early exit, the thread's rollout tells a saved compaction, a confirmed failure
 * and an uncertain outcome apart.
 */
import './test-home.js';
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { appendFileSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compactCodexThread } from '../official-providers/provider-codex/lib/compact.js';

const { bus } = await import('./bus.js');
const { dbApi } = await import('./db.js');
const { MAX_CONVERSATION_MS } = await import('./backends/provider-binary.js');
const { invalidateSettingsCache } = await import('./settings.js');
const { defaultCompactDeps, resetCompactOperations, startCompaction } = await import('./mission-compact.js');
type CompactDeps = import('./mission-compact.js').CompactDeps;
type BusEvent = import('./bus.js').BusEvent;

const THREAD = '01a10087-946e-7220-9cf7-97dbcff8eb4d';
const COMPACTED = `${JSON.stringify({ type: 'compacted', payload: { message: '', replacement_history: [] } })}\n`;
const tokens = (n: number): string => `${JSON.stringify({
  type: 'event_msg',
  payload: { type: 'token_count', info: { last_token_usage: { input_tokens: n }, model_context_window: 258_000 } },
})}\n`;

/** A mission's CODEX_HOME whose thread was already compacted once, before the attempt. */
function codexHome(): { scratch: string; rollout: string } {
  const scratch = mkdtempSync(join(tmpdir(), 'timon-codex-timeout-'));
  const dir = join(scratch, 'sessions', '2026', '12', '30');
  mkdirSync(dir, { recursive: true });
  const rollout = join(dir, `rollout-2026-12-30T10-00-00-${THREAD}.jsonl`);
  writeFileSync(rollout, COMPACTED + tokens(226_000));
  return { scratch, rollout };
}

type Exit = { code: number | null; signal: string | null; timedOut?: true };

/** An app-server that accepts the compaction, then does what `onCompact` says; stopping it makes it exit with 0. */
function appServer(onCompact: (exit: (how: Exit) => void) => void, onStop: () => void = () => {}) {
  return {
    async converse() {
      const listeners = new Set<(chunk: Uint8Array) => void>();
      let exit!: (how: Exit) => void;
      const exited = new Promise<Exit>((resolve) => { exit = resolve; });
      return {
        exited,
        onData(listener: (chunk: Uint8Array) => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
        write(data: string) {
          const { id } = JSON.parse(data) as { id?: number };
          if (id === undefined) return;
          setImmediate(() => {
            for (const listener of listeners) listener(Buffer.from(`${JSON.stringify({ id, result: {} })}\n`));
            if (id === 3) onCompact(exit);
          });
        },
        async stop() { onStop(); exit({ code: 0, signal: null }); },
      };
    },
  };
}

const compact = (binary: unknown, scratch: string, signal?: AbortSignal) =>
  compactCodexThread(binary, { missionId: 'm', sessionId: THREAD, scratch, timeoutMs: 900_000, signal });

beforeEach(() => resetCompactOperations());

test('the conversation deadline is reported as a timeout with its duration, not as an exit with 0', async () => {
  const { scratch } = codexHome();
  const binary = appServer((exit) => { setTimeout(() => exit({ code: 0, signal: null, timedOut: true }), 120); });
  await assert.rejects(compact(binary, scratch), (error: Error) => {
    assert.match(error.message, /^codex compaction timed out after 0\.\d s: no compaction was saved$/);
    return true;
  });
});

test('an early exit keeps its code and is not called a timeout', async () => {
  const { scratch } = codexHome();
  await assert.rejects(compact(appServer((exit) => exit({ code: 0, signal: null })), scratch), (error: Error) => {
    assert.match(error.message, /^codex app-server exited before compaction completed \(0\) after [\d.]+ s: no compaction was saved$/);
    return true;
  });
});

test('a compaction saved in the rollout is a success, on an early exit as at the deadline', async () => {
  for (const timedOut of [undefined, true] as const) {
    const { scratch, rollout } = codexHome();
    const binary = appServer((exit) => {
      appendFileSync(rollout, `{"type":"event_msg","payl\n${COMPACTED}${tokens(9_000)}`);
      exit({ code: 0, signal: null, ...(timedOut ? { timedOut } : {}) });
    });
    assert.deepEqual(await compact(binary, scratch), {
      metadata: { method: 'thread/compact/start', context_compaction: true, pre_tokens: 226_000, post_tokens: 9_000 },
    });
  }
});

test('a rollout that cannot settle it gives an uncertain outcome, never a confirmed failure', async () => {
  const uncertain = /after [\d.]+ s: outcome uncertain/;
  const missing = mkdtempSync(join(tmpdir(), 'timon-codex-timeout-'));
  await assert.rejects(compact(appServer((exit) => exit({ code: 1, signal: null })), missing), uncertain);

  const cut = codexHome();
  await assert.rejects(compact(appServer((exit) => {
    appendFileSync(cut.rollout, COMPACTED.slice(0, 40));
    exit({ code: null, signal: 'SIGKILL' });
  }), cut.scratch), uncertain);

  const rewritten = codexHome();
  await assert.rejects(compact(appServer((exit) => {
    writeFileSync(rewritten.rollout, '');
    exit({ code: 0, signal: null });
  }), rewritten.scratch), uncertain);

  // Another thread's compaction (a sub-agent of the mission) proves nothing about this one.
  const other = codexHome();
  await assert.rejects(compact(appServer((exit) => {
    writeFileSync(other.rollout.replace(THREAD, 'another-thread'), COMPACTED);
    exit({ code: 0, signal: null });
  }), other.scratch), /no compaction was saved/);
});

test('a cancelled compaction stays cancelled, whatever the rollout holds', async () => {
  const { scratch, rollout } = codexHome();
  const controller = new AbortController();
  const binary = appServer(() => {
    appendFileSync(rollout, COMPACTED);
    controller.abort(new Error('mission killed'));
  });
  await assert.rejects(compact(binary, scratch, controller.signal), /mission killed/);
});

/** Runs a whole operation whose hook is the Codex one, with a deadline of `limit` ms. */
async function operation(missionId: string, scratch: string, binary: unknown, limit: number) {
  const recorded: Record<string, unknown>[] = [];
  const deps: CompactDeps = {
    ...defaultCompactDeps(),
    currentLlm: () => ({ agent: 'acme.main', backend: 'codex', model: 'gpt-test', reasoningEffort: null }),
    nativeCompact: () => ({ run: async () => undefined }),
    turnActive: () => false,
    runNativeCompact: (_mission, _backend, _run, _timeoutMs, signal) => compact(binary, scratch, signal),
    record: (_mission, payload) => { recorded.push(payload); },
    timeoutMs: () => limit,
  };
  const ended = new Promise<void>((resolve) => {
    const on = (event: BusEvent): void => {
      if (event.kind !== 'compact_progress' || (event.phase !== 'done' && event.phase !== 'error')) return;
      bus.off(`mission:${missionId}`, on);
      resolve();
    };
    bus.on(`mission:${missionId}`, on);
  });
  startCompaction(missionId, {}, deps);
  await ended;
  return recorded[0]!;
}

test('the operation waits for the verdict at its own deadline: saved while stopping is done, nothing saved is a timeout', async () => {
  const saved = codexHome();
  const done = await operation('m-saved', saved.scratch, appServer(() => {}, () => { appendFileSync(saved.rollout, COMPACTED); }), 300);
  assert.equal(done.outcome, 'done', String(done.error));

  const lost = codexHome();
  const failed = await operation('m-lost', lost.scratch, appServer(() => {}), 300);
  assert.equal(failed.outcome, 'error');
  assert.match(String(failed.error), /^compaction: codex compaction timed out after 0\.\d s: no compaction was saved$/);
});

test('the configured timeout is the one applied, up to the ceiling of a conversation', () => {
  try {
    for (const [set, applied] of [[900_000, 900_000], [MAX_CONVERSATION_MS * 100, MAX_CONVERSATION_MS]] as const) {
      dbApi.setSetting('TIMON_SUMMARY_TIMEOUT_MS', String(set));
      invalidateSettingsCache();
      assert.equal(defaultCompactDeps().timeoutMs(), applied);
    }
  } finally {
    dbApi.deleteSetting('TIMON_SUMMARY_TIMEOUT_MS');
    invalidateSettingsCache();
  }
});
