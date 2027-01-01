'use client';

/**
 * Settings › AI models › Providers: the default provider on top, then every
 * provider in two groups — "Connected" (a mission can run on it now) and
 * "Other providers" — with a search, one "Check" for every source, and the
 * picker's order in a "Reorder" mode. A row opens the provider's page, where
 * it is also switched on or off: the row stays one target, one status line.
 * "Add a provider" opens the page that offers the catalog or an endpoint.
 *
 * The daemon decides what a provider is and its status (the overview, at the
 * viewer's level of the screen): this list reads it and paints it.
 */
import { useCallback, useEffect, useMemo, useState, type ReactElement } from 'react';
import { ArrowUpDown, Check, Plus, RefreshCw, Search } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/kit/actions/button';
import { Input } from '@/components/kit/actions/input';
import { Select } from '@/components/kit/actions/select';
import { SettingsRow } from '@/components/kit/display/settings-row';
import { SettingsSection } from '@/components/kit/settings/settings-section';
import { BrandMark } from '@/components/brand-mark';
import { ProviderRow } from '@/components/provider-list/provider-row';
import type { Setting } from '@/components/settings/settings-row';
import { fetchProvidersOverview, type ProviderOverview, type ProvidersOverview } from '@/lib/provider-overview';
import { defaultChoices, groupProviders, verifyProviders } from '@/lib/provider-list';
import { apiErrorMessage } from '@/lib/api-error';
import { sseOn } from '@/lib/sse-stream';
import { t } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { ProvidersReorder } from './providers-reorder';

type Loaded =
  | { kind: 'loading' }
  | { kind: 'failed'; message: string }
  | { kind: 'ready'; overview: ProvidersOverview };

/** Events after which what the daemon says of a provider may have changed. */
const REFRESH_ON = ['backends_changed', 'plugins_changed'] as const;

const PREFERRED_KEY = 'TIMON_PREFERRED_BACKEND';
/** The selector's "let Timon choose" entry; never a backend id (those are slugs). */
const AUTO = '__auto__';

export function ProvidersList({ onOpen, onAdd, readOnly = false }: {
  /** Opens the page of one provider (`useProviderNavigation().open`). */
  onOpen: (id: string) => void;
  /** Opens the "Add a provider" page (`useProviderNavigation().add`). */
  onAdd?: () => void;
  /** The own-accounts level: the list and its search, without the default provider, Reorder or Check. */
  readOnly?: boolean;
}): ReactElement {
  const [loaded, setLoaded] = useState<Loaded>({ kind: 'loading' });
  const [query, setQuery] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [reordering, setReordering] = useState(false);

  const load = useCallback(async () => {
    try {
      setLoaded({ kind: 'ready', overview: await fetchProvidersOverview() });
    } catch (error) {
      setLoaded({ kind: 'failed', message: (error as Error).message });
    }
  }, []);

  useEffect(() => {
    void load();
    const offs = REFRESH_ON.map((kind) => sseOn(kind, () => { void load(); }));
    return () => { for (const off of offs) off(); };
  }, [load]);

  const verify = useCallback(async () => {
    setVerifying(true);
    try {
      const { failed } = await verifyProviders();
      if (failed.length) toast.error(t('providerList.verify.partial', { count: failed.length }), { description: failed.join('\n') });
      else toast.success(t('providerList.verify.done'));
    } finally {
      setVerifying(false);
      await load();
    }
  }, [load]);

  if (loaded.kind === 'loading') return <p className="m-0 text-kit-ui text-kit-muted-foreground">{t('common.loading')}</p>;
  if (loaded.kind === 'failed') return <p role="alert" className="m-0 text-kit-ui text-kit-destructive">{loaded.message}</p>;

  const { providers } = loaded.overview;
  return (
    <div className="space-y-6" data-providers-list>
      {readOnly ? null : <DefaultProvider overview={loaded.overview} onSaved={load} />}

      <div className="flex flex-wrap items-center gap-2">
        {reordering ? (
          <h4 className="m-0 flex-1 text-kit-ui font-semibold">{t('providerList.reorder.title')}</h4>
        ) : (
          <div className="min-w-48 flex-1">
            <Input size="sm" type="search" icon={<Search />} value={query} onChange={(event) => setQuery(event.target.value)}
              placeholder={t('providerList.search')} aria-label={t('providerList.search')} />
          </div>
        )}
        {readOnly ? null : <>
          <Button size="sm" variant={reordering ? 'primary' : 'ghost'} onClick={() => setReordering((on) => !on)}>
            {reordering ? <Check aria-hidden className="size-3.5" /> : <ArrowUpDown aria-hidden className="size-3.5" />}
            {t(reordering ? 'providerList.reorder.done' : 'providerList.reorder.start')}
          </Button>
          <Button size="sm" disabled={verifying} onClick={() => void verify()}>
            <RefreshCw aria-hidden className={cn('size-3.5', verifying && 'animate-spin')} />
            {t('providerList.verify.button')}
          </Button>
          {onAdd && !reordering ? (
            <Button variant="primary" size="sm" onClick={onAdd} data-add-provider-button>
              <Plus aria-hidden className="size-3.5" />
              {t('providerAdd.title')}
            </Button>
          ) : null}
        </>}
      </div>

      {reordering && !readOnly ? <ProvidersReorder onChanged={() => void load()} /> : (
        <ProviderGroups providers={providers} query={query} onOpen={onOpen} />
      )}
    </div>
  );
}

