/** The plugins that have a mobile view: which ones this account's phones show. */
import { createElement, useCallback, useEffect, useState, type ReactElement } from 'react';
import { Button } from '@timon/ui';
import { call, type PhonePlugin } from './api.js';
import { ACTION, CARD, HINT, Notice, Section, SwitchRow } from './parts.js';
import { t } from './strings.js';

export function PhonePlugins(): ReactElement {
  const [plugins, setPlugins] = useState<PhonePlugin[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    try { setPlugins((await call<{ plugins: PhonePlugin[] }>('GET', '/mobile/settings')).plugins); setFailed(false); } catch { setFailed(true); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const change = async (plugin: PhonePlugin, enabled: boolean): Promise<void> => {
    setBusy(true);
    try { await call('PUT', `/mobile/settings/${encodeURIComponent(plugin.id)}`, { enabled }); await load(); } catch { setFailed(true); }
    setBusy(false);
  };

  return (
    <Section title={t('mobileApp.plugins.title')} hint={t('mobileApp.plugins.hint')}>
      {failed && (
        <Notice tone="action">
          <p>{t('mobileApp.plugins.failed')}</p>
          <Button type="button" size="sm" variant="outline" className={ACTION} disabled={busy} onClick={() => void load()}>{t('mobileApp.retry')}</Button>
        </Notice>
      )}
      {plugins?.length === 0 && <p className={HINT}>{t('mobileApp.plugins.empty')}</p>}
      {plugins && plugins.length > 0 && (
        <div className={`${CARD} space-y-3`}>
          {plugins.map((plugin) => (
            <SwitchRow key={plugin.id} title={plugin.label} checked={plugin.enabled} disabled={busy} onChange={(on) => void change(plugin, on)} />
          ))}
        </div>
      )}
    </Section>
  );
}
