'use client';

/**
 * Adding a condition to a secret: "Only on <backend>" or "Until <date>". The
 * same step extends an expiry from the "To handle" section: the end date is
 * one per value, so setting a new one replaces the old.
 */
import { useEffect, useState } from 'react';
import { Button } from '@/components/kit/actions/button';
import { Input } from '@/components/kit/actions/input';
import { t } from '@/lib/i18n';
import {
  dayOf,
  endOfDay,
  expiryOf,
  isDaemonOnly,
  recipientLabel,
  recipientsOf,
  type ConditionKind,
  type SecretGroup,
  type SecretSummary,
} from '@/lib/secrets';
import { addCondition } from './api';
import type { VaultEnv } from './env';
import type { useRun } from './use-run';
import { VaultStep } from './vault-frame';
import { NativeSelect } from '@/components/settings/native-select';

export type ConditionRequest = {
  group: SecretGroup;
  /** Set to extend one value's expiry; unset to add a condition of any kind. */
  kind?: ConditionKind;
  row?: SecretSummary;
};

const MONTH_MS = 30 * 24 * 60 * 60 * 1000;

function rowLabel(row: SecretSummary): string {
  const recipients = recipientsOf(row);
  return isDaemonOnly(row) ? t('secretsPage.phrase.daemonOnly') : recipients.map((g) => recipientLabel(g, t)).join(', ');
}

export function ConditionDialog({
  request,
  env,
  run,
  onClose,
}: {
  request: ConditionRequest | null;
  env: VaultEnv;
  run: ReturnType<typeof useRun>;
  onClose: () => void;
}): React.ReactElement {
  const [kind, setKind] = useState<ConditionKind>('backend');
  const [backend, setBackend] = useState('');
  const [day, setDay] = useState('');
  const [rowId, setRowId] = useState('');

  useEffect(() => {
    if (!request) return;
    const row = request.row ?? request.group.general ?? request.group.rows[0]!;
    setKind(request.kind ?? (env.backends.length > 0 ? 'backend' : 'expires_at'));
    setBackend(env.backends[0]?.value ?? '');
    const current = expiryOf(row);
    setDay(dayOf(current && current > Date.now() ? current + MONTH_MS : Date.now() + MONTH_MS));
    setRowId(row.id);
  }, [request, env.backends]);

  const rows = request?.group.rows ?? [];
  const end = endOfDay(day);
  const ready = kind === 'backend' ? backend !== '' : end !== null;

  async function submit(): Promise<void> {
    if (!request || !ready) return;
    const condition = kind === 'backend' ? { kind, ref: backend } : { kind, ref: String(end) };
    if (await run.run(() => addCondition(rowId, condition))) onClose();
  }

  return (
    <VaultStep
      open={request !== null}
      title={t(request?.kind === 'expires_at' ? 'secretsPage.condition.extendTitle' : 'secretsPage.condition.addTitle')}
      description={request?.group.name ?? ''}
      busy={run.busy}
      onClose={onClose}
      onSubmit={() => void submit()}
      footer={<>
        <Button variant="ghost" disabled={run.busy} onClick={onClose}>{t('common.cancel')}</Button>
        <Button type="submit" variant="primary" loading={run.busy} disabled={!ready}>
          {t(request?.kind === 'expires_at' ? 'secretsPage.condition.extend' : 'secretsPage.condition.add')}
        </Button>
      </>}
    >
      {request?.kind ? null : (
        <NativeSelect aria-label={t('secretsPage.condition.addTitle')} value={kind} onChange={(e) => setKind(e.target.value as ConditionKind)}>
          <option value="backend" disabled={env.backends.length === 0}>{t('secretsPage.condition.backendKind')}</option>
          <option value="expires_at">{t('secretsPage.condition.expiryKind')}</option>
        </NativeSelect>
      )}
      {kind === 'backend' ? (
        <NativeSelect label={t('secretsPage.condition.backendKind')} help={t('secretsPage.condition.backendHint')} value={backend} onChange={(e) => setBackend(e.target.value)}>
          {env.backends.map((b) => (
            <option key={b.value} value={b.value}>{b.label}</option>
          ))}
        </NativeSelect>
      ) : (
        <Input type="date" label={t('secretsPage.condition.expiryKind')} help={t('secretsPage.condition.expiryHint')} value={day} onChange={(e) => setDay(e.target.value)} />
      )}
      {rows.length > 1 && !request?.row ? (
        <NativeSelect label={t('secretsPage.condition.forValue')} value={rowId} onChange={(e) => setRowId(e.target.value)}>
          {rows.map((r) => (
            <option key={r.id} value={r.id}>{rowLabel(r)}</option>
          ))}
        </NativeSelect>
      ) : null}
    </VaultStep>
  );
}
