'use client';

/**
 * A new secret: a name, a value, a note. Nobody receives it until the operator
 * opens it from its sheet, which this step hands over to on success.
 */
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/kit/actions/button';
import { Input } from '@/components/kit/actions/input';
import { Textarea } from '@/components/kit/actions/textarea';
import { t } from '@/lib/i18n';
import { blankDraft, buildCreatePayload, draftErrorKey, type NewSecretDraft } from '@/lib/secrets';
import { createSecretRow } from './api';
import type { useRun } from './use-run';
import { VaultStep } from './vault-frame';

export function NewSecretDialog({
  open,
  run,
  onClose,
  onCreated,
}: {
  open: boolean;
  run: ReturnType<typeof useRun>;
  onClose: () => void;
  onCreated: (name: string) => void;
}): React.ReactElement {
  const [draft, setDraft] = useState<NewSecretDraft>(blankDraft());

  function close(): void {
    setDraft(blankDraft());
    onClose();
  }

  async function submit(): Promise<void> {
    const error = draftErrorKey(draft);
    if (error) {
      toast.error(t(error));
      return;
    }
    const name = draft.name;
    if (await run.run(() => createSecretRow(buildCreatePayload(draft)), t('secretsPage.saved'))) {
      setDraft(blankDraft());
      onCreated(name);
    }
  }

  return (
    <VaultStep
      open={open}
      title={t('secretsPage.newTitle')}
      description={t('secretsPage.newHint')}
      busy={run.busy}
      onClose={close}
      onSubmit={() => void submit()}
      footer={<>
        <Button variant="ghost" disabled={run.busy} onClick={close}>{t('common.cancel')}</Button>
        <Button type="submit" variant="primary" loading={run.busy}>{t('secretsPage.create')}</Button>
      </>}
    >
      <Input
        label={t('secretsPage.field.name')}
        help={t('secretsPage.field.nameHint')}
        value={draft.name}
        placeholder="GITHUB_TOKEN" // i18n-exempt: sample variable name
        onChange={(e) => setDraft({ ...draft, name: e.target.value.toUpperCase() })}
        // code-font: an environment variable name
        className="font-mono"
      />
      <Input
        type="password"
        label={t('secretsPage.field.value')}
        autoComplete="new-password"
        value={draft.value}
        placeholder={t('secretsPage.field.valuePlaceholder')}
        onChange={(e) => setDraft({ ...draft, value: e.target.value })}
      />
      <Textarea label={t('secretsPage.field.note')} value={draft.note} onChange={(e) => setDraft({ ...draft, note: e.target.value })} />
    </VaultStep>
  );
}
