'use client';

/** A value of its own for a project, an agent or a plugin: the same name, a different value. */
import { useState } from 'react';
import { Button } from '@/components/kit/actions/button';
import { Input } from '@/components/kit/actions/input';
import { t } from '@/lib/i18n';
import { buildApartPayload, recipientKindsFor, type SecretGroup } from '@/lib/secrets';
import { createSecretRow } from './api';
import type { VaultEnv } from './env';
import { RecipientPicker, type Recipient } from './recipient-picker';
import type { useRun } from './use-run';
import { VaultStep } from './vault-frame';

export function ApartDialog({
  group,
  env,
  run,
  onClose,
}: {
  group: SecretGroup | null;
  env: VaultEnv;
  run: ReturnType<typeof useRun>;
  onClose: () => void;
}): React.ReactElement {
  const [recipient, setRecipient] = useState<Recipient>({ kind: 'project', ref: '' });
  const [value, setValue] = useState('');
  const ready = value !== '' && (recipient.kind === 'everyone' || recipient.ref !== '');

  function close(): void {
    setValue('');
    onClose();
  }

  async function submit(): Promise<void> {
    if (!group || !ready) return;
    if (await run.run(() => createSecretRow(buildApartPayload(group, recipient, value)), t('secretsPage.saved'))) close();
  }

  return (
    <VaultStep
      open={group !== null}
      title={t('secretsPage.apart.title')}
      description={t('secretsPage.apart.hint', { name: group?.name ?? '' })}
      busy={run.busy}
      onClose={close}
      onSubmit={() => void submit()}
      footer={<>
        <Button variant="ghost" disabled={run.busy} onClick={close}>{t('common.cancel')}</Button>
        <Button type="submit" variant="primary" loading={run.busy} disabled={!ready}>{t('secretsPage.apart.add')}</Button>
      </>}
    >
      <RecipientPicker
        env={env}
        kinds={group ? recipientKindsFor(group) : []}
        value={recipient}
        onChange={setRecipient}
      />
      <Input
        type="password"
        label={t('secretsPage.field.value')}
        autoComplete="new-password"
        value={value}
        placeholder={t('secretsPage.field.valuePlaceholder')}
        onChange={(e) => setValue(e.target.value)}
      />
    </VaultStep>
  );
}
