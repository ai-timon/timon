'use client';

import { useCallback, useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/kit/actions/button';
import { IconButton } from '@/components/kit/actions/icon-button';
import { SettingsRow } from '@/components/kit/display/settings-row';
import { SettingsSection } from '@/components/kit/settings/settings-section';
import { useInlineConfirm } from '@/components/settings/use-inline-confirm';
import { apiErrorMessage } from '@/lib/api-error';
import { t } from '@/lib/i18n';
import { formatDateTime } from '@/lib/intl';

export type AgentTrashEntry = {
  id: string;
  name: string;
  deleted_at: number;
  deleted_by: string | null;
  expires_at: number | null;
};

type TrashState = { enabled: boolean; retention_days: number; entries: AgentTrashEntry[] };

function when(ms: number): string {
  return formatDateTime(ms, { dateStyle: 'medium', timeStyle: 'short' });
}

async function errorOf(r: Response): Promise<string> {
  const body = await r.json().catch(() => ({})) as { error?: string; reason?: string };
  // A known code reads translated; otherwise the daemon's `reason` is the more precise sentence.
  return apiErrorMessage({ ...body, error: body.reason ?? body.error }, { status: r.status });
}

/**
 * Deleted agents (TODO #476), grafted in Settings › Security & data › Backups & trash
 * below the trash settings. Restore is open to `agents:manage`; deleting for
 * good is refused by the daemon to anything but a person.
 */
export function AgentTrashPanel() {
  const [state, setState] = useState<TrashState | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const confirm = useInlineConfirm();

  const load = useCallback(async () => {
    try {
      const r = await fetch('/api/ui/agent-trash', { cache: 'no-store' });
      if (!r.ok) throw new Error(await errorOf(r));
      setState(await r.json() as TrashState);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function act(entry: AgentTrashEntry, kind: 'restore' | 'purge') {
    if (kind === 'purge' && !(await confirm.ask({ title: t('agentTrash.purgeConfirm', { name: entry.name }), confirmLabel: t('confirmDialog.delete'), destructive: true }, entry.id))) return;
    setBusy(entry.id);
    try {
      const path = `/api/ui/agent-trash/${encodeURIComponent(entry.id)}`;
      const r = kind === 'restore' ? await fetch(`${path}/restore`, { method: 'POST' }) : await fetch(path, { method: 'DELETE' });
      if (!r.ok) throw new Error(await errorOf(r));
      toast.success(t(kind === 'restore' ? 'agentTrash.restored' : 'agentTrash.purged', { name: entry.name }));
    } catch (e) {
      toast.error(t('agentTrash.actionError', { error: (e as Error).message }));
    } finally {
      setBusy(null);
      await load();
    }
  }

  const policy = !state ? null
    : !state.enabled ? t('agentTrash.off')
      : state.retention_days > 0 ? t('agentTrash.keptDays', { days: state.retention_days }) : t('agentTrash.keptForever');

  return (
    <SettingsSection title={t('agentTrash.title')} scope={policy ?? undefined} aria-busy={busy !== null}>
      {failed ? (
        <p role="alert" className="m-0 px-4 py-3 text-kit-ui text-kit-destructive">{t('agentTrash.loadError')}</p>
      ) : !state ? (
        <p className="m-0 px-4 py-3 text-kit-ui text-kit-muted-foreground">{t('agentTrash.loading')}</p>
      ) : state.entries.length === 0 ? (
        <p className="m-0 px-4 py-3 text-kit-ui text-kit-muted-foreground">{t('agentTrash.empty')}</p>
      ) : state.entries.map((entry) => (
        <SettingsRow
          key={entry.id}
          below={confirm.question(entry.id)}
          title={entry.name}
          description={<>
            {entry.deleted_by
              ? t('agentTrash.deletedBy', { when: when(entry.deleted_at), who: entry.deleted_by })
              : t('agentTrash.deletedAt', { when: when(entry.deleted_at) })}
            {entry.expires_at ? ` · ${t('agentTrash.expires', { when: when(entry.expires_at) })}` : ''}
          </>}
          aside={(
            <IconButton size="sm" icon={<Trash2 />} disabled={busy !== null} className="text-kit-muted-foreground"
              aria-label={t('agentTrash.purgeLabel', { name: entry.name })} onClick={() => void act(entry, 'purge')} />
          )}
          variant="action"
          control={(p) => (
            <Button {...p} size="sm" disabled={busy !== null} aria-label={t('agentTrash.restoreLabel', { name: entry.name })}
              onClick={() => void act(entry, 'restore')}>{t('agentTrash.restore')}</Button>
          )}
        />
      ))}
    </SettingsSection>
  );
}
