/**
 * The one CLI that serves the ChatGPT voice: whether it is there, and how its
 * app server starts. The only file of Live that names a provider: the voice is
 * that CLI's own protocol, no other can stand in for it.
 */
import type { ChildProcessWithoutNullStreams } from 'node:child_process';
import { backendBinaryAvailable } from '../../backends/binary-check.js';
import { activeProfiles } from '../../backends/registry.js';
import { getHost } from '../../host/index.js';
import { killProcessTree } from '../../host/kill-tree.js';
import { systemEnv } from '../../secrets/env.js';
import { APP_SERVER_ARGS, type AppServerProcess } from './realtime.js';

const CLI = 'codex';

/** The CLI is set up in Timon and installed; whether it is signed in shows when the voice opens. */
export function appServerReady(): boolean {
  return activeProfiles().some(({ profile }) => profile.id === CLI) && backendBinaryAvailable(CLI);
}

/** The CLI's app server, on the sign-in of this computer. */
export function startAppServer(cwd: string): AppServerProcess {
  const child = getHost().spawn(CLI, [...APP_SERVER_ARGS], { cwd, env: systemEnv(), stdio: ['pipe', 'pipe', 'pipe'] }) as ChildProcessWithoutNullStreams;
  return { stdin: child.stdin, stdout: child.stdout, stderr: child.stderr, on: (event, listener) => child.on(event, listener), kill: () => killProcessTree(child) };
}