function ProviderGroups({ providers, query, onOpen }: {
  providers: readonly ProviderOverview[];
  query: string;
  onOpen: (id: string) => void;
}): ReactElement {
  const groups = useMemo(() => groupProviders(providers, query), [providers, query]);
  if (providers.length === 0) return <p className="m-0 text-kit-ui text-kit-muted-foreground">{t('providerList.empty')}</p>;
  if (groups.connected.length === 0 && groups.others.length === 0) {
    return <p className="m-0 text-kit-ui text-kit-muted-foreground">{t('providerList.noMatch', { query: query.trim() })}</p>;
  }
  return (
    <div className="space-y-6">
      <ProviderGroup id="connected" title={t('providerList.groups.connected')} providers={groups.connected} onOpen={onOpen} />
      <ProviderGroup id="others" title={t('providerList.groups.others')} providers={groups.others} onOpen={onOpen} />
    </div>
  );
}

function ProviderGroup({ id, title, providers, onOpen }: {
  id: string;
  title: string;
  providers: readonly ProviderOverview[];
  onOpen: (id: string) => void;
}): ReactElement | null {
  if (providers.length === 0) return null;
  const heading = `providers-group-${id}`;
  return (
    <section aria-labelledby={heading} data-provider-group={id} className="space-y-2">
      <h4 id={heading} className="m-0 text-kit-ui font-semibold text-kit-foreground-2">
        {title} <span className="font-normal tabular-nums text-kit-muted-foreground">{providers.length}</span>
      </h4>
      <ul className="m-0 flex list-none flex-col gap-0.5 rounded-kit-card bg-kit-surface-1 p-1">
        {providers.map((provider) => (
          <li key={provider.id}>
            <ProviderRow provider={provider} onOpen={() => onOpen(provider.id)} />
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * The provider a mission runs on when nothing names one: the same setting as
 * Settings › Auto switch (`TIMON_PREFERRED_BACKEND`). "Automatic" leaves the
 * choice to Timon, and says which provider that is now.
 */
function DefaultProvider({ overview, onSaved }: { overview: ProvidersOverview; onSaved: () => Promise<void> }): ReactElement {
  const [setting, setSetting] = useState<Setting | null>(null);
  const [saving, setSaving] = useState(false);

  const read = useCallback(async () => {
    const res = await fetch('/api/ui/settings', { cache: 'no-store' }).catch(() => null);
    if (!res?.ok) return;
    const body = await res.json() as { settings?: Setting[] };
    setSetting(body.settings?.find((row) => row.key === PREFERRED_KEY) ?? null);
  }, []);
  useEffect(() => { void read(); }, [read]);

  const choices = useMemo(() => defaultChoices(overview.providers), [overview.providers]);
  const current = String(setting?.value ?? '');
  const value = current && choices.some((choice) => choice.backend === current) ? current : AUTO;
  const locked = setting?.source === 'env' || setting?.source === 'config';
  const resolved = choices.find((choice) => choice.backend === overview.defaultBackend)?.label ?? null;

  const save = async (next: string) => {
    setSaving(true);
    try {
      const res = await fetch('/api/ui/settings', {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ key: PREFERRED_KEY, value: next === AUTO ? null : next }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        toast.error(apiErrorMessage(err, t('settingsPage.saveError')));
        return;
      }
      await read();
      await onSaved();
    } finally {
      setSaving(false);
    }
  };

  return (
    <SettingsSection data-default-provider>
      <SettingsRow
        variant="select"
        title={t('providerList.default.title')}
        description={locked ? t(setting?.source === 'config' ? 'settingsPage.definedInConfig' : 'settingsPage.forcedByEnv') : t('providerList.default.hint')}
        disabled={locked}
        control={(props) => (
          <Select
            {...props}
            size="sm"
            disabled={!setting || locked || saving}
            value={value}
            onValueChange={(next) => void save(next)}
            options={[
              { value: AUTO, label: resolved ? t('providerList.default.autoNamed', { name: resolved }) : t('providerList.default.auto') },
              ...choices.map((choice) => ({
                value: choice.backend, label: choice.label, icon: <BrandMark icon={choice.icon ?? undefined} brand={choice.brand ?? undefined} className="size-4" />,
              })),
            ]}
          />
        )}
      />
    </SettingsSection>
  );
}
