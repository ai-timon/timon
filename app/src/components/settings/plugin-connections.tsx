'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactElement } from 'react';
import { MoreHorizontal } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/kit/actions/button';
import { Checkbox } from '@/components/kit/actions/checkbox';
import { IconButton } from '@/components/kit/actions/icon-button';
import { Input } from '@/components/kit/actions/input';
import { cn } from '@/components/kit/cn';
import { SettingsRow } from '@/components/kit/display/settings-row';
import type { Status } from '@/components/kit/display/status-dot';
import { Menu } from '@/components/kit/overlays/menu';
import { SettingsSection } from '@/components/kit/settings/settings-section';
import { SlotKeyed, useSlotEntry } from '@/lib/plugin-host/render';
import { t } from '@/lib/i18n';
import { sseOn } from '@/lib/sse-stream';
import {
  connectionAction, connectionChanges, createConnection, deleteConnection, patchConnection, reopensApproval, updateConnection,
  type ConnectionInput, type ConnectionSubmitResult, type ConnectionType, type UserConnection,
} from '@/lib/plugin-connections';
import { ConnectionFormProvider, type ConnectionFormContext } from './connection-form-slot';
import { IntegrationReceiptsSettings } from './integration-receipts';
import { PaneNote, PaneSkeleton, RowStatus, SettingsSubpageView } from './settings-pane';
import { useInlineConfirm } from './use-inline-confirm';

const FORM_SLOT = 'settings.connection.form';
const APPROVAL_STATE: Readonly<Record<UserConnection['approval'], Status>> = { approved: 'done', pending: 'waiting', rejected: 'blocked' };

function ConnectionStatus({ connection }: { connection: UserConnection }): ReactElement {
  return connection.enabled
    ? <RowStatus state={APPROVAL_STATE[connection.approval]}>{t(`pluginConnections.status.${connection.approval}`)}</RowStatus>
    : <RowStatus state="idle">{t('pluginConnections.status.disabled')}</RowStatus>;
}

/** Where a connection leads, and whether that is on the local network. */
function Destination({ connection }: { connection: UserConnection }): ReactElement {
  return (
    <span className="block break-all">
      {connection.url}
      {connection.allowPrivateNetwork && <> · {t('pluginConnections.privateShort')}</>}
    </span>
  );
}

/** A stored config value as the text of its field. */
const fieldText = (value: unknown) => (value === undefined || value === null ? '' : typeof value === 'object' ? JSON.stringify(value) : String(value));

/**
 * Default form: URL, the type's fields, its secrets as password inputs. On an
 * existing connection it opens prefilled, except for the secrets: the daemon
 * never sends a value back, so an empty key field keeps the stored key.
 */
function GenericForm({ type, initial, approvalRequired, onSubmit, onCancel }: {
  type: ConnectionType;
  initial: UserConnection | null;
  approvalRequired: boolean;
  onSubmit: (input: ConnectionInput) => Promise<boolean>;
  onCancel: () => void;
}): ReactElement {
  const [label, setLabel] = useState(initial?.label ?? type.label);
  const [url, setUrl] = useState(initial?.url ?? '');
  const [allowPrivateNetwork, setAllowPrivate] = useState(initial?.allowPrivateNetwork ?? false);
  const [config, setConfig] = useState<Record<string, string>>(() => Object.fromEntries(
    type.fields.map((field) => [field.key, fieldText(initial?.config[field.key])]),
  ));
  const [secrets, setSecrets] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const editing = initial !== null;
  const reapproval = editing && approvalRequired && reopensApproval(initial, connectionChanges(initial, { label, url, allowPrivateNetwork }));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    const filled = Object.fromEntries(Object.entries(config).filter(([, value]) => value.trim() !== ''));
    // Keys the plugin stores but shows no field for stay as they were.
    const hidden = Object.fromEntries(Object.entries(initial?.config ?? {}).filter(([key]) => !type.fields.some((field) => field.key === key)));
    const keys = Object.fromEntries(Object.entries(secrets).filter(([, value]) => value !== ''));
    const ok = await onSubmit({ label, url, allowPrivateNetwork, config: { ...hidden, ...filled }, secrets: keys });
    setBusy(false);
    if (ok) setSecrets({});
  };

  return (
    <form onSubmit={(event) => void submit(event)} className="flex flex-col gap-5">
      <div className="flex flex-col gap-5 rounded-kit-card bg-kit-surface-1 p-4">
        <Input label={t('pluginConnections.label')} value={label} maxLength={80} required onChange={(e) => setLabel(e.target.value)} />
        <Input label={t('pluginConnections.url')} type="url" value={url} required placeholder="https://" /* i18n-exempt: URL scheme */ onChange={(e) => setUrl(e.target.value)} />
        {type.fields.map((field) => (
          <Input key={field.key} label={field.label} value={config[field.key] ?? ''} required={field.required} placeholder={field.placeholder}
            onChange={(e) => setConfig((all) => ({ ...all, [field.key]: e.target.value }))} />
        ))}
        {type.secrets.map((field, index) => {
          const stored = initial?.secrets.includes(field.name) ?? false;
          return (
            <Input key={field.name} label={field.label} type="password" autoComplete="new-password" value={secrets[field.name] ?? ''}
              required={field.required && !stored} placeholder={stored ? t('pluginConnections.secretKeep') : undefined}
              help={index === type.secrets.length - 1 ? t('pluginConnections.secretHint') : undefined}
              onChange={(e) => setSecrets((all) => ({ ...all, [field.name]: e.target.value }))} />
          );
        })}
        <Checkbox label={t('pluginConnections.privateNetwork')} help={t('pluginConnections.privateNetworkHint')}
          checked={allowPrivateNetwork} onChange={(e) => setAllowPrivate(e.target.checked)} />
      </div>
      {editing && approvalRequired && (
        <p role="note" className={cn('m-0 px-1 text-kit-small', reapproval ? 'text-kit-warning' : 'text-kit-muted-foreground')}>
          {t(reapproval ? 'pluginConnections.reapprovalNow' : 'pluginConnections.reapprovalHint')}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onCancel}>{t('pluginConnections.cancel')}</Button>
        <Button type="submit" variant="primary" loading={busy}>{t('pluginConnections.save')}</Button>
      </div>
    </form>
  );
}

