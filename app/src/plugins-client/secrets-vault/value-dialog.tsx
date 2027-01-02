'use client';

/** Who receives one value of a name: each recipient, and one more. */
import { useState } from 'react';
import { Button } from '@/components/kit/actions/button';
import { t } from '@/lib/i18n';
import {
  RECIPIENT_KINDS,
  recipientLabel,
  recipientsOf,
  type RecipientKind,
  type SecretSummary,
} from '@/lib/secrets';
import { addRecipient, removeRecipient } from './api';
import type { VaultEnv } from './env';
import { RecipientPicker, type Recipient } from './recipient-picker';
import type { useRun } from './use-run';
import { VaultStep } from './vault-frame';

export function ValueDialog({
  row,
  env,
  run,
  onClose,
}: {
  row: SecretSummary | null;
  env: VaultEnv;
  run: ReturnType<typeof useRun>;
  onClose: () => void;
}): React.ReactElement {
  const [picked, setPicked] = useState<Recipient>({ kind: 'project', ref: '' });
  const recipients = row ? recipientsOf(row) : [];

  return (
    <VaultStep open={row !== null} title={t('secretsPage.vault.whoCanUse')} description={row?.name ?? ''} onClose={onClose}>
      {row ? (
        <>
          <ul className="m-0 flex list-none flex-col gap-1 p-0">
            {recipients.length === 0 ? (
              <li className="text-kit-ui text-kit-foreground">{t('secretsPage.phrase.daemonOnly')}</li>
            ) : (
              recipients.map((g) => (
                <li key={`${g.scope_kind}:${g.scope_ref ?? ''}`} className="flex min-h-kit-control-height items-center justify-between gap-3 text-kit-ui text-kit-foreground">
                  <span className="min-w-0 break-words">{recipientLabel(g, t)}</span>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={run.busy}
                    onClick={() => void run.run(() => removeRecipient(row.id, g.scope_kind as RecipientKind, g.scope_ref ?? ''))}
                  >
                    {t('secretsPage.access.remove')}
                  </Button>
                </li>
              ))
            )}
          </ul>
          <div className="flex min-w-0 flex-wrap items-end gap-2">
            <div className="min-w-0 flex-[1_1_16rem]">
              <RecipientPicker env={env} kinds={RECIPIENT_KINDS} value={picked} onChange={setPicked} />
            </div>
            <Button
              disabled={run.busy || (picked.kind !== 'everyone' && !picked.ref)}
              onClick={() => void run.run(() => addRecipient(row.id, picked.kind, picked.ref))}
            >
              {t('secretsPage.access.addRecipient')}
            </Button>
          </div>
        </>
      ) : null}
    </VaultStep>
  );
}
