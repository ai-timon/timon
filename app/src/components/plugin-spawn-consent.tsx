'use client';

/**
 * The install sheet's "Start missions" block, for a plugin whose manifest
 * declares `missions:spawn` (`preview.spawn`). What it costs (this machine's AI
 * subscriptions, within the limit that applies to it), then where the plugin
 * stands: a box when nobody decided yet, unticked by default; a line otherwise
 * (allowed by its signature, already allowed, refused in the configuration).
 */
import type { ReactElement } from 'react';
import { spawnQuotaText, type SpawnApproval } from '@/lib/plugin-spawn';
import { t } from '@/lib/i18n';
import { cn } from '@/lib/utils';

export function PluginSpawnConsent({ spawn, allow, busy, onAllow }: {
  spawn: SpawnApproval;
  allow: boolean;
  busy: boolean;
  onAllow: (allow: boolean) => void;
}): ReactElement {
  return (
    <div className="space-y-1 text-[13px] leading-relaxed" data-testid="spawn-consent" data-spawn-state={spawn.state}>
      <p className="m-0 font-medium">{t('pluginsPage.spawn.title')}</p>
      <p className="m-0 text-muted-foreground">{`${t('pluginsPage.spawn.lead')} ${spawnQuotaText(spawn)}`}</p>
      {spawn.state === 'none'
        ? (
          <>
            <label className="flex items-start gap-2">
              <input type="checkbox" className="mt-0.5" checked={allow} disabled={busy} onChange={(e) => onAllow(e.target.checked)} />
              <span>{t('pluginsPage.spawn.allow')}</span>
            </label>
            {!allow && <p className="m-0 text-muted-foreground">{t('pluginsPage.spawn.allowHint')}</p>}
          </>
        )
        : (
          <p className={cn('m-0', spawn.state === 'denied' ? 'text-destructive' : 'text-muted-foreground')}>
            {t(`pluginsPage.spawn.state.${spawn.state}`)}
          </p>
        )}
    </div>
  );
}
