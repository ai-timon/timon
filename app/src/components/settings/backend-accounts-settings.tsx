'use client';

/**
 * Subscription accounts of a provider (TODO #52), as the Connection section of
 * its page carries them (`provider-connection-section.tsx`).
 *
 * Lists the accounts the viewer may see, adds one, and signs it in from the
 * browser: the CLI runs on the daemon's machine, so the person opens the
 * provider's page here and either pastes back the code it shows (claude) or
 * types the device code Timon shows on that page (codex). A user signs in
 * their own accounts; the superadmin signs in anyone's, and adds accounts for
 * anyone or for the instance (missions nobody owns).
 */

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactElement } from 'react';
import { toast } from 'sonner';
import { Check, Copy, ExternalLink, Plus } from 'lucide-react';

import { Button } from '@/components/kit/actions/button';
import { Checkbox } from '@/components/kit/actions/checkbox';
import { Input } from '@/components/kit/actions/input';
import { NativeSelect } from '@/components/settings/native-select';
import { DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { ProviderSettingRow } from '@/components/provider-page/provider-section';
import { BrandMark } from '@/components/brand-mark';
import { useMe } from '@/hooks/use-me';
import { actingUser } from '@/lib/auth';
import { refreshBackendCatalog, useBackendCatalog, type BackendName } from '@/lib/backends';
import {
  accountStatus, cancelLogin, cleanPastedCode, createAccount, deleteAccount, fetchAccounts,
  loginFailureText, readLogin, renameAccount, sendLoginCode, setAccountGrants, startLogin,
  type AccountLogin, type AccountStatus, type AccountsPage, type BackendAccount,
} from '@/lib/backend-accounts';
import { copyToClipboard } from '@/lib/clipboard';
import { t } from '@/lib/i18n';
import { formatTime } from '@/lib/intl';
import { useSignInFlow } from '@/lib/use-sign-in-flow';
import { cn } from '@/lib/utils';
import { useInlineConfirm } from './use-inline-confirm';

const POLL_MS = 1500;
/** An account as the core's directory names it: never an e-mail. */
type UserOption = { id: string; name: string };

/** What is open under a row: one thing at a time. */
type Panel = { id: string; kind: 'login' | 'rename' | 'grants' };

const STATUS_TONE: Record<AccountStatus, string> = {
  connected: 'bg-emerald-500/15 text-kit-success',
  notConnected: 'bg-kit-surface-2 text-kit-muted-foreground',
  reauth: 'bg-kit-warning/10 text-kit-warning',
  cooldown: 'bg-kit-warning/10 text-kit-warning',
};

export function AccountStatusChip({ account }: { account: BackendAccount }): ReactElement {
  const status = accountStatus(account);
  return (
    <span className={cn('shrink-0 rounded-full px-2 py-0.5 text-kit-small', STATUS_TONE[status])}>
      {status === 'cooldown' && account.cooldownUntil
        ? t('backendAccounts.status.cooldownUntil', { time: formatTime(account.cooldownUntil) })
        : t(`backendAccounts.status.${status}`)}
    </span>
  );
}

/** The sign-in address in full, with a button that puts it on the clipboard. */
function LoginAddress({ url }: { url: string }): ReactElement {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    if (await copyToClipboard(url)) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } else {
      toast.error(t('backendAccounts.login.copyFailed'));
    }
  };
  return (
    <div className="flex items-start gap-2">
      <a href={url} target="_blank" rel="noopener noreferrer"
        className="min-w-0 flex-1 select-all break-all text-kit-small leading-snug text-kit-muted-foreground underline-offset-2 hover:underline">
        {url}
      </a>
      <Button size="sm" className="shrink-0" onClick={() => void copy()}>
        {copied ? <Check className="size-3" aria-hidden /> : <Copy className="size-3" aria-hidden />}
        {copied ? t('backendAccounts.login.copied') : t('backendAccounts.login.copy')}
      </Button>
    </div>
  );
}

/**
 * What the person has to do right now, for one flow. Stateless: the pane owns
 * the flow and the pasted text.
 */
