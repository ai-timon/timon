'use client';

/**
 * Secrets vault, write-only by default (spec `docs/SECRETS-VAULT.md` §9.2).
 *
 * The value input is empty on load, always — an existing secret is changed
 * through *Replace the value*, never by seeing what is stored. Reading it again
 * is a separate gesture (*Show*, `reveal-dialog.tsx`): account password, value
 * kept in that dialog's state only and wiped on close. The list and the sheet
 * never hold a value.
 *
 * This file loads the vault and routes between the list and the sheet of one
 * name (`?secret=<NAME>`); every derivation lives in `@/lib/secrets` so it can
 * be tested without a DOM.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { toast } from 'sonner';
import { SettingsSubpageView } from '@/components/settings/settings-pane';
import { t } from '@/lib/i18n';
import { sharedGet } from '@/lib/shared-read';
import {
  grantableBackends,
  groupSecrets,
  pluginGrantRequest,
  type SecretSummary,
} from '@/lib/secrets';
import {
  buildItems,
  folderGroups,
  inFolder,
  searchItems,
  whoLine,
  type FolderId,
  type VaultItem,
  type WorkspaceRef,
} from '@/lib/secrets-vault-view';
import { listBackendRows, listSecretRows } from './api';
import { ApartDialog } from './apart-dialog';
import { ConditionDialog, type ConditionRequest } from './condition-dialog';
import { EMPTY_ENV, type VaultEnv } from './env';
import { ImportDialog } from './import-dialog';
import { NewSecretDialog } from './new-secret-dialog';
import { PluginGrantDialog } from './plugin-grant-dialog';
import { ReplaceDialog } from './replace-dialog';
import { RevealDialog } from './reveal-dialog';
import { FolderSelect, SecretFolders, SecretItems } from './secret-list';
import { SecretSheet, valueTitle } from './secret-sheet';
import { useRun } from './use-run';
import { ValueDialog } from './value-dialog';
import { VaultPages } from './vault-frame';
import { VaultRow, VaultSettingsList } from './vault-settings-list';

type Project = { slug: string; name?: string; workspace?: string | null };
type Agent = { name: string; project?: string | null };
type Plugin = { id: string; label: string | null };

/** `footer` ends the folders column. `compact` (Settings) is one row, which
 *  opens page after page: the list, the sheet of one value, a step on it. It
 *  sits over another page, so it keeps what is open to itself: the page behind
 *  only gives way to the full page when asked to. */
