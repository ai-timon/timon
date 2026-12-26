/** The two channel workers: when they run, with which environment, and what keeps them alive. */
import { existsSync, readdirSync } from 'node:fs';
import type { Host } from '../../../orchestrator/src/host/index.js';
import type { NodeRuntime, TimonConfig } from '../../../orchestrator/src/system-api/workers.js';
import { timon } from './timon.js';

/** The two workers, in Compose order. */
export const WORKERS = ['telegram-poll', 'mission-watcher'] as const;
export type Worker = (typeof WORKERS)[number];

/** A configured channel is a `.json` in `~/.timon/channels/`. With none,
 *  both workers would run idle. */
export function hasChannels(dir = timon.workers.channelsDir): boolean {
  if (!existsSync(dir)) return false;
  return readdirSync(dir).some((f) => f.endsWith('.json'));
}

/**
 * A worker's environment.
 *
 * `{ ...process.env, … }` rather than a minimal object like `web-app`: Node
 * REPLACES the child's environment when `env` is passed, and these workers
 * need `PATH`, `HOME` and above all the bot tokens, which live in variables
 * named by the channel config (`bot_token_env`) — they can't be enumerated
 * from here.
 *
 * The URLs, meanwhile, can't be copied from Compose: `app:3100` and
 * `host.docker.internal:3000` only exist inside the Docker network. On the
 * host, it's the loopback.
 */
export function envOf(cfg: TimonConfig, worker: Worker): NodeJS.ProcessEnv {
  return {
    ...process.env,
    NODE_ENV: 'production',
    TIMON_HOME: timon.workers.home,
    // The bot token may live in the vault; the environment still wins.
    ...timon.workers.botSecretEnv(),
    ...(worker === 'telegram-poll'
      ? { APP_URL: `http://127.0.0.1:${cfg.app.listen.port}` }
      : { ORCHESTRATOR_URL: `http://127.0.0.1:${cfg.daemon.listen.port}`, TIMON_PUBLIC_URL: cfg.app.publicUrl }),
  };
}

/**
 * Launches both workers and keeps them alive. Returns the stop function.
 *
 * Same Node as the app server: a packaged daemon hands its own Electron
 * binary (`ELECTRON_RUN_AS_NODE`), because a tester's machine often has no
 * `node` on its PATH — the workers never started there.
 */
export function superviseWorkers(host: Host, cfg: TimonConfig, appDir: string, node: NodeRuntime = timon.workers.nodeRuntime(cfg)): () => void {
  const { appEntryArgs, daemonMessage, MAX_RESTARTS, RESTART_WINDOW_MS, supervise } = timon.workers;
  const stops = WORKERS.map((worker) => {
    console.log(`[telegram] worker ${worker} served by the daemon (cwd ${appDir})`);
    return supervise(host, {
      label: `telegram/${worker}`,
      command: node.command,
      args: appEntryArgs(appDir, worker),
      spawn: { cwd: appDir, env: { ...envOf(cfg, worker), ...node.env }, stdio: 'inherit' },
      alert: {
        title: `The Telegram worker ${worker} stopped starting`,
        body: (why) => `${MAX_RESTARTS} restarts without staying up ${RESTART_WINDOW_MS / 1000}s (${why}). Telegram messages are no longer picked up; check the bot tokens (\`~/.timon/secrets.env\`) and the daemon logs.`,
        message: (why) => daemonMessage('telegram_worker_stopped', { worker, restarts: MAX_RESTARTS, seconds: RESTART_WINDOW_MS / 1000, why }),
      },
    });
  });
  return () => { for (const stop of stops) stop(); };
}

/** Starts what this install is ready for. Returns the stop, or `null` when there is nothing to run. */
export function startWorkers(): (() => void) | null {
  const { appDirOf, appEntryArgs, appEntryRunnable, channelsDir, config } = timon.workers;
  const cfg = config();
  if (!hasChannels()) {
    // No throw: an unconfigured channel is a normal state, not a failure.
    console.log(`[telegram] no channel configured in ${channelsDir} — nothing to launch`);
    return null;
  }

  const appDir = appDirOf(cfg);
  const missing = WORKERS.find((worker) => !appEntryRunnable(appDir, worker));
  if (missing) {
    console.error(`[telegram] app dependencies missing: cd app && npm install (expected: ${appEntryArgs(appDir, missing)[0]})`);
    return null;
  }

  return superviseWorkers(timon.host.getHost(), cfg, appDir);
}
