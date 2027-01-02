'use client';

import { useCallback, useEffect, useState, type FormEvent, type ReactElement } from 'react';
import { Copy } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/kit/actions/button';
import { IconButton } from '@/components/kit/actions/icon-button';
import { Input } from '@/components/kit/actions/input';
import { cn } from '@/components/kit/cn';
import { ProviderSection, ProviderSettingRow } from '@/components/provider-page/provider-section';
import { RowStatus } from '@/components/settings/settings-pane';
import { t } from '@/lib/i18n';
import { formatDateTime } from '@/lib/intl';

/** `GET /api/plugins/<id>/-/webhooks`: status only, the daemon never returns a secret here. */
export type PluginWebhookRow = {
  name: string;
  path: string;
  /** Signature format the manifest declares (`standard`, `github`, `stripe`…). */
  auth: string;
  label: string;
  level: 'strong' | 'signed' | 'signed-body' | 'weak';
  secretSources: Array<'generated' | 'provided'>;
  secretKind: 'secret' | 'public-key';
  needsRegeneration: boolean;
  /** Why the stored secret stopped working: the format changed, or another package took the plugin's id. */
  regenerationReason?: 'format' | 'publisher' | null;
  configured: boolean;
  listening: boolean;
  previousUntil: number | null;
  owner: { id: string; name: string } | null;
};

/** Shown once, then gone: a generated secret, or the verify token of a pasted one. */
type Fresh = { name: string; kind: 'secret' | 'verifyToken'; value: string };

function copy(value: string, key: string): void {
  void navigator.clipboard?.writeText(value);
  toast.success(t(key));
}

/**
 * The incoming webhooks a plugin declares: the address to give the sending
 * service, its signature format, and its secret. A secret the host generates
 * exists in this component only between the answer that carries it and
 * "Done" — masked, copied from memory, never rendered; one the service made
 * is pasted into a password field and never comes back from the daemon.
 */