export function SecretsClient({ footer, compact = false }: { footer?: React.ReactNode; compact?: boolean } = {}): React.ReactElement {
  const [secrets, setSecrets] = useState<SecretSummary[]>([]);
  const [env, setEnv] = useState<VaultEnv>(EMPTY_ENV);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [importing, setImporting] = useState(false);
  const [replacing, setReplacing] = useState<{ id: string; name: string; label: string } | null>(null);
  const [revealing, setRevealing] = useState<{ id: string; name: string } | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [apart, setApart] = useState<string | null>(null);
  const [condition, setCondition] = useState<{ name: string; kind?: ConditionRequest['kind']; rowId?: string } | null>(null);
  const router = useRouter();
  const searchParams = useSearchParams();
  const [listOpen, setListOpen] = useState(false);
  const [openHere, setOpenHere] = useState<{ id?: string; name?: string } | null>(null);
  const selected = compact ? openHere?.name ?? null : searchParams?.get('secret') ?? null;
  // A plugin consent card lands here (`?grant=<NAME>&plugin=<id>`, TODO #597).
  const grantRequest = useMemo(
    () => (searchParams && !compact ? pluginGrantRequest(searchParams) : null),
    [searchParams, compact],
  );

  const load = useCallback(async () => {
    try {
      setSecrets(await listSecretRows());
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, []);
  const run = useRun(load);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    void (async () => {
      const [rp, ra, rg, backendRows, rw] = await Promise.all([
        fetch('/api/ui/projects', { cache: 'no-store' }),
        sharedGet('/api/ui/agents'),
        fetch('/api/ui/plugins', { cache: 'no-store' }),
        listBackendRows(),
        // Only groups the folders: a refusal leaves them flat.
        fetch('/api/ui/workspaces', { cache: 'no-store' }).catch(() => null),
      ]);
      const jp = rp.ok ? ((await rp.json()) as { projects?: Project[] }) : {};
      const jw = rw?.ok ? ((await rw.json().catch(() => ({}))) as { workspaces?: WorkspaceRef[] }) : {};
      const ja = ra.ok ? ((await ra.json()) as { agents?: Agent[] }) : {};
      const jg = rg.ok ? ((await rg.json()) as { plugins?: (Plugin & { source?: string })[] }) : {};
      const backends = grantableBackends(backendRows.installed, backendRows.catalogue);
      const names = new Map(backends.map((b) => [b.value, b.label]));
      setEnv({
        projects: jp.projects ?? [],
        workspaces: (jw.workspaces ?? []).map((w) => ({ slug: w.slug, name: w.name, color: w.color ?? null })),
        agents: (ja.agents ?? []).map((a) => ({ name: a.name, project: a.project ?? null })),
        // Bundled modules are product code: they never ask the vault by grant.
        plugins: (jg.plugins ?? [])
          .filter((p) => p.source === 'third-party')
          .map((p) => ({ id: p.id, label: p.label ?? null })),
        backends,
        backendName: (id) => names.get(id) ?? id,
      });
    })();
  }, []);

  const groups = useMemo(() => groupSecrets(secrets), [secrets]);
  const items = useMemo(() => buildItems(groups, env.agents), [groups, env.agents]);
  const folderTree = useMemo(
    () => folderGroups(items, new Map(env.projects.map((p) => [p.slug, p.workspace ?? null])), env.workspaces),
    [items, env.projects, env.workspaces],
  );
  const existingNames = useMemo(() => new Set(groups.map((g) => g.name)), [groups]);
  const [folder, setFolder] = useState<FolderId>('all');
  const [query, setQuery] = useState('');
  const rowById = (id: string | null): SecretSummary | null => secrets.find((s) => s.id === id) ?? null;
  // `?id=<row>` opens one value; `?secret=<NAME>` (links from chats and sheets) opens its shared value, else its first.
  const selectedId = compact ? openHere?.id ?? null : searchParams?.get('id') ?? null;
  const item: VaultItem | null =
    (selectedId ? items.find((i) => i.row.id === selectedId) : null) ??
    (selected ? items.find((i) => i.row.name === selected && i.row === i.group.general) ?? items.find((i) => i.row.name === selected) : null) ??
    null;
  const sentence = (i: VaultItem): string => whoLine(i, t, env.backendName);
  const shown = useMemo(
    () => searchItems(items.filter((i) => inFolder(i, folder)), query, (i) => whoLine(i, t, env.backendName)),
    [items, folder, query, env.backendName],
  );
  const folderTitle =
    folder === 'all' ? t('secretsPage.vault.folder.all')
      : folder === 'todo' ? t('secretsPage.vault.folder.todo')
        : folder === 'everyone' ? t('secretsPage.vault.who.everyone')
          : folder === 'none' ? t('secretsPage.vault.who.nobody')
            : folder === 'plugins' ? t('secretsPage.vault.folder.plugins')
              : t('secretsPage.vault.who.project', { name: folder.slice('project:'.length) });

  const openItem = (i: VaultItem): void => {
    if (compact) setOpenHere({ id: i.row.id });
    else router.push(`/secrets?id=${encodeURIComponent(i.row.id)}`);
  };
  const openName = (name: string): void => {
    if (compact) setOpenHere({ name });
    else router.push(`/secrets?secret=${encodeURIComponent(name)}`);
  };
  const back = (): void => {
    if (compact) setOpenHere(null);
    else router.push('/secrets');
  };
  const conditionRequest = useMemo<ConditionRequest | null>(() => {
    const target = condition ? groups.find((g) => g.name === condition.name) : undefined;
    if (!condition || !target) return null;
    return { group: target, kind: condition.kind, row: target.rows.find((r) => r.id === condition.rowId) };
  }, [condition, groups]);

  const picker = <FolderSelect items={items} groups={folderTree} folder={folder} onFolder={setFolder} />;
  const sheetOf = (open: VaultItem): React.ReactElement => (
    <SecretSheet
      item={open}
      env={env}
      run={run}
      onClose={back}
      onExpand={compact ? () => router.push(`/secrets?id=${encodeURIComponent(open.row.id)}`) : undefined}
      onReplace={(row) => setReplacing({ id: row.id, name: row.name, label: valueTitle(row) })}
      onReveal={(row) => setRevealing({ id: row.id, name: row.name })}
      onEditAccess={(row) => setEditingId(row.id)}
      onCondition={(request) => setCondition({ name: request.group.name, kind: request.kind, rowId: request.row?.id })}
      onAddApart={(g) => setApart(g.name)}
      onDeleted={back}
    />
  );
  const steps = <>
      <NewSecretDialog
        open={creating}
        run={run}
        onClose={() => setCreating(false)}
        onCreated={(name) => {
          setCreating(false);
          openName(name);
        }}
      />
      <ImportDialog
        open={importing}
        env={env}
        existing={existingNames}
        run={run}
        onClose={() => setImporting(false)}
      />
      <ReplaceDialog target={replacing} run={run} onClose={() => setReplacing(null)} />
      <RevealDialog secret={revealing} onClose={() => setRevealing(null)} />
      <ValueDialog
        row={rowById(editingId)}
        env={env}
        run={run}
        onClose={() => setEditingId(null)}
      />
      <ApartDialog group={groups.find((g) => g.name === apart) ?? null} env={env} run={run} onClose={() => setApart(null)} />
      <ConditionDialog request={conditionRequest} env={env} run={run} onClose={() => setCondition(null)} />
  </>;

  if (compact) {
    const stepOpen = creating || importing || replacing !== null || revealing !== null || editingId !== null || apart !== null || conditionRequest !== null;
    // Each page stays under the one it opened, hidden: its search, its folds and its place are kept.
    return (
      <VaultPages value={item?.row.name ?? t('secretsPage.title')}>
        <div hidden={listOpen}><VaultRow items={items} loading={loading} onOpen={() => setListOpen(true)} /></div>
        {listOpen ? (
          <div hidden={item !== null || stepOpen}>
            <SettingsSubpageView title={t('secretsPage.title')} parent={t('settingsDialog.tab.security.vault')} onBack={() => setListOpen(false)}>
              <VaultSettingsList
                items={shown}
                query={query}
                onQuery={setQuery}
                loading={loading}
                empty={secrets.length === 0}
                onOpen={openItem}
                onNew={() => setCreating(true)}
                onImport={() => setImporting(true)}
                onExpand={() => router.push('/secrets')}
                sentence={sentence}
                picker={picker}
              />
            </SettingsSubpageView>
          </div>
        ) : null}
        {listOpen && item ? (
          <div hidden={stepOpen}>
            <SettingsSubpageView key={item.row.id} title={item.row.name} parent={t('secretsPage.title')} onBack={back}>{sheetOf(item)}</SettingsSubpageView>
          </div>
        ) : null}
        {steps}
      </VaultPages>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Folders, items, the sheet of one value: a password manager's three columns. Narrow, the sheet replaces the rest. */}
      {/* Stacked, the rows keep their own height: a short list leaves no gap above it. */}
      <div className="grid min-h-0 flex-1 content-start gap-3 lg:content-normal lg:grid-cols-[13rem_minmax(0,1fr)_minmax(22rem,26rem)]">
        <div className={`min-w-0 ${item ? 'hidden lg:block' : ''}`}>
          <h1 className="m-0 mb-4 px-2.5 text-[18px] font-semibold">{t('secretsPage.title')}</h1>
          {/* Narrow, the folders are the select at the top of the list. */}
          <div className="hidden lg:block">
            <SecretFolders items={items} groups={folderTree} folder={folder} onFolder={setFolder} />
          </div>
          {footer ? <div className="mt-8 px-2.5" data-secrets-footer>{footer}</div> : null}
        </div>
        <div className={`min-h-0 min-w-0 overflow-auto rounded-2xl bg-card ${item ? 'hidden lg:block' : ''}`}>
          <SecretItems
            items={shown}
            title={folderTitle}
            query={query}
            onQuery={setQuery}
            selected={item?.row.id ?? null}
            loading={loading}
            empty={!loading && secrets.length === 0}
            onOpen={openItem}
            onNew={() => setCreating(true)}
            onImport={() => setImporting(true)}
            sentence={sentence}
            picker={picker}
          />
        </div>
        <aside className={`min-h-0 min-w-0 overflow-auto rounded-2xl bg-card px-5 py-5 ${item ? '' : 'hidden lg:block'}`} data-secret-panel>
          {item ? sheetOf(item) : (selected || selectedId) && !loading ? (
            <p className="m-0 text-[13.5px] text-muted-foreground">{t('secretsPage.gone', { name: selected ?? '' })}</p>
          ) : (
            <p className="m-0 text-[13px] text-muted-foreground">{t('secretsPage.vault.pick')}</p>
          )}
        </aside>
      </div>

      {steps}

      <PluginGrantDialog
        request={grantRequest}
        pluginLabel={env.plugins.find((p) => p.id === grantRequest?.plugin)?.label ?? null}
        onClose={() => router.replace('/secrets')}
        onGranted={() => {
          router.replace('/secrets');
          void load();
        }}
      />
    </div>
  );
}
