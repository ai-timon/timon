'use client';

/**
 * What a provider page unfolds to take a secret: an API key, a long-lived
 * token. Write-only like the vault: the field starts empty, the typed value
 * goes with the form as soon as it closes, and nothing on the page ever shows
 * it back. Mounted only while it is open.
 */
import { useState, type ReactElement, type ReactNode } from 'react';
import { Input } from '@/components/kit/actions/input';
import { RowForm } from '@/components/provider-page/row-form';

export function SecretValueForm({ onClose, title, description, label, placeholder, submitLabel, onSubmit }: {
  onClose: () => void;
  title: string;
  description?: ReactNode;
  /** The field's label (a vault entry name, "Token"). */
  label: string;
  placeholder?: string;
  submitLabel: string;
  /** Resolves once stored; a rejection keeps the form open with what was typed. */
  onSubmit: (value: string) => Promise<void>;
}): ReactElement {
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (): Promise<void> => {
    setBusy(true);
    try {
      await onSubmit(value.trim());
      onClose();
    } catch {
      // The caller said why (a toast): the form stays for another try.
      setBusy(false);
    }
  };

  return (
    <RowForm data-secret-form title={title} description={description} submitLabel={submitLabel} busy={busy} disabled={value.trim() === ''}
      onSubmit={() => void submit()} onClose={onClose}>
      <Input type="password" label={label} autoComplete="off" spellCheck={false} value={value} placeholder={placeholder} onChange={(event) => setValue(event.target.value)} />
    </RowForm>
  );
}
