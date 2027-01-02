'use client';

/**
 * The confirmation a provider plugin's programs are allowed through, unfolded
 * under the row that asks for it: it names every path the DAEMON resolved
 * (never one typed here) and what the plugin reads, and nothing is authorized
 * before its confirm button. Mounted only while it is open.
 */
import { useState, type ReactElement } from 'react';
import { toast } from 'sonner';
import { ConsentLines } from '@/components/provider-consent';
import { RowForm } from '@/components/provider-page/row-form';
import { authorizeProvider, pathsToAuthorize, type ProviderPlugin } from '@/lib/providers';
import { t } from '@/lib/i18n';

export function ProviderAuthorizeForm({ provider, onClose, onAuthorized }: {
  provider: ProviderPlugin;
  onClose: () => void;
  /** After the daemon granted the paths: read the provider again. */
  onAuthorized?: () => void | Promise<void>;
}): ReactElement {
  const [busy, setBusy] = useState(false);
  const paths = pathsToAuthorize(provider.binaries);

  const authorize = async (): Promise<void> => {
    setBusy(true);
    try {
      await authorizeProvider(provider.id, paths);
      onClose();
      toast.success(t('providersSettings.plugins.authorized', { name: provider.label }));
      await onAuthorized?.();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <RowForm
      data-authorize-form
      title={t('providersSettings.plugins.authorizeTitle', { name: provider.label })}
      description={t('providersSettings.plugins.authorizeBody')}
      submitLabel={t('providersSettings.plugins.authorizeConfirm')}
      busy={busy}
      onSubmit={() => void authorize()}
      onClose={onClose}
    >
      <ConsentLines binaries={paths} osCredentials={provider.osCredentials ?? []} credentialDirs={provider.credentialDirs ?? []} />
    </RowForm>
  );
}
