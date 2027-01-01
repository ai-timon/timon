'use client';

/**
 * The own-settings section of a provider page (`settings.provider.section`,
 * key `settings`), for a provider the user added by hand only: one row per
 * backend — its picture, its name in the selectors and the address it reaches
 * — with "Edit" unfolding a form that holds the name, the picture and, folded
 * under Advanced, the protocol, address and key. An official provider has
 * none of these to change: the section stays away from its page. A provider
 * plugin's own settings (the long-lived Claude token…) are its sections,
 * registered right after this one (`order` 400 to 500).
 *
 * The key is write-only, as everywhere: the daemon never sends it back, so the
 * field is empty and typing one replaces the stored key. What the daemon warns
 * about the backend's file (a credential written in clear text) shows under
 * its row, in permanence: it is something to fix.
 */
import { useState, type ReactElement } from 'react';
import { AlertTriangle, CheckCircle2, Pencil } from 'lucide-react';
import { toast } from 'sonner';
import { BrandMark } from '@/components/brand-mark';
import { Button } from '@/components/kit/actions/button';
import { Disclosure } from '@/components/kit/settings/disclosure';
import { RowForm } from '@/components/provider-page/row-form';
import { useInlineConfirm } from '@/components/settings/use-inline-confirm';
import { DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/kit/actions/input';
import { ProviderSection, ProviderSettingRow } from '@/components/provider-page/provider-section';
import { useProviderPage } from '@/components/provider-page/provider-page-context';
import { t } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import {
  destinationHost, outcomeMessage, settingsErrorKey, settingsPayload, testPayload,
  type BackendForm, type CustomBackend, type TestOutcome,
} from './form';
import { ProtocolChoice } from './endpoint-form';
import { PictoPanel } from './picto-panel';
import { backendErrorText, CUSTOM_API, patchBackend, useBackendDraft, useProviderBackends, type ProtocolOption } from './provider-backends';

type Verdict = ReturnType<typeof outcomeMessage>;

const TONE_CLASS: Readonly<Record<Verdict['tone'], string>> = {
  ok: 'text-kit-success',
  warn: 'text-kit-warning',
  error: 'text-kit-destructive',
};

/** A backend whose settings are the user's: added by hand, or one whose file warns about something. */
export function hasOwnSettings(backend: Pick<CustomBackend, 'origin' | 'warnings'>): boolean {
  return (!backend.origin || backend.origin === 'file') || backend.warnings.length > 0;
}

export function ProviderSettingsSection(): ReactElement | null {
  const page = useProviderPage();
  const { backends, protocols, reload } = useProviderBackends(page?.provider.backends.map((backend) => backend.id) ?? []);
  const own = backends.filter(hasOwnSettings);
  if (!page || own.length === 0) return null;
  const saved = async (): Promise<void> => {
    await reload();
    await page.refresh();
  };
  return (
    <ProviderSection title={t('providerPage.settings.title')}>
      {own.map((backend) => (
        <BackendSettings key={backend.id} backend={backend} protocols={protocols} onSaved={saved} onRemoved={page.back} />
      ))}
    </ProviderSection>
  );
}

/** A provider added by hand whose file Timon wrote: its connection is the user's to change. */
function connectionOf(draft: Pick<BackendForm, 'origin' | 'connectionEditable'>): boolean {
  return (!draft.origin || draft.origin === 'file') && draft.connectionEditable !== false;
}

function BackendSettings({ backend, protocols, onSaved, onRemoved }: {
  backend: CustomBackend;
  protocols: readonly ProtocolOption[];
  onSaved: () => Promise<void>;
  onRemoved: () => void;
}): ReactElement {
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const confirm = useInlineConfirm();
  const handMade = !backend.origin || backend.origin === 'file';
  const host = handMade && backend.protocol && backend.baseUrl ? destinationHost(backend.baseUrl) : null;

  const remove = async (): Promise<void> => {
    const name = backend.label || backend.id;
    if (!(await confirm.ask({ title: t('backendsSettings.confirmRemove', { name }), confirmLabel: t('confirmDialog.remove'), destructive: true }))) return;
    setBusy(true);
    try {
      const res = await fetch(`${CUSTOM_API}/${encodeURIComponent(backend.id)}`, { method: 'DELETE', cache: 'no-store' });
      if (!res.ok) throw new Error(await backendErrorText(res));
      onRemoved();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
      setBusy(false);
    }
  };

  return (
      <ProviderSettingRow
        data-provider-settings={backend.id}
        leading={(
          <span className="flex size-8 items-center justify-center rounded-kit-item bg-kit-surface-2">
            <BrandMark icon={backend.icon ?? undefined} brand={backend.brand ?? undefined} className="size-4" />
          </span>
        )}
        title={<span className="truncate">{backend.label}</span>}
        status={<span className="block truncate">{host ? t('providerPage.settings.reaches', { host }) : t('providerPage.settings.shownAs')}</span>}
        action={handMade ? (
          <Button size="sm" disabled={busy} aria-expanded={editing} onClick={() => setEditing((on) => !on)}>
            <Pencil aria-hidden className="size-3.5" />
            {t('providerPage.settings.edit')}
          </Button>
        ) : null}
        menu={handMade ? (
          <DropdownMenuItem variant="destructive" disabled={busy} onSelect={() => void remove()}>
            {t('providerPage.settings.remove')}
          </DropdownMenuItem>
        ) : null}
      >
        {backend.warnings.length > 0 ? backend.warnings.map((warning) => (
          <p key={warning} className="m-0 flex items-start gap-1.5 text-kit-small text-kit-warning" data-backend-warning>
            <AlertTriangle aria-hidden className="mt-px size-3.5 shrink-0" />
            <span>{warning}</span>
          </p>
        )) : null}
        {confirm.question()}
        {editing ? <SettingsForm backend={backend} protocols={protocols} onSaved={onSaved} onClose={() => setEditing(false)} /> : null}
      </ProviderSettingRow>
  );
}

function SettingsForm({ backend, protocols, onSaved, onClose }: {
  backend: CustomBackend;
  protocols: readonly ProtocolOption[];
  onSaved: () => Promise<void>;
  onClose: () => void;
}): ReactElement {
  const { draft, patch, dirty, settle } = useBackendDraft(backend, settingsPayload);
  const [busy, setBusy] = useState(false);
  const [advanced, setAdvanced] = useState(false);
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const connection = connectionOf(draft);
  const host = connection ? destinationHost(draft.baseUrl) : null;

  const edit = (next: Partial<BackendForm>): void => {
    setVerdict(null);
    patch(next);
  };

  const save = async (): Promise<void> => {
    const problem = settingsErrorKey(draft);
    if (problem) { toast.error(t(problem)); return; }
    setBusy(true);
    try {
      await patchBackend(backend.id, settingsPayload(draft));
      settle();
      toast.success(t('providerPage.settings.saved'));
      await onSaved();
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  // Unchanged connection: the daemon tests the saved address with the stored key, which this screen never holds.
  const test = async (): Promise<void> => {
    const problem = settingsErrorKey(draft);
    if (problem) { toast.error(t(problem)); return; }
    const unchanged = !draft.key.trim() && draft.baseUrl.trim() === (backend.baseUrl ?? '') && draft.protocol === backend.protocol;
    setBusy(true);
    try {
      const res = await fetch(`${CUSTOM_API}/test`, {
        method: 'POST', headers: { 'content-type': 'application/json' }, cache: 'no-store',
        body: JSON.stringify(unchanged ? { id: backend.id } : testPayload(draft)),
      });
      if (!res.ok) throw new Error(await backendErrorText(res));
      setVerdict(outcomeMessage(await res.json() as TestOutcome));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <RowForm
      data-provider-settings-form={backend.id}
      title={t('providerPage.settings.editTitle', { name: backend.label })}
      submitLabel={t('backendsSettings.save')}
      busy={busy}
      disabled={!dirty}
      onSubmit={() => void save()}
      onClose={onClose}
    >
      <Input label={t('providerPage.settings.name')} value={draft.name} autoComplete="off" onChange={(event) => edit({ name: event.target.value })} />
      <div className="flex min-w-0 flex-col gap-2">
        <span className="text-kit-ui text-kit-foreground">{t('backendsSettings.fields.picto')}</span>
        <PictoPanel value={{ icon: draft.icon, brand: draft.brand }} onChange={(picto) => edit(picto)} />
      </div>

      {connection ? (
        <Disclosure title={t('providerPage.settings.advanced')} open={advanced} onOpenChange={setAdvanced}>
          <div className="flex min-w-0 flex-col gap-4">
            <p className="m-0 text-kit-small text-kit-muted-foreground">{t('providerPage.settings.advancedHint')}</p>
            <ProtocolChoice value={draft.protocol} protocols={protocols} onChange={(protocol) => edit({ protocol })} />
            <Input type="url" inputMode="url" label={t('backendsSettings.fields.baseUrl')} autoComplete="off" value={draft.baseUrl}
              help={host ? t('backendsSettings.destinationNotice', { host }) : undefined}
              onChange={(event) => edit({ baseUrl: event.target.value })} />
            <Input type="password" label={t('backendsSettings.fields.key')} autoComplete="off" value={draft.key}
              help={t('backendsSettings.keyHintEdit')} onChange={(event) => edit({ key: event.target.value })} />
            <div className="flex flex-wrap items-center gap-3">
              <Button size="sm" disabled={busy} icon={verdict?.tone === 'ok' ? <CheckCircle2 /> : undefined} onClick={() => void test()}>
                {t('backendsSettings.testButton')}
              </Button>
              {verdict ? <span role="status" className={cn('text-kit-small', TONE_CLASS[verdict.tone])}>{t(verdict.key, verdict.vars)}</span> : null}
            </div>
          </div>
        </Disclosure>
      ) : null}
    </RowForm>
  );
}
