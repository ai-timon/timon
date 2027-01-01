'use client';

import { useCallback, useEffect, useState, type ReactElement } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/kit/actions/button';
import { SettingsRow } from '@/components/kit/display/settings-row';
import type { Status } from '@/components/kit/display/status-dot';
import { SettingsSection } from '@/components/kit/settings/settings-section';
import { useInlineConfirm } from '@/components/settings/use-inline-confirm';
import { t } from '@/lib/i18n';
import { formatDateTime } from '@/lib/intl';
import {
  byAttention, discardReceipt, loadIntegrationReceipts, replayFailedReceipts, replayReceipt,
  type IntegrationReceipt, type IntegrationReceiptConnection,
} from '@/lib/integration-receipts';
import { RowStatus } from './settings-pane';

/** In one line: whether the service is reached now, and what waits. */
function stateOf({ enabled, listener, counts }: IntegrationReceiptConnection): { state: Status; words: string } {
  const words = [
    !enabled ? t('integrationReceipts.disabled') : listener && listener.state !== 'off' ? t(`integrationReceipts.listener.${listener.state}`) : null,
    counts.failed > 0 && t('integrationReceipts.countFailed', { count: counts.failed }),
    counts.retrying > 0 && t('integrationReceipts.countRetrying', { count: counts.retrying }),
    counts.queued > 0 && t('integrationReceipts.countQueued', { count: counts.queued }),
  ].filter(Boolean).join(' · ');
  const state = counts.failed > 0 || (enabled && listener?.state === 'error') ? 'blocked'
    : counts.retrying > 0 ? 'waiting' : !enabled ? 'idle' : 'done';
  return { state, words };
}

function ReceiptRow({ receipt, busy, act }: {
  receipt: IntegrationReceipt;
  busy: boolean;
  act: (work: () => Promise<Response>, success: string) => Promise<void>;
}): ReactElement {
  const failed = receipt.status === 'failed';
  const confirm = useInlineConfirm();
  const discard = async (): Promise<void> => {
    if (await confirm.ask({ title: t('integrationReceipts.discardConfirm'), confirmLabel: t('confirmDialog.discard'), destructive: true })) {
      await act(() => discardReceipt(receipt.id), 'integrationReceipts.discarded');
    }
  };
  return (
    <SettingsRow
      variant="select"
      className="rounded-kit-item bg-kit-surface-2"
      title={receipt.preview || receipt.externalId}
      description={<span className="tabular-nums">
        {t(`integrationReceipts.stage.${receipt.stage}`)}
        {' · '}
        {t(failed ? 'integrationReceipts.gaveUp' : 'integrationReceipts.attempts', {
          count: receipt.attempts, date: formatDateTime(receipt.failedAt ?? receipt.createdAt),
        })}
      </span>}
      error={receipt.lastError ?? undefined}
      aside={failed ? <Button size="sm" variant="ghost" disabled={busy} onClick={() => void discard()}>{t('integrationReceipts.discard')}</Button> : undefined}
      control={() => (
        <Button size="sm" disabled={busy} onClick={() => void act(() => replayReceipt(receipt.id), 'integrationReceipts.replayed')}>
          {t('integrationReceipts.replay')}
        </Button>
      )}
      below={confirm.question() ?? undefined}
    />
  );
}

function ConnectionBlock({ connection, onChanged }: { connection: IntegrationReceiptConnection; onChanged: () => void }): ReactElement {
  const [busy, setBusy] = useState(false);
  const act = useCallback(async (work: () => Promise<Response>, success: string) => {
    setBusy(true);
    const response = await work().catch(() => null);
    setBusy(false);
    if (!response?.ok) { toast.error(t('integrationReceipts.actionError')); onChanged(); return; }
    toast.success(t(success));
    onChanged();
  }, [onChanged]);
  const { counts, listener } = connection;
  const { state, words } = stateOf(connection);
  return (
    <SettingsRow
      variant="action"
      data-integration={connection.id}
      title={connection.transport}
      description={<>
        {words && <RowStatus state={state}>{words}</RowStatus>}
        <span className="block">
          {t('integrationReceipts.handledBy', { agent: connection.agent })}
          {connection.owner && <> · {t('integrationReceipts.ownedBy', { name: connection.owner.name ?? connection.owner.email ?? connection.owner.id })}</>}
        </span>
      </>}
      error={connection.enabled && listener?.state === 'error' ? listener.reason ?? undefined : undefined}
      control={counts.failed > 1 ? () => (
        <Button size="sm" disabled={busy} onClick={() => void act(() => replayFailedReceipts(connection.id), 'integrationReceipts.replayedAll')}>
          {t('integrationReceipts.replayAll', { count: counts.failed })}
        </Button>
      ) : undefined}
      below={connection.receipts.length > 0 ? (
        <div className="flex flex-col gap-1">
          {connection.receipts.map((receipt) => <ReceiptRow key={receipt.id} receipt={receipt} busy={busy} act={act} />)}
        </div>
      ) : undefined}
    />
  );
}

/**
 * Settings › Connections: the messages a messaging integration could not
 * process, and the gesture that sends them back. Hidden without a connection:
 * most installs have none, and an empty section would only add noise.
 */
export function IntegrationReceiptsSettings(): ReactElement | null {
  const [connections, setConnections] = useState<IntegrationReceiptConnection[]>([]);
  const refresh = useCallback(() => {
    void loadIntegrationReceipts().then((next) => { if (next) setConnections(next); }).catch(() => undefined);
  }, []);
  useEffect(() => { refresh(); }, [refresh]);
  if (connections.length === 0) return null;
  const healthy = connections.every(({ counts }) => counts.failed === 0 && counts.retrying === 0);
  return (
    <div className="flex flex-col gap-2">
      <SettingsSection title={t('integrationReceipts.title')}>
        {byAttention(connections).map((connection) => <ConnectionBlock key={connection.id} connection={connection} onChanged={refresh} />)}
      </SettingsSection>
      <p className="m-0 px-5 text-kit-small text-kit-muted-foreground">{t(healthy ? 'integrationReceipts.healthy' : 'integrationReceipts.description')}</p>
    </div>
  );
}
