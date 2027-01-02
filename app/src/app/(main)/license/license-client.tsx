'use client';

/**
 * The licence page: what the instance is running on, and where to enter a key.
 *
 * It replaces the bare `/activate` form, which could only ever say "installed"
 * and never what had been installed. Once a licence is in place the plan, its
 * end date and the payment state are the whole point of coming here; the key
 * has a page behind a row (`LicenseKeyPage`). The account also says here who
 * it uses Timon for, and an agency applies to the partner program
 * (`AgencyOfferRow`).
 */

import { useCallback, useEffect, useState, type FormEvent, type ReactElement, type ReactNode } from 'react';
import { ExternalLink } from 'lucide-react';
import { Button, buttonClass } from '@/components/kit/actions/button';
import { Input } from '@/components/kit/actions/input';
import { SettingsRow } from '@/components/kit/display/settings-row';
import { SettingsSection } from '@/components/kit/settings/settings-section';
import { AgencyOfferRow } from '@/components/settings/agency-offer-row';
import { LicenseKeyPage } from '@/components/settings/license-key-page';
import { PaneNote, PaneSkeleton, RowStatus } from '@/components/settings/settings-pane';
import { useInlineConfirm } from '@/components/settings/use-inline-confirm';
import { BRAND } from '@/lib/brand';
import { activationErrorMessage, type LicenseRejection, type PublicLicense } from '@/lib/license';
import { t } from '@/lib/i18n';
import { formatDate as formatCalendarDate } from '@/lib/intl';
import { reportUsage, usageSurface } from '@/lib/usage-events';

/** Where a licence is bought. Derived from the brand: there is one product. */
const PURCHASE_URL = `https://${BRAND.domain}/pricing`;

function formatDate(iso: string | null): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : formatCalendarDate(date, { year: 'numeric', month: 'numeric', day: 'numeric' });
}

const Fact = ({ label, children }: { label: string; children: ReactNode }): ReactElement => <SettingsRow variant="value" title={label} description={children} />;

function CurrentLicense({ license, onReplace }: { license: PublicLicense; onReplace: () => void }): ReactElement {
  const expiry = formatDate(license.subscriptionExpiresAt);
  const late = license.paymentStatus === 'past_due';
  return (
    <SettingsSection title={t('licensePage.currentTitle')}>
      <Fact label={t('licensePage.plan')}>{license.plan ?? t('licensePage.planUnnamed')}</Fact>
      <Fact label={t('licensePage.edition')}>{license.edition}</Fact>
      {/* `expiresAt` is the 15-minute token TTL, never shown: the date that
          means something to a human is the end of the subscription. */}
      <Fact label={t('licensePage.expiry')}><span className="tabular-nums">{expiry ?? t('licensePage.neverExpires')}</span></Fact>
      <Fact label={t('licensePage.payment')}>
        <RowStatus state={late ? 'waiting' : 'done'}>{t(late ? 'licensePage.paymentPastDue' : 'licensePage.paymentActive')}</RowStatus>
      </Fact>
      <SettingsRow variant="link" title={t('licensePage.replaceTitle')} onOpen={onReplace} />
    </SettingsSection>
  );
}

/** Mirrors the daemon's `parseMachineName` (PRD §5.10) so a name that could
 *  only be refused never leaves the page. The server stays the authority. */
const MACHINE_NAME_MAX = 32;
function parseMachineName(value: string): string | null {
  const trimmed = value.trim();
  if (trimmed === '' || trimmed.length > MACHINE_NAME_MAX) return null;
  // Control characters, exactly as the server rejects them.
  if (/[\u0000-\u001F\u007F]/.test(trimmed)) return null;
  return trimmed;
}

/**
 * Naming this machine, once. Three states, because a locked machine is not
 * always a named one: the licence server hands the name back only to the call
 * that wrote it, so a name set from the admin console — or before this home
 * was recreated — is known to be there without being known. Showing a
 * disabled field in that case would suggest a change that no route allows.
 */
function MachineName({ license, busy, onName }: {
  license: PublicLicense;
  busy: boolean;
  onName: (name: string) => Promise<void>;
}): ReactElement {
  const [name, setName] = useState('');
  const stored = license.machineName ?? null;
  if (license.machineNameLocked === true || stored !== null) {
    return <Fact label={t('licensePage.machineName')}>{stored ?? t('licensePage.machineNameLocked')}</Fact>;
  }
  return (
    <SettingsRow variant="stacked" title={t('licensePage.machineName')} description={t('licensePage.machineDescription')} control={(p) => (
      <form className="flex min-w-0 items-center gap-2" onSubmit={(event: FormEvent) => { event.preventDefault(); void onName(name); }}>
        <div className="min-w-0 flex-1">
          <Input {...p} size="sm" value={name} maxLength={MACHINE_NAME_MAX} placeholder={t('licensePage.machineNamePlaceholder')}
            onChange={(event) => { setName(event.target.value); }} />
        </div>
        <Button type="submit" size="sm" disabled={busy || parseMachineName(name) === null}>
          {busy ? t('licensePage.machineNameSaving') : t('licensePage.machineNameSubmit')}
        </Button>
      </form>
    )} />
  );
}