/** The page of one connection, new or not: the type's own form when its plugin registered one, the generic one otherwise. */
function ConnectionPage({ type, initial, approvalRequired, onChanged, onClose }: {
  type: ConnectionType;
  initial: UserConnection | null;
  approvalRequired: boolean;
  onChanged: () => void;
  onClose: () => void;
}): ReactElement {
  const entry = useSlotEntry(FORM_SLOT, type.id);
  // Only the plugin that declared the type may replace its form: another
  // plugin's form would collect keys meant for someone else.
  const custom = entry?.pluginId === type.pluginId;
  const create = useCallback(async (value: ConnectionInput) => {
    const result = await createConnection(type.id, value);
    if (!result.ok) { toast.error(result.error); return result; }
    toast.success(t(result.connection.approval === 'approved' ? 'pluginConnections.created' : 'pluginConnections.requested'));
    onClose();
    onChanged();
    return result;
  }, [onChanged, onClose, type.id]);
  const update = useCallback(async (value: ConnectionInput): Promise<ConnectionSubmitResult> => {
    if (!initial) return { ok: false, error: t('pluginConnections.actionError') };
    const patch = connectionChanges(initial, value);
    if (Object.keys(patch).length === 0) { onClose(); return { ok: true, connection: initial }; }
    const result = await updateConnection(initial.id, patch);
    if (!result.ok) { toast.error(result.error); return result; }
    const waiting = result.connection.approval === 'pending' && initial.approval !== 'pending';
    toast.success(t(waiting ? 'pluginConnections.updatedPending' : 'pluginConnections.updated'));
    onClose();
    onChanged();
    return result;
  }, [initial, onChanged, onClose]);
  const submit = initial ? update : create;
  const context = useMemo<ConnectionFormContext>(() => ({
    type, mode: initial ? 'edit' : 'create', initial, approvalRequired, submit, cancel: onClose,
  }), [approvalRequired, initial, onClose, submit, type]);
  return (
    <SettingsSubpageView title={initial?.label ?? type.label} parent={t('settingsDialog.tab.integrations.connections')} onBack={onClose}>
      {!initial && <p className="m-0 px-1 text-kit-ui text-kit-foreground-2">{t('pluginConnections.description')}</p>}
      {custom
        ? <ConnectionFormProvider value={context}><SlotKeyed name={FORM_SLOT} entryKey={type.id} /></ConnectionFormProvider>
        : <GenericForm type={type} initial={initial} approvalRequired={approvalRequired} onCancel={onClose} onSubmit={async (value) => (await submit(value)).ok} />}
    </SettingsSubpageView>
  );
}

