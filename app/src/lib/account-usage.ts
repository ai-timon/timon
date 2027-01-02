/**
 * First-party reading of GET /api/ui/usage.
 *
 * A missing CLI session is an idle state (`connected: false`), not a
 * transport failure. Callers must not match the English error sentence.
 */
import type { AccountUsage } from './plugin-host/usage-types';

export type AccountUsageView =
  | { kind: 'ok' }
  | { kind: 'unsupported' }
  | { kind: 'disconnected'; backend: string }
  | { kind: 'error'; message: string };

function asRecord(body: unknown): Record<string, unknown> | null {
  return body !== null && typeof body === 'object' && !Array.isArray(body)
    ? body as Record<string, unknown>
    : null;
}

function errorMessage(body: unknown, fallback: string): string {
  const rec = asRecord(body);
  return typeof rec?.error === 'string' && rec.error.trim() ? rec.error : fallback;
}

export function interpretUsageResponse(status: number, body: unknown): AccountUsageView {
  if (status === 503) {
    return { kind: 'error', message: errorMessage(body, 'Usage unavailable') };
  }
  const rec = asRecord(body);
  if (status !== 200 || !rec) {
    return { kind: 'error', message: errorMessage(body, `Usage unavailable (${status})`) };
  }
  if (rec.supported === false) return { kind: 'unsupported' };
  if (rec.supported === true && rec.connected === false) {
    return {
      kind: 'disconnected',
      backend: typeof rec.backend === 'string' ? rec.backend : '',
    };
  }
  if (rec.supported === true) return { kind: 'ok' };
  return { kind: 'error', message: errorMessage(body, 'Usage unavailable') };
}

/** Keep polling on real failures; a missing session will not appear by retrying. */
export function usageShouldKeepPolling(view: AccountUsageView): boolean {
  return view.kind !== 'disconnected';
}

/** One window of a quota group, named as the provider names it. */
export type GroupWindow = {
  name: string;
  group: string;
  utilization: number;
  /** Seconds, like `RateLimitInfo.resetsAt`; 0 when the provider gives no reset time. */
  resetsAt: number;
};

/** What an account that holds one quota per model group reports. */
export type GroupedUsage = { windows: GroupWindow[]; modelGroups: Record<string, string> };

/** The grouped windows of a reading, or undefined for an account with no groups. */
export function groupedUsage(usage: Partial<Pick<AccountUsage, 'windows' | 'modelGroups'>>): GroupedUsage | undefined {
  const windows = Object.entries(usage.windows ?? {}).flatMap(([name, window]): GroupWindow[] => {
    if (!window?.group) return [];
    const reset = window.resets_at ? Date.parse(window.resets_at) : Number.NaN;
    return [{
      name,
      group: window.group,
      utilization: window.utilization,
      resetsAt: Number.isFinite(reset) ? Math.floor(reset / 1000) : 0,
    }];
  });
  return windows.length > 0 ? { windows, modelGroups: usage.modelGroups ?? {} } : undefined;
}

/**
 * The windows that limit `model`: those of its group, or every one when the
 * provider did not place it. A window whose reset time has passed is back to 0,
 * as the daemon counts it (`quotaLeft` in `orchestrator/src/backend-pool.ts`).
 */
export function groupWindowsFor(usage: GroupedUsage | undefined, model: string | null, now = Date.now()): GroupWindow[] {
  if (!usage) return [];
  const group = model && Object.hasOwn(usage.modelGroups, model) ? usage.modelGroups[model] : undefined;
  return usage.windows
    .filter((window) => !group || window.group === group)
    .map((window) => (window.resetsAt > 0 && window.resetsAt * 1000 <= now ? { ...window, utilization: 0, resetsAt: 0 } : window));
}
