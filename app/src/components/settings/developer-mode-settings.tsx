'use client';

/**
 * Settings › Plugins › Developer mode: the switch that lets unsigned plugins
 * load (`developer.unsignedPlugins`). Superadmin only, on the tab
 * (`settings-layout.ts`) and on the daemon route.
 *
 * The switch shows what the daemon APPLIES (`effective`), never the bare wish:
 * a wish the licence refuses would otherwise read as unsigned code that runs.
 * When a fixed plugin composition or a missing licence keeps it shut, the
 * switch is disabled and says why.
 */
import { useCallback, useEffect, useState, type ReactElement } from 'react';
import { toast } from 'sonner';
import { Switch } from '@/components/kit/actions/switch';
import { SettingsRow } from '@/components/kit/display/settings-row';
import { SettingsSection } from '@/components/kit/settings/settings-section';
import { PaneNote, PaneSkeleton } from '@/components/settings/settings-pane';
import {
  DeveloperModeError, developerModeBlockedText, fetchDeveloperMode, setDeveloperMode, type DeveloperModeState,
} from '@/lib/developer-mode';
import { t } from '@/lib/i18n';

export function DeveloperModeSettings(): ReactElement {
  const [state, setState] = useState<DeveloperModeState | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'forbidden' | 'error'>('loading');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      setState(await fetchDeveloperMode());
      setStatus('ready');
    } catch (err) {
      setStatus(err instanceof DeveloperModeError && (err.status === 401 || err.status === 403) ? 'forbidden' : 'error');
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const flip = async (enabled: boolean): Promise<void> => {
    setSaving(true);
    try {
      const next = await setDeveloperMode(enabled);
      setState(next);
      toast.success(t(next.effective ? 'developerMode.turnedOn' : 'developerMode.turnedOff'));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
      void load();
    } finally {
      setSaving(false);
    }
  };

  if (status === 'loading') return <PaneSkeleton rows={1} />;
  if (status === 'forbidden') return <PaneNote>{t('developerMode.forbidden')}</PaneNote>;
  if (status === 'error' || !state) return <PaneNote role="alert">{t('developerMode.loadError')}</PaneNote>;

  const blocked = developerModeBlockedText(state);
  // Off is always reachable: a mode left on under a licence that no longer
  // admits it, such as one that brought a fixed composition, must still be
  // switchable off.
  const disabled = saving || (!state.effective && !state.available);

  return (
    <SettingsSection data-testid="developer-mode-settings">
      <SettingsRow
        variant="switch"
        title={t('developerMode.label')}
        description={<>
          {blocked ?? t('developerMode.description')}
          {/* Said before the switch is turned on, not after: this is the door unsigned code comes through. */}
          {!blocked && <span className="block text-kit-warning">{t('developerMode.warning')}</span>}
        </>}
        control={(p) => <Switch {...p} id="developer-mode-switch" checked={state.effective} disabled={disabled} onCheckedChange={(checked) => { void flip(checked); }} />}
      />
    </SettingsSection>
  );
}
