'use client';

/**
 * The partner program application of the signed-in account, as one settings
 * row: title and state at the left, "Apply" at the right, withdrawing (and
 * updating a sent application) in the "…" menu. Shown on Settings › Profile
 * and Settings › License alongside the optional usage question. "Apply" opens the
 * application panel (`AgencyApplicationSheet`); "Withdraw" tells the daemon,
 * which tells the site.
 */
import { useCallback, useEffect, useState, type ReactElement } from 'react';
import { MoreHorizontal } from 'lucide-react';
import { toast } from 'sonner';
import { AgencyApplicationSheet } from '@/components/agency-application/agency-application-sheet';
import { Button } from '@/components/kit/actions/button';
import { IconButton } from '@/components/kit/actions/icon-button';
import { Select } from '@/components/kit/actions/select';
import { SettingsRow } from '@/components/kit/display/settings-row';
import { Menu, type MenuEntry } from '@/components/kit/overlays/menu';
import { SettingsSection } from '@/components/kit/settings/settings-section';
import { useMe } from '@/hooks/use-me';
import { t } from '@/lib/i18n';
import { formatDate } from '@/lib/intl';
import {
  USAGE_KINDS, isUsageKind, saveUsageKind, loadAgencyOffer, loadUsageKind, withdrawAgencyOffer, type AgencyOfferView, type UsageKind,
} from '@/lib/agency-offer';

export function agencyOfferStatus(view: AgencyOfferView): string {
  switch (view.state) {
    case 'subscribed': return view.at ? t('agencyOffer.status.sentOn', { date: formatDate(view.at, 'long') }) : t('agencyOffer.status.sent');
    case 'pending': return t('agencyOffer.status.pending');
    case 'withdrawing': return t('agencyOffer.status.withdrawing');
    case 'rejected': return view.error === 'invalid' ? t('agencyOffer.status.invalid') : t('agencyOffer.status.refused');
    default: return t('agencyOffer.status.none');
  }
}

export function AgencyOfferRow(): ReactElement | null {
  const me = useMe();
  const [view, setView] = useState<AgencyOfferView | null>(null);
  const [usage, setUsage] = useState<UsageKind | null | undefined>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      const [offer, kind] = await Promise.all([loadAgencyOffer(), loadUsageKind().catch(() => undefined)]);
      setView(offer);
      setUsage(kind);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  if (failed) {
    return (
      <SettingsSection title={t('agencyOffer.label')}>
        <SettingsRow variant="value" title={t('agencyOffer.title')} description={t('agencyOffer.loadFailed')} />
      </SettingsSection>
    );
  }
  if (!view) return null;

  const chooseUsage = async (value: string): Promise<void> => {
    if (!isUsageKind(value) || busy || value === usage) return;
    setBusy(true);
    try {
      await saveUsageKind(value);
      setUsage(value);
    } catch {
      toast.error(t('agencyOffer.usage.failed'));
    } finally {
      setBusy(false);
    }
  };

  const withdraw = async (): Promise<void> => {
    setBusy(true);
    try {
      const next = await withdrawAgencyOffer();
      setView(next);
      if (next.state === 'none') toast.success(t('agencyOffer.withdrawn'));
    } catch {
      toast.error(t('agencyOffer.failed'));
    } finally {
      setBusy(false);
    }
  };

  const active = view.state === 'subscribed' || view.state === 'pending';
  // The daemon takes an application from an agency account only.
  const canApply = usage === 'agency' && (view.state === 'none' || view.state === 'rejected');

  const items: MenuEntry[] = [
    ...(active && usage === 'agency' ? [{ label: t('agencyOffer.update'), onSelect: () => setOpen(true) }] : []),
    ...(active || view.state === 'rejected' ? [{ label: t('agencyOffer.withdraw'), onSelect: () => { void withdraw(); } }] : []),
  ];

  return (
    <>
      <SettingsSection title={t('agencyOffer.label')}>
        <SettingsRow variant="select" title={t('agencyOffer.usage.title')} control={(p) => (
          <Select
            {...p}
            size="sm"
            data-usage-kind=""
            disabled={busy}
            value={usage ?? ''}
            placeholder={t(usage === undefined ? 'agencyOffer.usage.loadFailed' : 'agencyOffer.usage.optional')}
            options={USAGE_KINDS.map((kind) => ({ value: kind, label: t(`agencyOffer.usage.${kind}`) }))}
            onValueChange={(value) => { void chooseUsage(value); }}
          />
        )} />
        {(usage === 'agency' || view.state !== 'none') && <SettingsRow
          variant="action"
          data-agency-offer={view.state}
          title={t('agencyOffer.title')}
          description={agencyOfferStatus(view)}
          aside={items.length > 0 ? (
            <Menu title={t('agencyOffer.title')} groups={[{ items }]}
              trigger={<IconButton size="sm" icon={<MoreHorizontal />} className="text-kit-muted-foreground" aria-label={t('agencyOffer.more')} />} />
          ) : undefined}
          control={canApply ? () => <Button size="sm" disabled={busy} onClick={() => setOpen(true)} data-agency-subscribe>{t('agencyOffer.apply')}</Button> : undefined}
        />}
      </SettingsSection>
      <AgencyApplicationSheet
        open={open}
        onOpenChange={setOpen}
        accountEmail={view.email ?? me?.user?.email ?? ''}
        onSent={(next) => { setView(next); setOpen(false); toast.success(t('agencyOffer.recorded')); }}
      />
    </>
  );
}
