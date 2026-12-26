// src/timon.ts
var timon;
function useTimon(api) {
  timon = api;
}

// src/workers.ts
import { existsSync, readdirSync } from "node:fs";
var WORKERS = ["telegram-poll", "mission-watcher"];
function hasChannels(dir = timon.workers.channelsDir) {
  if (!existsSync(dir)) return false;
  return readdirSync(dir).some((f) => f.endsWith(".json"));
}
function envOf(cfg, worker) {
  return {
    ...process.env,
    NODE_ENV: "production",
    TIMON_HOME: timon.workers.home,
    // The bot token may live in the vault; the environment still wins.
    ...timon.workers.botSecretEnv(),
    ...worker === "telegram-poll" ? { APP_URL: `http://127.0.0.1:${cfg.app.listen.port}` } : { ORCHESTRATOR_URL: `http://127.0.0.1:${cfg.daemon.listen.port}`, TIMON_PUBLIC_URL: cfg.app.publicUrl }
  };
}
function superviseWorkers(host, cfg, appDir, node = timon.workers.nodeRuntime(cfg)) {
  const { appEntryArgs, daemonMessage, MAX_RESTARTS, RESTART_WINDOW_MS, supervise } = timon.workers;
  const stops = WORKERS.map((worker) => {
    console.log(`[telegram] worker ${worker} served by the daemon (cwd ${appDir})`);
    return supervise(host, {
      label: `telegram/${worker}`,
      command: node.command,
      args: appEntryArgs(appDir, worker),
      spawn: { cwd: appDir, env: { ...envOf(cfg, worker), ...node.env }, stdio: "inherit" },
      alert: {
        title: `The Telegram worker ${worker} stopped starting`,
        body: (why) => `${MAX_RESTARTS} restarts without staying up ${RESTART_WINDOW_MS / 1e3}s (${why}). Telegram messages are no longer picked up; check the bot tokens (\`~/.timon/secrets.env\`) and the daemon logs.`,
        message: (why) => daemonMessage("telegram_worker_stopped", { worker, restarts: MAX_RESTARTS, seconds: RESTART_WINDOW_MS / 1e3, why })
      }
    });
  });
  return () => {
    for (const stop of stops) stop();
  };
}
function startWorkers() {
  const { appDirOf, appEntryArgs, appEntryRunnable, channelsDir, config } = timon.workers;
  const cfg = config();
  if (!hasChannels()) {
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

// src/index.ts
function apply(ctx) {
  useTimon(ctx.timon);
  const stop = startWorkers();
  if (stop) ctx.effect(() => stop);
}
export {
  apply
};
