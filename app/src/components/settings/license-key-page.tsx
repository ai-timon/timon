'use client';

/**
 * Where a licence key is typed: one page, opened from the account and from the
 * licence. The daemon takes a key from a superadmin only, and refuses to
 * replace a licence by a lesser one on its own (SECU-LICENCES L-3): the
 * operator confirms, then `force` is sent.
 */
import { useState, type FormEvent, type ReactElement } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/kit/actions/button';
import { Input } from '@/components/kit/actions/input';
import { t } from '@/lib/i18n';
import { activationErrorMessage, submitLicense } from '@/lib/license';
import { SettingsSubpageView } from './settings-pane';
import { useInlineConfirm } from './use-inline-confirm';

export function LicenseKeyPage({ licensed, parent, onBack, onInstalled }: {
  /** A licence is in place: this key replaces it. */
  licensed: boolean;
  parent: string;
  onBack: () => void;
  onInstalled: () => void;
}): ReactElement {
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const confirm = useInlineConfirm();

  async function submit(event: FormEvent): Promise<void> {
    event.preventDefault();
    if (!value.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      const result = await submitLicense(value, (refusal) => confirm.ask({
        title: t('activate.downgradeConfirm', { current: refusal.current?.edition ?? '', next: refusal.next?.edition ?? '' }),
        confirmLabel: t('confirmDialog.replace'),
        destructive: true,
      }));
      if (result.status === 'cancelled') { toast.message(t('activate.downgradeCancelled')); return; }
      if (result.status === 'refused') { setError(activationErrorMessage(result.body, t)); return; }
      toast.success(t('activate.installed', { edition: result.edition }));
      onInstalled();
    } catch {
      setError(t('profile.licenseError'));
    } finally {
      setBusy(false);
    }
  }

  const question = confirm.question();
  return (
    <SettingsSubpageView title={t(licensed ? 'profile.licenseReplaceLabel' : 'profile.licenseKeyLabel')} parent={parent} onBack={onBack}>
      <form className="flex flex-col gap-5" onSubmit={(event) => { void submit(event); }}>
        <div className="rounded-kit-card bg-kit-surface-1 p-4">
          <Input
            id="profile-license-key"
            label={t('profile.licenseTitle')}
            help={t('profile.licenseKeyHint')}
            error={error ?? undefined}
            type="password"
            value={value}
            onChange={(event) => { setValue(event.target.value); setError(null); }}
            // i18n-exempt: format of an activation key, the same in every language
            placeholder="TMN-XXXX-XXXX-XXXX-XXXX"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            disabled={busy}
          />
        </div>
        {question ?? (
          <div className="flex justify-end">
            <Button type="submit" variant="primary" disabled={busy || !value.trim()}>
              {busy ? t('activate.checking') : t(licensed ? 'profile.licenseReplace' : 'profile.licenseActivate')}
            </Button>
          </div>
        )}
      </form>
    </SettingsSubpageView>
  );
}
