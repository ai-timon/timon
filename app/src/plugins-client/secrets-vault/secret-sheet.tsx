'use client';

/**
 * The sheet of one value (mock-up v4), laid out like an entry of a password
 * manager: what needs doing first, the value (show, replace), who can use it,
 * when it last served, and an "Advanced" fold for the end date, the backend
 * reservation, the way it is used and another value for a project.
 */
import { useMemo, useState } from 'react';
import { ChevronLeft, Eye, X } from 'lucide-react';
import { Button } from '@/components/kit/actions/button';
import { IconButton } from '@/components/kit/actions/icon-button';
import { SettingsRow } from '@/components/kit/display/settings-row';
import { Disclosure } from '@/components/kit/settings/disclosure';
import { SettingsSection } from '@/components/kit/settings/settings-section';
import { useInlineConfirm } from '@/components/settings/use-inline-confirm';
import { t } from '@/lib/i18n';
import { formatDate, formatRelativeTime } from '@/lib/intl';
import {
  backendConditions,
  expiryOf,
  groupSecrets,
  isDaemonOnly,
  recipientLabel,
  recipientsOf,
  type SecretGroup,
  type SecretSummary,
} from '@/lib/secrets';
import { userNote, valueSetAt, whoLine, type VaultItem } from '@/lib/secrets-vault-view';
import { addRecipient, deleteRow, removeCondition } from './api';
import type { ConditionRequest } from './condition-dialog';
import type { VaultEnv } from './env';
import { HistoryTab } from './history-tab';
import { Tile } from './secret-list';
import { UsageTab } from './usage-tab';
import type { useRun } from './use-run';
import { useVaultPages } from './vault-frame';

function Banner({ title, detail, action, below }: { title: string; detail: string; action: React.ReactNode; below?: React.ReactNode }): React.ReactElement {
  return (
    <div className="flex flex-col items-start gap-3 rounded-kit-card bg-kit-primary/10 px-5 py-4" role="status">
      <div className="min-w-0 text-kit-ui text-kit-foreground">
        <div className="font-semibold">{title}</div>
        <div className="text-kit-small text-kit-foreground-2">{detail}</div>
      </div>
      {below ?? action}
    </div>
  );
}