export function AccountLoginPrompt({ login, problem = null, code, busy, onCode, onSubmit, onRetry, onClose, signInWith, connected }: {
  login: AccountLogin | null;
  /** The daemon refused to start the sign-in: its reason, in place of a flow. */
  problem?: string | null;
  code: string;
  busy: boolean;
  onCode: (value: string) => void;
  onSubmit: () => void;
  onRetry: () => void;
  onClose: () => void;
  /** The first step's words, when the sign-in is not an account's (the host's own). */
  signInWith?: string;
  /** What success says, when it is not "Signed in as …" (a long-lived token). */
  connected?: string;
}): ReactElement {
  const failure = problem ?? (login?.state === 'failed' ? loginFailureText(login) : null);
  if (failure !== null) {
    return (
      <div className="space-y-2">
        <p role="alert" className="text-kit-small text-kit-destructive">{failure}</p>
        <div className="flex gap-2">
          <Button size="sm" onClick={onRetry}>{t('backendAccounts.login.retry')}</Button>
          <Button size="sm" variant="ghost" onClick={onClose}>{t('backendAccounts.login.close')}</Button>
        </div>
      </div>
    );
  }
  if (!login || login.state === 'starting') {
    return <p className="text-kit-small text-kit-muted-foreground">{t('backendAccounts.login.starting')}</p>;
  }
  if (login.state === 'connected') {
    return <p className="text-kit-small text-kit-success">{connected ?? t('backendAccounts.login.connected', { identity: login.identity ?? '' })}</p>;
  }
  if (login.state === 'verifying' || login.codeSent) {
    return <p className="text-kit-small text-kit-muted-foreground">{t('backendAccounts.login.verifying')}</p>;
  }
  const prompt = login.prompt;
  if (!prompt) return <p className="text-kit-small text-kit-muted-foreground">{t('backendAccounts.login.starting')}</p>;
  const link = (
    <a href={prompt.url} target="_blank" rel="noopener noreferrer"
      className="inline-flex items-center gap-1 text-kit-small font-medium text-kit-primary-text underline-offset-2 hover:underline">
      {t('backendAccounts.login.openPage')}
      <ExternalLink className="size-3" aria-hidden />
    </a>
  );
  // Some desktops open nothing from a link: the address stays readable,
  // selectable and copyable so the person can paste it in any browser.
  const address = <LoginAddress url={prompt.url} />;
  if (prompt.kind === 'device-code') {
    return (
      <div className="space-y-2">
        <p className="text-kit-small leading-snug">{t('backendAccounts.login.deviceStep1')} {link}</p>
        {address}
        <p className="text-kit-small leading-snug">{t('backendAccounts.login.deviceStep2')}</p>
        {/* code-font: one-time code the person types on the provider's page */}
        <p className="select-all font-mono text-[18px] font-semibold tracking-widest">{prompt.code}</p>
        <p className="text-kit-small text-kit-muted-foreground">{t('backendAccounts.login.deviceWaiting')}</p>
      </div>
    );
  }
  return (
    <form className="space-y-2" onSubmit={(event: FormEvent) => { event.preventDefault(); onSubmit(); }}>
      <p className="text-kit-small leading-snug">{signInWith ?? t('backendAccounts.login.pasteStep1')} {link}</p>
      {address}
      <Input label={t('backendAccounts.login.pasteStep2')} value={code} autoComplete="off" spellCheck={false}
        placeholder={t('backendAccounts.login.pastePlaceholder')} onChange={(e) => onCode(e.target.value)} />
      <Button variant="primary" type="submit" size="sm" disabled={busy || cleanPastedCode(code) === ''}>
        {t('backendAccounts.login.submit')}
      </Button>
    </form>
  );
}

/** One flow, from its start to its verdict. Leaving the panel cancels it. */
function LoginPanel({ account, onFinished }: { account: BackendAccount; onFinished: () => void }): ReactElement {
  const { login, problem, over, code, setCode, busy, submit, retry } = useSignInFlow(`account:${account.id}`, {
    start: () => startLogin(account.id),
    read: () => readLogin(account.id),
    sendCode: (pasted) => sendLoginCode(account.id, pasted),
    cancel: () => cancelLogin(account.id),
    onConnected: (signedIn) => {
      toast.success(t('backendAccounts.login.connected', { identity: signedIn.identity ?? '' }));
      onFinished();
    },
  }, POLL_MS);

  return (
    <div className="flex min-w-0 flex-col gap-4 py-1">
      <AccountLoginPrompt
        login={login}
        problem={problem}
        code={code}
        busy={busy}
        onCode={setCode}
        onSubmit={() => void submit()}
        onRetry={retry}
        onClose={onFinished}
      />
      {!over && (
        <Button size="sm" variant="ghost" onClick={onFinished}>
          {t('backendAccounts.login.cancel')}
        </Button>
      )}
    </div>
  );
}

/** A gesture on an account's row. */
export type AccountGesture = 'connect' | 'reconnect' | 'rename' | 'assign' | 'delete';

/**
 * Which gesture a row shows and which wait in its "…" menu. Signing in is the
 * one visible action only when the account needs it; nothing at all while a
 * panel is open under the row, or for an account the viewer only uses.
 */
