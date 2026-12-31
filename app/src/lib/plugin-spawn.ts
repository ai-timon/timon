/**
 * Whether a plugin may start missions (`pluginPolicy.spawn.approved`), as the
 * install sheet reads it before the plugin runs (`plugins/spawn-approval.ts`).
 * Once installed, the plugin's sheet reads it from its rights
 * (`plugin-permission-requests.ts`), and every write goes through the daemon's
 * policy grants, for a superadmin signed in to the app only.
 */
import { t } from '@/lib/i18n';

/**
 * - `approved`: allowed from the app or the configuration; withdrawable;
 * - `signed`: its publisher's signature stands for the consent;
 * - `denied`: refused in `timon.config.json`, which only an edit lifts;
 * - `none`: its missions are refused until someone allows it.
 */
export type SpawnApprovalState = 'approved' | 'signed' | 'denied' | 'none';

/** How many missions it may start per window: `max` applies (`null`: no limit), `ownMax` is there when the plugin has its own. */
export type SpawnQuota = { max: number | null; ownMax?: number | null; windowMs: number };

export type SpawnApproval = { state: SpawnApprovalState } & SpawnQuota;

/** The quota's window in whole minutes, as the daemon's cards say it. */
export function spawnWindowMinutes(approval: Pick<SpawnApproval, 'windowMs'>): number {
  return Math.max(1, Math.round(approval.windowMs / 60_000));
}

/** The limit that applies, and whether it is the plugin's own or the one every plugin shares. */
export function spawnQuotaText({ max, ownMax, windowMs }: SpawnQuota): string {
  if (max === null) return t('pluginsPage.spawn.quotaUnlimited');
  return t(ownMax === max ? 'pluginsPage.spawn.quotaOwn' : 'pluginsPage.spawn.quota', { max, minutes: spawnWindowMinutes({ windowMs }) });
}

/** Only a plugin no one has decided about yet gets the box. */
export function spawnTickable(approval: SpawnApproval | null | undefined): boolean {
  return approval?.state === 'none';
}
