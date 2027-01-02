/**
 * The settings of the engine, shown with the voice calls: on or off with what
 * Codex, which opens the session, can do for this person, and the speaking pace.
 */
import { createElement, useCallback, useEffect, useState, type ReactElement } from 'react';
import { SettingsSection } from '@timon/system';
import { KitPillTabs, KitSettingsRow, KitStatusDot, KitSwitch } from '@timon/ui';
import { readStatus, type Api, type CodexStatus } from './daemon.js';
import { statusLine } from './engine.js';
import { t } from './strings.js';

const ENABLED_KEY = 'TIMON_GPT_LIVE_ENABLED';
const PACE_KEY = 'TIMON_GPT_LIVE_PACE';
/** Heard by the call package: whether there is a button to show may have changed. */
const CHANGED = 'timon:call-settings-changed';

export function settingsOf(api: Api): () => ReactElement {
  return function GptLiveSettings() {
    const [status, setStatus] = useState<CodexStatus | 'loading' | null>('loading');
    const [busy, setBusy] = useState(false);
    const [failed, setFailed] = useState(false);
    const refresh = useCallback(async () => { setStatus(await readStatus(api)); }, []);
    useEffect(() => { void refresh(); }, [refresh]);

    const save = async (key: string, value: string) => {
      setBusy(true);
      setFailed(false);
      try {
        const res = await fetch('/api/ui/settings', {
          method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ key, value }),
        });
        if (!res.ok) throw new Error(String(res.status));
        await refresh();
        window.dispatchEvent(new Event(CHANGED));
      } catch {
        setFailed(true);
      } finally {
        setBusy(false);
      }
    };

    const known = status !== 'loading' && status !== null ? status : null;
    const line = known ? statusLine(known) : t(status === 'loading' ? 'codexChecking' : 'codexUnavailable');
    return (
      <SettingsSection>
        <KitSettingsRow variant="switch" title={t('enable')} error={failed ? t('toggleFailed') : undefined}
          description={<span role="status">{known
            ? <KitStatusDot state={known.state === 'ready' ? 'done' : 'waiting'} label={line} className="whitespace-normal" />
            : line}</span>}
          control={(p) => <KitSwitch {...p} disabled={busy || !known} checked={known?.enabled ?? false} onCheckedChange={(on: boolean) => { void save(ENABLED_KEY, on ? '1' : '0'); }} />} />
        <KitSettingsRow variant="segmented" title={t('pace')} description={t('paceHint')}
          control={({ disabled: _never, ...p }) => (
            <KitPillTabs {...p} size="xs" aria-label={t('pace')} aria-disabled={busy || !known || undefined} value={known?.pace ?? 'normal'}
              options={[{ value: 'calm', label: t('paceCalm') }, { value: 'normal', label: t('paceNormal') }, { value: 'fast', label: t('paceFast') }]}
              onValueChange={(value: string) => { void save(PACE_KEY, value); }} />
          )} />
      </SettingsSection>
    );
  };
}