export function SecretSheet({
  item,
  env,
  run,
  onClose,
  onExpand,
  onReplace,
  onReveal,
  onEditAccess,
  onCondition,
  onAddApart,
  onDeleted,
}: {
  item: VaultItem;
  env: VaultEnv;
  run: ReturnType<typeof useRun>;
  onClose: () => void;
  /** Opens this sheet on the full page, from Settings. */
  onExpand?: () => void;
  onReplace: (row: SecretSummary) => void;
  onReveal: (row: SecretSummary) => void;
  onEditAccess: (row: SecretSummary) => void;
  onCondition: (request: ConditionRequest) => void;
  onAddApart: (group: SecretGroup) => void;
  onDeleted: () => void;
}): React.ReactElement {
  const { row, group, alert } = item;
  const pages = useVaultPages();
  const confirm = useInlineConfirm();
  const [history, setHistory] = useState(false);
  // The tabs written for a name work on one value through a group of that value alone.
  const alone = useMemo(() => groupSecrets([row])[0]!, [row]);
  const end = expiryOf(row);
  const changed = valueSetAt(row);
  const backends = backendConditions(row);
  const recipients = recipientsOf(row);
  const note = userNote(row.note);
  const day = (ms: number): string => formatDate(ms, 'long');

  /** `at`: the button that asks, which the question takes the place of. */
  async function remove(at: 'alert' | 'end'): Promise<void> {
    const ok = await confirm.ask({
      title: t('secretsPage.confirmDelete', { name: row.name }),
      confirmLabel: t('confirmDialog.delete'),
      destructive: true,
    }, at);
    if (ok && (await run.run(() => deleteRow(row.id)))) onDeleted();
  }

  const who = (): React.ReactNode => {
    if (backends.length > 0) {
      return (
        <WhoLine
          main={t('secretsPage.vault.who.backendOnly', { backend: backends.map(env.backendName).join(', ') })}
          hint={t('secretsPage.vault.hint.backend')}
        />
      );
    }
    if (recipients.length === 0) return <WhoLine main={t('secretsPage.vault.who.nobody')} hint={t('secretsPage.vault.hint.nobody')} />;
    return recipients.map((g) => {
      const main =
        g.scope_kind === 'everyone'
          ? t('secretsPage.vault.who.everyone')
          : g.scope_kind === 'project'
            ? t('secretsPage.vault.who.project', { name: g.scope_ref ?? '' })
            : g.scope_kind === 'agent'
              ? t('secretsPage.vault.who.agent', { name: g.scope_ref ?? '' })
              : t('secretsPage.vault.who.plugin', { name: env.plugins.find((p) => p.id === g.scope_ref)?.label ?? g.scope_ref ?? '' });
      const hint =
        g.scope_kind !== 'everyone' && group.general && row !== group.general
          ? t('secretsPage.vault.hint.ownValue')
          : g.scope_kind === 'everyone' && row.mode === 'broker'
            ? t('secretsPage.vault.hint.brokered')
            : undefined;
      return <WhoLine key={`${g.scope_kind}:${g.scope_ref ?? ''}`} main={main} hint={hint} />;
    });
  };

  return (
    <div className={`flex min-w-0 flex-col gap-5 ${pages ? '' : '[--kit-surface-1:color-mix(in_srgb,var(--kit-surface-2)_55%,transparent)]'}`} data-secret-panel={pages ? '' : undefined}>
      {/* In Settings the window's header carries the name and the way back. */}
      {pages ? null : (
        <div className="flex items-center gap-3">
          <IconButton size="sm" icon={<ChevronLeft />} aria-label={t('secretsPage.vault.close')} onClick={onClose} className="-ml-1 text-kit-muted-foreground lg:hidden" />
          <Tile name={row.name} large />
          <div className="min-w-0 flex-1">
            {/* code-font: an environment variable name */}
            <h2 className="m-0 break-all font-mono text-kit-ui font-semibold">{row.name}</h2>
            <div className="truncate text-kit-small text-kit-muted-foreground">{whoLine(item, t, env.backendName)}</div>
          </div>
          <IconButton size="sm" icon={<X />} aria-label={t('secretsPage.vault.close')} onClick={onClose} className="text-kit-muted-foreground max-lg:hidden" />
        </div>
      )}

      {alert?.kind === 'unopened' ? (
        <Banner
          title={t('secretsPage.vault.alert.unopened', { agent: alert.agent })}
          detail={t('secretsPage.vault.alert.unopenedDetail')}
          action={
            <Button size="sm" disabled={run.busy} onClick={() => void run.run(() => addRecipient(row.id, 'agent', alert.agent))}>
              {t('secretsPage.vault.alert.grant', { agent: alert.agent })}
            </Button>
          }
        />
      ) : alert?.kind === 'expiring' || alert?.kind === 'expired' ? (
        <Banner
          title={t(alert.kind === 'expired' ? 'secretsPage.vault.alert.expired' : 'secretsPage.vault.alert.expiring', { date: day(alert.at) })}
          detail={t('secretsPage.vault.alert.expiryDetail')}
          action={
            <Button size="sm" onClick={() => onCondition({ group, kind: 'expires_at', row })}>
              {t('secretsPage.vault.alert.extend')}
            </Button>
          }
        />
      ) : alert?.kind === 'unusable' ? (
        <Banner
          title={t('secretsPage.vault.alert.unusable')}
          detail={t('secretsPage.vault.alert.unusableDetail', { backend: alert.backends.map(env.backendName).join(', ') })}
          action={
            <Button
              size="sm"
              disabled={run.busy}
              onClick={() => void run.run(async () => {
                for (const b of alert.backends) await removeCondition(row.id, { kind: 'backend', ref: b });
              })}
            >
              {t('secretsPage.vault.alert.unreserve')}
            </Button>
          }
        />
      ) : alert?.kind === 'unused' ? (
        <Banner
          title={
            alert.never
              ? t('secretsPage.vault.alert.neverUsed', { count: alert.days })
              : t('secretsPage.vault.alert.unused', { count: alert.days })
          }
          detail={t('secretsPage.vault.alert.unusedDetail')}
          action={
            <Button size="sm" disabled={run.busy} onClick={() => void remove('alert')}>
              {t('secretsPage.vault.delete')}
            </Button>
          }
          below={confirm.question('alert')}
        />
      ) : alert?.kind === 'stale' ? (
        <Banner
          title={t('secretsPage.vault.alert.stale', { count: alert.months })}
          detail={t('secretsPage.vault.alert.staleDetail')}
          action={
            <Button size="sm" onClick={() => onReplace(row)}>
              {t('secretsPage.replaceValue')}
            </Button>
          }
        />
      ) : null}

      <SettingsSection>
        <SettingsRow
          variant="action"
          title={t('secretsPage.vault.field.value')}
          description={!row.configured
            ? <span className="text-kit-warning">{t('secretsPage.notConfigured')}</span>
            : changed !== null
              ? `${t('secretsPage.vault.field.valueSet')} · ${day(changed)} · ${formatRelativeTime(changed, Date.now(), 'long')}`
              : t('secretsPage.vault.hidden')}
          aside={<IconButton size="sm" icon={<Eye />} className="text-kit-muted-foreground" aria-label={t('secretsPage.reveal.button')} title={t('secretsPage.reveal.button')} onClick={() => onReveal(row)} />}
          control={() => <Button size="sm" onClick={() => onReplace(row)}>{t('secretsPage.replace')}</Button>}
        />
        {note ? <SettingsRow variant="action" title={t('secretsPage.vault.field.note')} description={note} /> : null}
      </SettingsSection>

      <SettingsSection
        title={t('secretsPage.vault.whoCanUse')}
        actions={<Button size="sm" onClick={() => onEditAccess(row)}>{t('secretsPage.vault.editAccess')}</Button>}
      >
        {who()}
      </SettingsSection>

      <SettingsSection>
        <SettingsRow
          variant="action"
          title={t('secretsPage.vault.field.lastUse')}
          description={row.last_used_at ? formatRelativeTime(row.last_used_at) : t('secretsPage.vault.never')}
          control={() => <Button size="sm" aria-expanded={history} onClick={() => setHistory((v) => !v)}>{t('secretsPage.vault.history')}</Button>}
          below={history ? <div className="px-2"><HistoryTab group={alone} /></div> : undefined}
        />
        {row.created_at ? <SettingsRow variant="action" title={t('secretsPage.vault.field.created')} description={day(row.created_at)} /> : null}
      </SettingsSection>

      <Disclosure title={t('secretsPage.vault.advanced')} data-secret-advanced>
        <div className="flex flex-col gap-5">
          <SettingsSection>
            <SettingsRow
              variant="action"
              title={t('secretsPage.vault.field.end')}
              description={end ? day(end) : t('secretsPage.vault.none')}
              control={() => <Button size="sm" onClick={() => onCondition({ group, kind: 'expires_at', row })}>{t(end ? 'secretsPage.vault.change' : 'secretsPage.vault.set')}</Button>}
            />
            <SettingsRow
              variant="action"
              title={t('secretsPage.vault.field.backend')}
              description={backends.length > 0 ? backends.map(env.backendName).join(', ') : t('secretsPage.vault.none')}
              control={backends.length > 0 ? () => (
                <Button size="sm" disabled={run.busy} onClick={() => void run.run(async () => { for (const b of backends) await removeCondition(row.id, { kind: 'backend', ref: b }); })}>
                  {t('secretsPage.vault.remove')}
                </Button>
              ) : env.backends.length > 0 ? () => (
                <Button size="sm" onClick={() => onCondition({ group, kind: 'backend', row })}>{t('secretsPage.vault.set')}</Button>
              ) : undefined}
            />
          </SettingsSection>
          <SettingsSection title={t('secretsPage.vault.field.usage')}>
            <UsageTab group={alone} run={run} />
          </SettingsSection>
          <Button variant="ghost" size="sm" className="self-start" onClick={() => onAddApart(group)}>{t('secretsPage.vault.addApart')}</Button>
        </div>
      </Disclosure>

      <SettingsSection>
        {onExpand ? <SettingsRow variant="link" title={t('secretsPage.vault.expand')} onOpen={onExpand} data-secrets-expand /> : null}
        <SettingsRow
          variant="action"
          title={t('secretsPage.vault.delete')}
          control={() => <Button size="sm" variant="danger" disabled={run.busy} onClick={() => void remove('end')}>{t('confirmDialog.delete')}</Button>}
          below={confirm.question('end') ?? undefined}
        />
      </SettingsSection>
    </div>
  );
}

function WhoLine({ main, hint }: { main: string; hint?: string }): React.ReactElement {
  return <SettingsRow variant="action" title={main} description={hint} />;
}

/** The title of a value's dialogs: "Project webshop", "All agents"… */
export function valueTitle(row: SecretSummary): string {
  if (isDaemonOnly(row)) return t('secretsPage.vault.who.nobody');
  return recipientsOf(row).map((g) => recipientLabel(g, t)).join(', ');
}
