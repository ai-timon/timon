'use client';

/**
 * Import a `.env`: paste it or pick the file, tick the variables to keep,
 * choose who receives them. Values are read in the browser and sent one by one
 * to the vault, like a new secret typed by hand; this step never shows them.
 */
import { useMemo, useRef, useState } from 'react';
import { FileUp } from 'lucide-react';
import { Button } from '@/components/kit/actions/button';
import { Checkbox } from '@/components/kit/actions/checkbox';
import { Radio } from '@/components/kit/actions/radio';
import { Textarea } from '@/components/kit/actions/textarea';
import { t } from '@/lib/i18n';
import { parseDotenv, type DotenvProblem } from '@/lib/dotenv-import';
import type { SecretWritePayload } from '@/lib/secrets';
import { createSecretRow } from './api';
import type { VaultEnv } from './env';
import { RecipientPicker, type Recipient } from './recipient-picker';
import type { useRun } from './use-run';
import { VaultStep } from './vault-frame';

const PROBLEM_KEYS: Record<DotenvProblem, string> = {
  name: 'secretsPage.import.problem.name',
  empty: 'secretsPage.import.problem.empty',
  exists: 'secretsPage.import.problem.exists',
  repeated: 'secretsPage.import.problem.repeated',
};

export function ImportDialog({
  open,
  env,
  existing,
  run,
  onClose,
}: {
  open: boolean;
  env: VaultEnv;
  /** Names already in the vault. */
  existing: ReadonlySet<string>;
  run: ReturnType<typeof useRun>;
  onClose: () => void;
}): React.ReactElement {
  const [text, setText] = useState('');
  const [source, setSource] = useState('.env');
  const [skipped, setSkipped] = useState<Set<number>>(new Set());
  const [share, setShare] = useState(false);
  const [recipient, setRecipient] = useState<Recipient>({ kind: 'everyone', ref: '' });
  const file = useRef<HTMLInputElement>(null);

  const entries = useMemo(() => parseDotenv(text, existing), [text, existing]);
  const chosen = entries.filter((e) => e.problem === null && !skipped.has(e.line));
  const blocked = share && recipient.kind !== 'everyone' && !recipient.ref;

  function close(): void {
    setText('');
    setSource('.env');
    setSkipped(new Set());
    setShare(false);
    onClose();
  }

  async function pick(f: File | undefined): Promise<void> {
    if (!f) return;
    setText(await f.text());
    setSource(f.name);
    setSkipped(new Set());
  }

  function toggle(line: number): void {
    setSkipped((prev) => {
      const next = new Set(prev);
      if (next.has(line)) next.delete(line);
      else next.add(line);
      return next;
    });
  }

  async function submit(): Promise<void> {
    const grants: SecretWritePayload['grants'] = share
      ? [{ scope_kind: recipient.kind, scope_ref: recipient.kind === 'everyone' ? null : recipient.ref }]
      : [];
    const count = chosen.length;
    const ok = await run.run(async () => {
      const failed: string[] = [];
      for (const entry of chosen) {
        try {
          await createSecretRow({ name: entry.name, mode: 'inject', note: `imported from ${source}`, grants, value: entry.value });
        } catch {
          failed.push(entry.name);
        }
      }
      if (failed.length > 0) throw new Error(t('secretsPage.import.failed', { count: failed.length, names: failed.join(', ') }));
    }, t('secretsPage.import.done', { count }));
    if (ok) close();
  }

  return (
    <VaultStep
      data-secrets-import
      open={open}
      title={t('secretsPage.import.title')}
      description={t('secretsPage.import.hint')}
      busy={run.busy}
      wide
      onClose={close}
      footer={<>
        <Button variant="ghost" disabled={run.busy} onClick={close}>{t('common.cancel')}</Button>
        <Button variant="primary" loading={run.busy} disabled={chosen.length === 0 || blocked} onClick={() => void submit()}>
          {t('secretsPage.import.submit', { count: chosen.length })}
        </Button>
      </>}
    >
      {entries.length === 0 ? (
        <>
          <div className="flex min-w-0 flex-wrap items-center gap-3">
            <Button size="sm" icon={<FileUp />} onClick={() => file.current?.click()}>{t('secretsPage.import.pickFile')}</Button>
            <span className="text-kit-small text-kit-muted-foreground">{t('secretsPage.import.orPaste')}</span>
          </div>
          <Textarea
            rows={6}
            value={text}
            spellCheck={false}
            autoComplete="off"
            placeholder="GITHUB_TOKEN=…&#10;OPENAI_API_KEY=…" // i18n-exempt: sample variable names
            aria-label={t('secretsPage.import.paste')}
            onChange={(e) => {
              setText(e.target.value);
              setSource('.env');
            }}
            // code-font: the content of a .env file
            className="font-mono text-kit-small"
          />
        </>
      ) : (
        <>
          <div className="flex min-w-0 flex-col gap-2">
            <div className="flex items-center justify-between gap-3">
              <span className="min-w-0 truncate text-kit-small text-kit-muted-foreground">{t('secretsPage.import.found', { count: entries.length, file: source })}</span>
              <Button variant="link" size="sm" onClick={() => { setText(''); setSkipped(new Set()); }}>{t('secretsPage.import.another')}</Button>
            </div>
            <ul className="m-0 flex max-h-64 list-none flex-col gap-1 overflow-y-auto rounded-kit-item bg-kit-surface-2 px-4 py-2">
              {entries.map((entry) => (
                <li key={entry.line} className="flex items-center justify-between gap-3">
                  <Checkbox
                    // code-font: an environment variable name
                    label={<span className="break-all font-mono text-kit-small">{entry.name}</span>}
                    disabled={entry.problem !== null}
                    checked={entry.problem === null && !skipped.has(entry.line)}
                    onChange={() => toggle(entry.line)}
                    data-import-entry={entry.name}
                  />
                  <span className="shrink-0 text-kit-small text-kit-muted-foreground">
                    {entry.problem ? t(PROBLEM_KEYS[entry.problem]) : t('secretsPage.import.line', { line: entry.line })}
                  </span>
                </li>
              ))}
            </ul>
          </div>
          <Radio
            label={t('secretsPage.vault.whoCanUse')}
            value={share ? 'give' : 'nobody'}
            onValueChange={(next) => setShare(next === 'give')}
            options={[
              { value: 'nobody', label: t('secretsPage.import.nobody') },
              { value: 'give', label: t('secretsPage.import.give') },
            ]}
          />
          {share ? <RecipientPicker env={env} kinds={['everyone', 'project', 'agent']} value={recipient} onChange={setRecipient} /> : null}
        </>
      )}
      <input
        ref={file}
        type="file"
        className="hidden"
        onChange={(e) => {
          void pick(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
    </VaultStep>
  );
}
