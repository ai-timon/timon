'use client';

/** A recipient picked from what exists: a project, an agent, a plugin, or everyone. */
import { useEffect, useMemo } from 'react';
import { t } from '@/lib/i18n';
import { RECIPIENT_LABEL_KEYS, type RecipientKind } from '@/lib/secrets';
import type { VaultEnv } from './env';
import { NativeSelect } from '@/components/settings/native-select';

export type Recipient = { kind: RecipientKind; ref: string };

export function RecipientPicker({
  env,
  kinds,
  value,
  onChange,
}: {
  env: VaultEnv;
  kinds: RecipientKind[];
  value: Recipient;
  onChange: (next: Recipient) => void;
}): React.ReactElement {
  const options = useMemo<{ value: string; label: string }[]>(
    () =>
      value.kind === 'project'
        ? env.projects.map((p) => ({ value: p.slug, label: p.slug }))
        : value.kind === 'agent'
          ? env.agents.map((a) => ({ value: a.name, label: a.name }))
          : value.kind === 'plugin'
            ? env.plugins.map((p) => ({ value: p.id, label: p.label && p.label !== p.id ? `${p.label} (${p.id})` : p.id }))
            : [],
    [value.kind, env],
  );
  // A new kind starts on its first option, never on a reference of another kind.
  useEffect(() => {
    if (value.kind !== 'everyone' && !options.some((o) => o.value === value.ref)) {
      onChange({ kind: value.kind, ref: options[0]?.value ?? '' });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a change of options may reset the reference
  }, [options]);

  return (
    <div className="grid min-w-0 gap-2 [&:has(>*+*)]:sm:grid-cols-2">
      <NativeSelect
        aria-label={t('secretsPage.recipient.kindLabel')}
        value={value.kind}
        onChange={(e) => onChange({ kind: e.target.value as RecipientKind, ref: '' })}
      >
        {kinds.map((k) => (
          <option key={k} value={k}>{t(RECIPIENT_LABEL_KEYS[k])}</option>
        ))}
      </NativeSelect>
      {value.kind === 'everyone' ? null : (
        <NativeSelect
          aria-label={t('secretsPage.recipient.refLabel')}
          value={value.ref}
          onChange={(e) => onChange({ kind: value.kind, ref: e.target.value })}
        >
          {options.length === 0 ? <option value="">{t('secretsPage.recipient.none')}</option> : null}
          {options.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </NativeSelect>
      )}
    </div>
  );
}