function NoLicense({ license, onEnter }: { license: PublicLicense; onEnter: () => void }): ReactElement {
  return (
    <SettingsSection>
      <SettingsRow variant="value" title={t('licensePage.noneTitle')} description={<>
        {t('licensePage.noneDescription')}
        {(license.restrictedAccounts ?? 0) > 0 && <span role="status" className="block text-kit-warning">{t('freeLicense.restrictedAccounts', { count: license.restrictedAccounts! })}</span>}
      </>} />
      <SettingsRow variant="link" title={t('profile.licenseKeyLabel')} onOpen={onEnter} />
      <SettingsRow variant="action" title={t('licensePage.offersTitle')} description={BRAND.domain} control={() => (
        <a
          href={PURCHASE_URL}
          target="_blank"
          rel="noreferrer"
          aria-label={t('licensePage.buy', { domain: BRAND.domain })}
          onClick={() => reportUsage({ name: 'upgrade_action', surface: usageSurface(), action: 'buy_opened', entryPoint: 'license_page' })}
          className={buttonClass({ size: 'sm', className: 'gap-1.5' })}
        >
          {t('licensePage.offersOpen')}<ExternalLink aria-hidden strokeWidth={1.75} className="size-kit-icon-size-sm" />
        </a>
      )} />
    </SettingsSection>
  );
}

/** `embedded`: inside Settings, which has its own title, margins and scroll. */
export function LicenseClient({ embedded = false }: { embedded?: boolean }): ReactElement {
  const [license, setLicense] = useState<PublicLicense | null>(null);
  const [entering, setEntering] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const confirm = useInlineConfirm();

  const load = useCallback(async () => {
    const response = await fetch('/api/ui/license', { cache: 'no-store' });
    setLicense(response.ok ? (await response.json()) as PublicLicense : null);
  }, []);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => { reportUsage({ name: 'upgrade_action', surface: usageSurface(), action: 'plans_viewed', entryPoint: 'license_page' }); }, []);

  async function releaseMachine(): Promise<void> {
    if (!(await confirm.ask({ title: t('freeLicense.deactivateConfirm'), confirmLabel: t('confirmDialog.deactivate'), destructive: true }))) return;
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch('/api/ui/license/deactivate', { method: 'POST' });
      const body = await response.json() as LicenseRejection;
      if (!response.ok) throw new Error(activationErrorMessage(body, t));
      await load();
      setMessage(t('freeLicense.deactivated'));
    } catch (error) {
      setMessage((error as Error).message);
    } finally { setBusy(false); }
  }

  async function nameMachine(raw: string): Promise<void> {
    const name = parseMachineName(raw);
    if (name === null) { setMessage(t('licensePage.machineNameInvalid')); return; }
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch('/api/ui/license/name', {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name }),
      });
      const body = await response.json() as LicenseRejection;
      // A machine already named is not an error to apologise for: reloading
      // turns the form into the sentence that states it (§5.10).
      if (response.status === 409 && body.error === 'name_locked') {
        await load();
        setMessage(t('licensePage.machineNameLocked'));
        return;
      }
      if (!response.ok) throw new Error(activationErrorMessage(body, t));
      await load();
      setMessage(t('licensePage.machineNameSaved', { name }));
    } catch (error) {
      setMessage((error as Error).message);
    } finally { setBusy(false); }
  }

  const licensed = license?.status === 'valid';
  const enter = () => { setMessage(null); setEntering(true); };

  let content: ReactNode;
  if (entering) {
    content = <LicenseKeyPage licensed={licensed} parent={t('session.license')} onBack={() => setEntering(false)} onInstalled={() => { setEntering(false); void load(); }} />;
  } else {
    content = <>
      {license === null ? <PaneSkeleton rows={3} />
        : licensed ? <CurrentLicense license={license} onReplace={enter} /> : <NoLicense license={license} onEnter={enter} />}
      {licensed && license && (
        <SettingsSection title={t('licensePage.machineTitle')}>
          <MachineName license={license} busy={busy} onName={nameMachine} />
          <SettingsRow variant="action" title={t('freeLicense.deactivate')}
            control={() => <Button size="sm" disabled={busy} onClick={() => { void releaseMachine(); }}>{t('confirmDialog.deactivate')}</Button>}
            below={confirm.question() ?? undefined} />
        </SettingsSection>
      )}
      {message && <PaneNote role="status">{message}</PaneNote>}
      <AgencyOfferRow />
    </>;
  }

  if (embedded) return <div className="flex min-w-0 flex-col gap-5">{content}</div>;
  return (
    <div className="relative z-[1] h-full overflow-auto px-4 pb-8 pt-5 sm:px-7">
      <div className="mx-auto flex max-w-[720px] flex-col gap-5">
        {!entering && <h1 className="m-0 text-kit-h1 text-kit-foreground">{t('licensePage.title')}</h1>}
        {content}
      </div>
    </div>
  );
}
