'use client';

/**
 * The licence key, in the profile (TODO #865). Since the product opened, the
 * first account is created without a key and runs on Free; a key is entered or
 * replaced here, through the same routes as the licence page. Everyone sees
 * the state; only a superadmin gets the field — the daemon refuses anyone
 * else, so offering it would only lead to a 403.
 */

import { useCallback, useEffect, useState, type ReactElement } from 'react';
import { useRouter } from 'next/navigation';
import { SettingsRow } from '@/components/kit/display/settings-row';
import type { Status } from '@/components/kit/display/status-dot';
import { SettingsSection } from '@/components/kit/settings/settings-section';
import { LicenseKeyPage } from '@/components/settings/license-key-page';
import { RowStatus } from '@/components/settings/settings-pane';
import { isPageSurfaceAllowed, useCapabilities } from '@/lib/capabilities';
import { t } from '@/lib/i18n';
import { formatDate } from '@/lib/intl';
import { licenseSummary, type PublicLicense } from '@/lib/license';
import { useSettingsNavigation } from '@/lib/settings-navigation';
import { sseOn } from '@/lib/sse-stream';

function day(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : formatDate(date, { year: 'numeric', month: 'numeric', day: 'numeric' });
}

function stateOf(license: PublicLicense): { state: Status; words: string; detail?: string } {
  const summary = licenseSummary(license);
  if (summary.tier === 'free') return { state: 'done', words: t('profile.licenseFree'), detail: t('profile.licenseFreeHint') };
  if (summary.tier === 'none') return { state: 'idle', words: t('profile.licenseNone') };
  return {
    state: summary.pastDue ? 'waiting' : 'done',
    words: [summary.plan ?? t('licensePage.planUnnamed'), summary.pastDue && `${t('licensePage.payment')}: ${t('licensePage.paymentPastDue')}`].filter(Boolean).join(' · '),
    detail: summary.expiresAt ? `${t('licensePage.expiry')} ${day(summary.expiresAt)}` : t('licensePage.neverExpires'),
  };
}

export function LicenseSection({ canEdit, embedded = false, entering, onEntering }: {
  canEdit: boolean;
  /** Inside Settings, whose own licence page is one move away. */
  embedded?: boolean;
  /** The key's page is open: it takes the place of the whole account. */
  entering: boolean;
  onEntering: (entering: boolean) => void;
}): ReactElement {
  const [license, setLicense] = useState<PublicLicense | null>(null);
  const [failed, setFailed] = useState(false);
  const capabilities = useCapabilities();
  const router = useRouter();
  const { selectAccount } = useSettingsNavigation();

  const load = useCallback(async () => {
    try {
      const response = await fetch('/api/ui/license', { cache: 'no-store' });
      if (!response.ok) throw new Error(String(response.status));
      setLicense(await response.json() as PublicLicense);
      setFailed(false);
    } catch { setFailed(true); }
  }, []);

  // A renewal, a revocation or an install from another tab is published on the
  // global stream: the state shown here follows it without a reload.
  useEffect(() => { void load(); return sseOn('license_changed', () => { void load(); }); }, [load]);

  // A licence card's "Enter my key" lands here (`/profile#license`): the page
  // paints this block after the browser looked for the anchor, so scroll once
  // the state is in.
  const loaded = license !== null || failed;
  useEffect(() => {
    if (loaded && window.location.hash === '#license') document.getElementById('license')?.scrollIntoView?.({ block: 'start' });
  }, [loaded]);

  const licensed = license?.status === 'valid';
  if (canEdit && entering) {
    return (
      <LicenseKeyPage licensed={licensed} parent={t(embedded ? 'session.account' : 'profile.title')} onBack={() => onEntering(false)}
        onInstalled={() => { onEntering(false); void load(); }} />
    );
  }
  const shown = license && stateOf(license);
  return (
    <SettingsSection id="license" className="scroll-mt-20" title={t('session.license')}>
      <SettingsRow variant="value" title={t('profile.licensePlan')} description={shown ? <>
        <RowStatus state={shown.state}>{shown.words}</RowStatus>
        {shown.detail && <span className="block tabular-nums">{shown.detail}</span>}
        {!canEdit && <span className="block">{t('profile.licenseAdminOnly')}</span>}
      </> : t(failed ? 'profile.licenseUnavailable' : 'route.loading')} />
      {canEdit && <SettingsRow variant="link" title={t(licensed ? 'profile.licenseReplaceLabel' : 'profile.licenseKeyLabel')}
        description={licensed ? undefined : t('profile.licenseDescription')} onOpen={() => onEntering(true)} />}
      {isPageSurfaceAllowed(capabilities, '/license') && (
        // Settings keeps its licence page for a superadmin; anyone else goes to the page itself.
        <SettingsRow variant="link" title={t('profile.licenseDetails')} onOpen={() => { if (embedded && canEdit) selectAccount('license'); else router.push('/license'); }} />
      )}
    </SettingsSection>
  );
}