function ConnectionRow({ connection, onChanged, onEdit }: { connection: UserConnection; onChanged: () => void; onEdit: () => void }): ReactElement {
  const [busy, setBusy] = useState(false);
  const run = async (work: () => Promise<Response>, success?: string) => {
    setBusy(true);
    const response = await work();
    setBusy(false);
    if (!response.ok) { toast.error(t('pluginConnections.actionError')); return; }
    if (success) toast.success(t(success));
    onChanged();
  };
  const test = async () => {
    setBusy(true);
    const response = await connectionAction(connection.id, 'test');
    setBusy(false);
    const body = await response.json().catch(() => ({})) as { ok?: boolean; message?: string; status?: number };
    if (response.ok && body.ok) toast.success(body.message ?? t('pluginConnections.testOk'));
    else toast.error(body.message ?? t('pluginConnections.testFailed'));
  };
  const confirm = useInlineConfirm();
  const remove = async () => {
    if (await confirm.ask({ title: t('pluginConnections.deleteConfirm', { label: connection.label }), confirmLabel: t('confirmDialog.delete'), destructive: true })) {
      await run(() => deleteConnection(connection.id), 'pluginConnections.deleted');
    }
  };
  const unusable = !connection.enabled ? t('pluginConnections.status.disabled')
    : connection.approval !== 'approved' ? t(`pluginConnections.status.${connection.approval}`) : undefined;
  return (
    <SettingsRow
      variant="action"
      data-connection={connection.id}
      title={connection.label}
      description={<>
        <ConnectionStatus connection={connection} />
        <Destination connection={connection} />
        {connection.enabled && connection.approval === 'pending' && <span className="block">{t('pluginConnections.awaiting')}</span>}
      </>}
      aside={busy ? undefined : (
        <Menu title={connection.label} trigger={<IconButton size="sm" icon={<MoreHorizontal />} className="text-kit-muted-foreground" aria-label={t('providerPage.more')} />}
          groups={[{ items: [
            { label: t('pluginConnections.test'), disabledReason: unusable, onSelect: () => void test() },
            {
              label: t(connection.enabled ? 'pluginConnections.disable' : 'pluginConnections.enable'),
              onSelect: () => void run(() => patchConnection(connection.id, { enabled: !connection.enabled })),
            },
          ] }, { items: [{ label: t('pluginConnections.delete'), danger: true, onSelect: () => void remove() }] }]} />
      )}
      control={() => <Button size="sm" loading={busy} onClick={onEdit}>{t('pluginConnections.edit')}</Button>}
      below={confirm.question() ?? undefined}
    />
  );
}

/** Every connection, for an administrator: approve or refuse its destination. */
function Approvals({ rows, types, onChanged }: { rows: UserConnection[]; types: Map<string, ConnectionType>; onChanged: () => void }): ReactElement {
  const [busy, setBusy] = useState<string | null>(null);
  const decide = async (id: string, action: 'approve' | 'reject') => {
    setBusy(id);
    const response = await connectionAction(id, action);
    setBusy(null);
    if (!response.ok) { toast.error(t('pluginConnections.actionError')); return; }
    onChanged();
  };
  const ordered = [...rows].sort((a, b) => Number(b.approval === 'pending') - Number(a.approval === 'pending'));
  return (
    <div className="flex flex-col gap-2">
      <SettingsSection title={t('pluginConnections.approvalsTitle')}>
        {ordered.length === 0 && <SettingsRow variant="value" title={t('pluginConnections.noRequests')} />}
        {ordered.map((row) => {
          const approve = <Button size="sm" variant={row.approval === 'pending' ? 'primary' : 'secondary'} disabled={busy === row.id} onClick={() => void decide(row.id, 'approve')}>{t('pluginConnections.approve')}</Button>;
          const reject = (
            <Button size="sm" variant={row.approval === 'pending' ? 'ghost' : 'secondary'} disabled={busy === row.id} onClick={() => void decide(row.id, 'reject')}>
              {t(row.approval === 'approved' ? 'pluginConnections.revoke' : 'pluginConnections.reject')}
            </Button>
          );
          return (
            <SettingsRow
              key={row.id}
              variant="select"
              data-approval={row.id}
              title={row.label}
              description={<>
                <ConnectionStatus connection={row} />
                <span className="block">{t('pluginConnections.requestedBy', { name: row.owner?.name ?? row.owner?.email ?? '?', type: types.get(row.type)?.label ?? row.type })}</span>
                <Destination connection={row} />
              </>}
              aside={row.approval === 'pending' ? reject : undefined}
              control={() => (row.approval === 'approved' ? reject : approve)}
            />
          );
        })}
      </SettingsSection>
      {ordered.some((row) => row.approval === 'pending') && (
        <p className="m-0 px-5 text-kit-small text-kit-muted-foreground">{t('pluginConnections.approvalsDescription')}</p>
      )}
    </div>
  );
}

