'use client';

/** The new value of a stored secret. Typed here, sent once, never shown back. */
import { useEffect, useState } from 'react';
import { Button } from '@/components/kit/actions/button';
import { Input } from '@/components/kit/actions/input';
import { t } from '@/lib/i18n';
import { replaceValue } from './api';
import type { useRun } from './use-run';
import { VaultStep } from './vault-frame';

export function ReplaceDialog({
  target,
  run,
  onClose,
}: {
  target: { id: string; name: string; label: string } | null;
  run: ReturnType<typeof useRun>;
  onClose: () => void;
}): React.ReactElement {
  const [value, setValue] = useState('');
  useEffect(() => setValue(''), [target?.id]);

  function close(): void {
    setValue('');
    onClose();
  }

  async function submit(): Promise<void> {
    if (!target || value.length === 0) return;
    if (await run.run(() => replaceValue(target.id, value), t('secretsPage.saved'))) close();
  }

  return (
    <VaultStep
      open={target !== null}
      title={t('secretsPage.replaceTitle', { name: target?.name ?? '' })}
      description={target?.label ?? ''}
      busy={run.busy}
      onClose={close}
      onSubmit={() => void submit()}
      footer={<>
        <Button variant="ghost" disabled={run.busy} onClick={close}>{t('common.cancel')}</Button>
        <Button type="submit" variant="primary" loading={run.busy} disabled={value.length === 0}>{t('secretsPage.replace')}</Button>
      </>}
    >
      <Input
        type="password"
        label={t('secretsPage.field.value')}
        autoComplete="new-password"
        autoFocus
        value={value}
        placeholder={t('secretsPage.field.valuePlaceholder')}
        onChange={(e) => setValue(e.target.value)}
      />
    </VaultStep>
  );
}
