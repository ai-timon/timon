/**
 * Ending mission scopes without waiting for them (Linux, systemd).
 *
 * `systemctl stop` returns once the unit is gone, and a process that ignores
 * SIGTERM holds it for systemd's 90 s. Called synchronously, one such scope
 * froze the whole daemon that long: its stop never reached its own deadline and
 * systemd killed it, and the next boot opened its API 90 s late.
 */
import { systemctl } from './systemd.js';

/** How long a stopping scope is given before what is left in it is killed. */
export const SCOPE_KILL_GRACE_MS = 5_000;

/** A user manager that does not answer must not hold the daemon either. */
export const SCOPE_SYSTEMCTL_TIMEOUT_MS = 5_000;

const pending = new Set<NodeJS.Timeout>();

/**
 * Asks systemd to stop `units` and returns at once. Those still there after
 * `graceMs` get SIGKILL, as long as this process lives: a daemon that exits
 * before leaves it to the stop timeout the scope was created with.
 *
 * Only the units named here are ever killed, so a mission started meanwhile is
 * not among them.
 */
export function stopScopesWithoutWaiting(units: readonly string[], opts: { graceMs?: number } = {}): void {
  if (!units.length) return;
  const asked = systemctl(['stop', '--no-block', ...units], { timeoutMs: SCOPE_SYSTEMCTL_TIMEOUT_MS });
  if (!asked.ok) console.warn(`[resources] stopping the mission scopes failed: ${asked.out || 'systemctl did not answer'}`);
  const graceMs = opts.graceMs ?? SCOPE_KILL_GRACE_MS;
  const timer = setTimeout(() => {
    pending.delete(timer);
    killScopesStillThere(units, graceMs);
  }, graceMs);
  // Never a reason to keep a stopping daemon alive.
  timer.unref();
  pending.add(timer);
}

function killScopesStillThere(units: readonly string[], graceMs: number): void {
  const listed = systemctl(
    ['list-units', '--plain', '--no-legend', '--no-pager', ...units],
    { timeoutMs: SCOPE_SYSTEMCTL_TIMEOUT_MS },
  );
  const there = new Set(listed.out.split('\n').map((line) => line.trim().split(/\s+/)[0]));
  const survivors = units.filter((unit) => there.has(unit));
  if (!survivors.length) return;
  console.warn(`[resources] mission scope(s) still running ${graceMs} ms after the stop, killing: ${survivors.join(', ')}`);
  systemctl(['kill', '--signal=SIGKILL', ...survivors], { timeoutMs: SCOPE_SYSTEMCTL_TIMEOUT_MS });
}

/** Test-only: drops the kills still scheduled, before the fake `systemctl` is taken away. */
export function cancelScopeKillsForTest(): void {
  for (const timer of pending) clearTimeout(timer);
  pending.clear();
}