export function PluginWebhooksPane({ pluginId, className = 'mt-8' }: {
  pluginId: string;
  /** The space above: a page that already spaces its sections passes none. */
  className?: string;
}): ReactElement | null {
  const [rows, setRows] = useState<PluginWebhookRow[]>([]);
  const [fresh, setFresh] = useState<Fresh | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [pasting, setPasting] = useState<string | null>(null);
  const [pasted, setPasted] = useState('');
  const base = `/api/ui/plugins/${encodeURIComponent(pluginId)}/-/webhooks`;

  useEffect(() => {
    setFresh(null);
    setPasting(null);
    void fetch(base, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : { webhooks: [] }))
      .then((v: { webhooks?: PluginWebhookRow[] }) => setRows(v.webhooks ?? []));
  }, [base]);

  const replace = useCallback((row: PluginWebhookRow) => {
    setRows((all) => all.map((r) => (r.name === row.name ? row : r)));
  }, []);

  const call = useCallback(async (name: string, action: 'secret' | 'revoke-previous' | 'provided-secret', body: Record<string, unknown> = {}) => {
    setBusy(name);
    const response = await fetch(`${base}/${encodeURIComponent(name)}/${action}`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store',
    });
    setBusy(null);
    if (!response.ok) {
      const key = response.status === 403 ? 'pluginWebhooks.forbidden' : response.status === 400 ? 'pluginWebhooks.invalid' : 'pluginWebhooks.error';
      toast.error(t(key));
      return false;
    }
    const answer = await response.json() as { secret?: string; verifyToken?: string; webhook: PluginWebhookRow };
    replace(answer.webhook);
    if (answer.secret) setFresh({ name, kind: 'secret', value: answer.secret });
    else if (answer.verifyToken) setFresh({ name, kind: 'verifyToken', value: answer.verifyToken });
    else toast.success(t(action === 'provided-secret' ? 'pluginWebhooks.saved' : 'pluginWebhooks.revoked'));
    return true;
  }, [base, replace]);

  const submitPasted = useCallback(async (event: FormEvent, name: string) => {
    event.preventDefault();
    const value = pasted.trim();
    if (!value) return;
    if (await call(name, 'provided-secret', { secret: value })) { setPasted(''); setPasting(null); }
  }, [call, pasted]);

  if (!rows.length) return null;
  const origin = typeof window === 'undefined' ? '' : window.location.origin;

  return (
    <ProviderSection title={t('pluginWebhooks.title')} description={t('pluginWebhooks.description')} className={className}>
      {rows.map((row) => {
        const url = `${origin}${row.path}`;
        const canGenerate = row.secretSources.includes('generated');
        const canPaste = row.secretSources.includes('provided');
        const publicKey = row.secretKind === 'public-key';
        return (
          <ProviderSettingRow
            key={row.name}
            title={<><span>{row.name}</span><span className="font-normal text-kit-muted-foreground">{row.label}</span></>}
            status={<>
              {row.configured && !row.needsRegeneration
                ? <RowStatus state="done">{t('pluginWebhooks.configured')}</RowStatus>
                : <RowStatus state="waiting">{t('pluginWebhooks.notConfigured')}</RowStatus>}
              <span className={cn('block', row.level === 'weak' && 'text-kit-warning')}>{t(`pluginWebhooks.level.${row.level}`)}</span>
              {row.configured && (
                <span className="block">
                  {row.owner ? t('pluginWebhooks.actsAs', { name: row.owner.name }) : t('pluginWebhooks.actsAsPlugin')}
                  {!row.listening && <> · {t('pluginWebhooks.notListening')}</>}
                </span>
              )}
            </>}
          >
            {row.needsRegeneration && (
              <p role="alert" className="m-0 text-kit-small text-kit-warning">{row.regenerationReason === 'publisher'
                ? t('pluginWebhooks.needsRegenerationPublisher')
                : t('pluginWebhooks.needsRegeneration', { format: row.label })}</p>
            )}
            <div className="flex min-w-0 items-center gap-1 rounded-kit-control bg-kit-surface-sunken py-0.5 pe-1 ps-4">
              <span dir="ltr" className="min-w-0 flex-1 select-all truncate text-kit-ui text-kit-foreground-2">{url}</span>
              <IconButton size="sm" icon={<Copy />} className="text-kit-muted-foreground" aria-label={t('pluginWebhooks.copyUrl')} onClick={() => copy(url, 'pluginWebhooks.urlCopied')} />
            </div>
            <div className="flex flex-wrap items-center gap-2 empty:hidden">
              {canGenerate && (
                <Button size="sm" disabled={busy === row.name} onClick={() => void call(row.name, 'secret')}>
                  {row.configured && !row.needsRegeneration ? t('pluginWebhooks.regenerate') : t('pluginWebhooks.generate')}
                </Button>
              )}
              {canPaste && pasting !== row.name && (
                <Button size="sm" disabled={busy === row.name} onClick={() => { setPasted(''); setPasting(row.name); }}>
                  {t(publicKey ? 'pluginWebhooks.pastePublicKey' : 'pluginWebhooks.paste')}
                </Button>
              )}
            </div>
            {pasting === row.name && (
              <form className="flex flex-wrap items-center justify-end gap-2" onSubmit={(event) => void submitPasted(event, row.name)}>
                <div className="min-w-48 flex-1">
                  <Input
                    size="sm"
                    type="password"
                    autoComplete="off"
                    spellCheck={false}
                    value={pasted}
                    onChange={(event) => setPasted(event.target.value)}
                    aria-label={t(publicKey ? 'pluginWebhooks.publicKeyLabel' : 'pluginWebhooks.pastedLabel', { format: row.label })}
                    placeholder={t(publicKey ? 'pluginWebhooks.publicKeyPlaceholder' : 'pluginWebhooks.pastePlaceholder', { format: row.label })}
                  />
                </div>
                <Button size="sm" variant="ghost" onClick={() => { setPasted(''); setPasting(null); }}>{t('pluginWebhooks.cancel')}</Button>
                <Button type="submit" size="sm" variant="primary" disabled={busy === row.name || !pasted.trim()}>{t('pluginWebhooks.save')}</Button>
              </form>
            )}
            {row.previousUntil !== null && (
              <p className="m-0 flex flex-wrap items-center gap-2 text-kit-small text-kit-muted-foreground">
                {t('pluginWebhooks.previousUntil', { date: formatDateTime(row.previousUntil) })}
                <Button size="sm" variant="ghost" disabled={busy === row.name} onClick={() => void call(row.name, 'revoke-previous')}>
                  {t('pluginWebhooks.revokePrevious')}
                </Button>
              </p>
            )}
            {fresh?.name === row.name && (
              <div className="flex flex-col gap-3 rounded-kit-item bg-kit-surface-2 p-3">
                <p role="alert" className="m-0 text-kit-small text-kit-foreground-2">
                  {t(fresh.kind === 'secret' ? 'pluginWebhooks.once' : 'pluginWebhooks.verifyTokenOnce')}
                </p>
                {/* Masked, and not even in the DOM: copied from memory only. */}
                <span
                  aria-label={t(fresh.kind === 'secret' ? 'pluginWebhooks.secretLabel' : 'pluginWebhooks.verifyTokenLabel')}
                  className="select-none overflow-hidden rounded-kit-control bg-kit-surface-sunken px-4 py-1.5 text-kit-ui tracking-widest text-kit-muted-foreground"
                >
                  {'•'.repeat(24)}
                </span>
                <div className="flex flex-wrap justify-end gap-2">
                  <Button size="sm" variant="ghost" onClick={() => setFresh(null)}>{t('pluginWebhooks.done')}</Button>
                  <Button
                    size="sm" icon={<Copy />}
                    onClick={() => copy(fresh.value, fresh.kind === 'secret' ? 'pluginWebhooks.secretCopied' : 'pluginWebhooks.verifyTokenCopied')}
                  >
                    {t(fresh.kind === 'secret' ? 'pluginWebhooks.copySecret' : 'pluginWebhooks.copyVerifyToken')}
                  </Button>
                </div>
              </div>
            )}
          </ProviderSettingRow>
        );
      })}
    </ProviderSection>
  );
}