/**
 * Settings › Connections: the signed-in account's own connections to the
 * services plugins talk to, and — for an administrator — the destinations
 * waiting for approval.
 */
export function PluginConnectionsSettings(): ReactElement {
  const [types, setTypes] = useState<ConnectionType[]>([]);
  const [connections, setConnections] = useState<UserConnection[]>([]);
  const [approvals, setApprovals] = useState<UserConnection[] | null>(null);
  const [policy, setPolicy] = useState<'admin' | 'owner'>('admin');
  const [loaded, setLoaded] = useState(false);
  // The one page open over the list: a new connection of a type, or the one being edited.
  const [open, setOpen] = useState<{ type: string; connection: string | null } | null>(null);
  const generation = useRef(0);

  const load = useCallback(async () => {
    const request = ++generation.current;
    const read = async <T,>(path: string): Promise<T | null> => {
      const response = await fetch(path, { cache: 'no-store' });
      return response.ok ? await response.json() as T : null;
    };
    const [typeBody, ownBody, adminBody] = await Promise.all([
      read<{ types: ConnectionType[] }>('/api/ui/plugin-connections/types'),
      read<{ connections: UserConnection[]; approvalPolicy?: 'admin' | 'owner' }>('/api/ui/plugin-connections'),
      // 403 for anyone but an administrator: the section then stays hidden.
      read<{ connections: UserConnection[] }>('/api/ui/plugin-connections/approvals'),
    ]);
    // A pairing can finish while the first read is still in flight.
    if (request !== generation.current) return;
    setTypes(typeBody?.types ?? []);
    setConnections(ownBody?.connections ?? []);
    setPolicy(ownBody?.approvalPolicy === 'owner' ? 'owner' : 'admin');
    setApprovals(adminBody?.connections ?? null);
    setLoaded(true);
  }, []);
  const refresh = useCallback(() => { void load(); }, [load]);
  useEffect(() => {
    const unsubscribe = sseOn('plugin_connections_changed', refresh);
    refresh();
    return unsubscribe;
  }, [refresh]);
  useEffect(() => {
    const url = new URL(window.location.href);
    const wanted = url.searchParams.get('newConnection');
    if (!wanted || !types.some((type) => type.id === wanted)) return;
    setOpen({ type: wanted, connection: null });
    // Closing and reopening Settings must not reopen a discarded form.
    url.searchParams.delete('newConnection');
    window.history.replaceState(window.history.state, '', url);
  }, [types]);
  const close = useCallback(() => setOpen(null), []);
  const typeById = useMemo(() => new Map(types.map((type) => [type.id, type])), [types]);
  // An administrator's change, or anyone's under the `owner` policy, is
  // approved on save; everyone else waits for an administrator.
  const approvalRequired = approvals === null && policy !== 'owner';

  const openType = open && typeById.get(open.type);
  const initial = open?.connection ? connections.find((connection) => connection.id === open.connection) : null;
  // Deleted meanwhile, from another window or by its plugin: back to the list.
  if (openType && initial !== undefined) {
    return <ConnectionPage key={initial?.id ?? 'new'} type={openType} initial={initial} approvalRequired={approvalRequired} onChanged={refresh} onClose={close} />;
  }
  if (!loaded) return <PaneSkeleton rows={2} />;
  return (
    <div className="flex flex-col gap-5">
      {types.length === 0 && <PaneNote>{t('pluginConnections.noTypes')}</PaneNote>}
      {types.map((type) => {
        const own = connections.filter((connection) => connection.type === type.id);
        return (
          <SettingsSection key={type.id} title={type.label}>
            {own.map((connection) => (
              <ConnectionRow key={connection.id} connection={connection} onChanged={refresh} onEdit={() => setOpen({ type: type.id, connection: connection.id })} />
            ))}
            <SettingsRow variant="link" title={t('pluginConnections.add')} description={own.length === 0 ? type.description : undefined}
              onOpen={() => setOpen({ type: type.id, connection: null })} />
          </SettingsSection>
        );
      })}
      {approvals !== null && <Approvals rows={approvals} types={typeById} onChanged={refresh} />}
      <IntegrationReceiptsSettings />
    </div>
  );
}