export function accountGestures(status: AccountStatus, options: { canManage: boolean; panelOpen: boolean; rename: boolean; assign: boolean }): {
  primary: AccountGesture | null;
  menu: AccountGesture[];
} {
  if (!options.canManage || options.panelOpen) return { primary: null, menu: [] };
  const signIn: AccountGesture = status === 'notConnected' ? 'connect' : 'reconnect';
  const needsSignIn = status === 'notConnected' || status === 'reauth';
  return {
    primary: needsSignIn ? signIn : null,
    menu: [
      ...(needsSignIn ? [] : [signIn]),
      ...(options.rename ? ['rename' as const] : []),
      ...(options.assign ? ['assign' as const] : []),
      'delete',
    ],
  };
}

export function AccountRow({ account, ownerName, canManage, panelOpen, icon, grantees, onSignIn, onRename, onAssign, onDelete, children }: {
  account: BackendAccount;
  ownerName: string | null;
  canManage: boolean;
  /** A panel is open under the row: its own buttons step aside. */
  panelOpen: boolean;
  icon: ReactElement;
  /** Names of the users it is assigned to; shown to the superadmin only. */
  grantees?: string[];
  onSignIn: () => void;
  onRename?: () => void;
  /** Present for the superadmin, who alone assigns an account. */
  onAssign?: () => void;
  onDelete: () => void;
  children?: ReactElement | null;
}): ReactElement {
  const status = accountStatus(account);
  const gestures = accountGestures(status, { canManage, panelOpen, rename: onRename !== undefined, assign: onAssign !== undefined });
  const details = [
    account.identity ? t('backendAccounts.signedInAs', { identity: account.identity }) : t('backendAccounts.notSignedIn'),
    ...(ownerName !== null ? [ownerName] : []),
    ...(grantees && grantees.length > 0 ? [t('backendAccounts.assignedTo', { names: grantees.join(', ') })] : []),
  ];
  const run: Record<AccountGesture, () => void> = {
    connect: onSignIn,
    reconnect: onSignIn,
    rename: () => onRename?.(),
    assign: () => onAssign?.(),
    delete: onDelete,
  };
  return (
    <ProviderSettingRow
      data-account-row={account.id}
      leading={icon}
      title={<><span className="truncate">{account.name}</span><AccountStatusChip account={account} /></>}
      status={<span className="block truncate">{details.join(' · ')}</span>}
      action={gestures.primary ? (
        <Button size="sm" onClick={run[gestures.primary]}>{t(`backendAccounts.${gestures.primary}`)}</Button>
      ) : null}
      menuLabel={t('providerPage.connection.accountMore', { name: account.name })}
      menu={gestures.menu.length > 0 ? gestures.menu.map((gesture) => (
        <DropdownMenuItem key={gesture} onSelect={run[gesture]}
          variant={gesture === 'delete' ? 'destructive' : 'default'}>
          {t(`backendAccounts.${gesture}`)}
        </DropdownMenuItem>
      )) : null}
    >
      {children ?? null}
    </ProviderSettingRow>
  );
}

/** The account's display name, from its row. A taken name answers 409. */
export function RenamePanel({ account, onDone, onCancel }: {
  account: BackendAccount;
  onDone: () => void;
  onCancel: () => void;
}): ReactElement {
  const [name, setName] = useState(account.name);
  const [busy, setBusy] = useState(false);
  const trimmed = name.trim();
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      await renameAccount(account.id, trimmed);
      toast.success(t('backendAccounts.renamed'));
      onDone();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('backendAccounts.errorGeneric'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={(event) => void submit(event)} className="flex flex-col gap-2 py-1 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1">
        <Input size="sm" value={name} maxLength={60} autoFocus
          aria-label={t('backendAccounts.renameLabel', { name: account.name })}
          onChange={(e) => setName(e.target.value)} />
      </div>
      <div className="flex shrink-0 justify-end gap-2">
        <Button size="sm" variant="ghost" onClick={onCancel}>{t('backendAccounts.renameCancel')}</Button>
        <Button variant="primary" type="submit" size="sm" disabled={busy || trimmed === '' || trimmed === account.name}>
          {t('backendAccounts.renameSave')}
        </Button>
      </div>
    </form>
  );
}

/**
 * Who else may use the account (superadmin). The owner uses it anyway and is
 * not offered; what is saved replaces the previous list.
 */
export function GrantsPanel({ account, users, onDone, onCancel }: {
  account: BackendAccount;
  users: UserOption[];
  onDone: () => void;
  onCancel: () => void;
}): ReactElement {
  const [chosen, setChosen] = useState<Set<string>>(() => new Set(account.grantedTo ?? []));
  const [busy, setBusy] = useState(false);
  const candidates = users.filter((user) => user.id !== account.ownerUserId);
  const toggle = (id: string) => setChosen((current) => {
    const next = new Set(current);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
  });
  const save = async () => {
    setBusy(true);
    try {
      // The list replaces the previous one: a grantee this pane does not list
      // (a disabled account, say) stays as it was.
      await setAccountGrants(account.id, [...chosen].filter((id) => id !== account.ownerUserId));
      toast.success(t('backendAccounts.grants.saved'));
      onDone();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('backendAccounts.errorGeneric'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex min-w-0 flex-col gap-4 py-1">
      <div className="space-y-1">
        <p className="text-kit-small font-medium">{t('backendAccounts.grants.title')}</p>
        <p className="max-w-[65ch] text-kit-small leading-snug text-kit-muted-foreground">{t('backendAccounts.grants.hint')}</p>
      </div>
      {candidates.length === 0 ? (
        <p className="text-kit-small text-kit-muted-foreground">{t('backendAccounts.grants.empty')}</p>
      ) : (
        <div className="space-y-1">
          {candidates.map((user) => (
            <Checkbox key={user.id} label={user.name || user.id} checked={chosen.has(user.id)} onChange={() => toggle(user.id)} />
          ))}
        </div>
      )}
      <div className="flex justify-end gap-2">
        <Button size="sm" variant="ghost" onClick={onCancel}>{t('backendAccounts.grants.cancel')}</Button>
        <Button variant="primary" size="sm" disabled={busy || candidates.length === 0} onClick={() => void save()}>
          {t('backendAccounts.grants.save')}
        </Button>
      </div>
    </div>
  );
}

function AddAccountForm({ backends, users, superadmin, onCreated, onCancel }: {
  backends: BackendName[];
  users: UserOption[];
  superadmin: boolean;
  onCreated: (account: BackendAccount) => void;
  onCancel: () => void;
}): ReactElement {
  const [backend, setBackend] = useState<BackendName>(backends[0] ?? '');
  const [name, setName] = useState('');
  // '' = the viewer, 'instance' = missions nobody owns, else a user id.
  const [owner, setOwner] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      const account = await createAccount({
        backend, name: name.trim(),
        ...(owner === '' ? {} : { ownerUserId: owner === 'instance' ? null : owner }),
      });
      onCreated(account);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('backendAccounts.errorGeneric'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={(event) => void submit(event)} className="flex min-w-0 flex-col gap-4 py-1">
      {/* On a provider page there is often one backend only: nothing to choose. */}
      {backends.length > 1 && (
        <NativeSelect label={t('backendAccounts.form.backend')} value={backend} onChange={(e) => setBackend(e.target.value)}>
          {backends.map((id) => <option key={id} value={id}>{id}</option>)}
        </NativeSelect>
      )}
      <Input label={t('backendAccounts.form.name')} value={name} maxLength={60} placeholder={t('backendAccounts.form.namePlaceholder')}
        onChange={(e) => setName(e.target.value)} />
      {superadmin && (
        <NativeSelect label={t('backendAccounts.form.owner')} value={owner} onChange={(e) => setOwner(e.target.value)}>
          <option value="">{t('backendAccounts.form.ownerMe')}</option>
          <option value="instance">{t('backendAccounts.form.ownerInstance')}</option>
          {users.map((user) => <option key={user.id} value={user.id}>{user.name || user.id}</option>)}
        </NativeSelect>
      )}
      <div className="flex justify-end gap-2">
        <Button size="sm" variant="ghost" onClick={onCancel}>{t('backendAccounts.form.cancel')}</Button>
        <Button variant="primary" type="submit" size="sm" disabled={busy || !backend || name.trim() === ''}>{t('backendAccounts.form.create')}</Button>
      </div>
    </form>
  );
}

/**
 * The accounts the viewer may see, with every gesture on them: add, sign in,
 * rename, assign, delete. `backends` narrows it to the accounts of these
 * backends, and what may be added to them (a provider page); `onChanged` is
 * called after any change it made, once the list is read again.
 */
export function BackendAccountsList({ backends, onChanged }: {
  backends?: readonly BackendName[];
  onChanged?: () => void;
} = {}): ReactElement {
  const me = useMe();
  const superadmin = actingUser(me)?.is_superadmin === true;
  const catalog = useBackendCatalog();
  const [page, setPage] = useState<AccountsPage | null>(null);
  const [users, setUsers] = useState<UserOption[]>([]);
  const [adding, setAdding] = useState(false);
  const [panel, setPanel] = useState<Panel | null>(null);
  const confirm = useInlineConfirm();

  const load = useCallback(async () => {
    try {
      setPage(await fetchAccounts());
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('backendAccounts.errorGeneric'));
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    if (!superadmin) return;
    void fetch('/api/ui/users/directory', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : { users: [] }))
      .then((body: { users?: UserOption[] }) => setUsers(body.users ?? []))
      .catch(() => setUsers([]));
  }, [superadmin]);

  const userNames = useMemo(() => new Map(users.map((user) => [user.id, user.name || user.id])), [users]);
  // A new array each render from a caller would restart the effects below: compare by content.
  const scopeKey = backends ? backends.join('\n') : null;
  const scoped = useMemo(() => {
    if (page === null || scopeKey === null) return page;
    const keep = new Set(scopeKey.split('\n'));
    return { accounts: page.accounts.filter((a) => keep.has(a.backend)), backends: page.backends.filter((id) => keep.has(id)) };
  }, [page, scopeKey]);
  const changed = useRef(onChanged);
  changed.current = onChanged;
  const finished = useCallback(() => {
    setPanel(null);
    void load().then(() => changed.current?.());
    // The selectors read account states from the catalogue.
    refreshBackendCatalog();
  }, [load]);

  const remove = async (account: BackendAccount) => {
    if (!(await confirm.ask({ title: t('backendAccounts.deleteConfirm', { name: account.name }), confirmLabel: t('confirmDialog.delete'), destructive: true }, account.id))) return;
    try {
      await deleteAccount(account.id);
      toast.success(t('backendAccounts.deleted'));
      if (panel?.id === account.id) setPanel(null);
      await load();
      refreshBackendCatalog();
      changed.current?.();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('backendAccounts.errorGeneric'));
    }
  };

  const ownerLabel = (account: BackendAccount): string | null => {
    if (!superadmin || account.mine) return null;
    if (account.ownerUserId === null) return t('backendAccounts.ownerInstance');
    return userNames.get(account.ownerUserId) ?? account.ownerUserId;
  };

  const iconOf = (backend: BackendName): ReactElement => {
    const entry = catalog.backends.find((candidate) => candidate.id === backend);
    return <BrandMark icon={entry?.icon} brand={entry?.brand} className="size-4 shrink-0" />;
  };

  return (
    <>
      {scoped === null && <p className="m-0 px-3 py-2.5 text-kit-small text-kit-muted-foreground">{t('backendAccounts.loading')}</p>}
      {scoped !== null && scoped.accounts.length === 0 && !adding && (
        <p className="m-0 px-3 py-2.5 text-kit-small text-kit-muted-foreground">{t('backendAccounts.empty')}</p>
      )}
      {scoped?.accounts.map((account) => {
        const open = panel?.id === account.id ? panel.kind : null;
        return (
          <AccountRow
            key={account.id}
            account={account}
            ownerName={ownerLabel(account)}
            canManage={superadmin || account.mine}
            panelOpen={open !== null}
            icon={iconOf(account.backend)}
            grantees={superadmin ? (account.grantedTo ?? []).map((id) => userNames.get(id) ?? id) : undefined}
            onSignIn={() => setPanel({ id: account.id, kind: 'login' })}
            onRename={() => setPanel({ id: account.id, kind: 'rename' })}
            {...(superadmin ? { onAssign: () => setPanel({ id: account.id, kind: 'grants' }) } : {})}
            onDelete={() => void remove(account)}
          >
            {open === 'login' ? <LoginPanel account={account} onFinished={finished} />
              : open === 'rename' ? <RenamePanel account={account} onDone={finished} onCancel={() => setPanel(null)} />
              : open === 'grants' ? <GrantsPanel account={account} users={users} onDone={finished} onCancel={() => setPanel(null)} />
              : confirm.question(account.id)}
          </AccountRow>
        );
      })}
      {scoped !== null && scoped.backends.length > 0 && (adding ? (
        <div className="px-1 py-1">
          <AddAccountForm
            backends={scoped.backends}
            users={users}
            superadmin={superadmin}
            onCancel={() => setAdding(false)}
            onCreated={(account) => {
              setAdding(false);
              void load().then(() => {
                setPanel({ id: account.id, kind: 'login' });
                changed.current?.();
              });
            }}
          />
        </div>
      ) : (
        <div className="px-1 py-0.5">
          <Button size="sm" variant="ghost" onClick={() => setAdding(true)}>
            <Plus aria-hidden className="size-3.5" />
            {t('backendAccounts.add')}
          </Button>
        </div>
      ))}
    </>
  );
}
