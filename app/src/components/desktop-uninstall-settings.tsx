'use client';

/**
 * Settings › System › Uninstall, in the desktop app only: a row that opens the
 * page where the choice is made.
 *
 * The desktop answers this pane only while the address of the window names it
 * (`canUninstall`, `desktop/src/uninstall.ts`), and the parts of System share
 * one page: opening the row moves the address here first, and nothing is asked
 * of the desktop before.
 */
import { useEffect, useState, type ReactElement } from 'react';
import { useSearchParams } from 'next/navigation';
import { Button } from '@/components/kit/actions/button';
import { Input } from '@/components/kit/actions/input';
import { Radio } from '@/components/kit/actions/radio';
import { SettingsRow } from '@/components/kit/display/settings-row';
import { SettingsSection } from '@/components/kit/settings/settings-section';
import { SettingsSubpageView } from '@/components/settings/settings-pane';
import { desktopBridge } from '@/lib/desktop';
import { getLocale, t } from '@/lib/i18n';
import { formatSettingsParam, type SettingsTarget } from '@/lib/settings-layout';
import { SETTINGS_PARAM, useSettingsNavigation } from '@/lib/settings-navigation';

const HERE: SettingsTarget = { category: 'system', tab: 'desktop' };

export function DesktopUninstallSettings(): ReactElement {
  const { select } = useSettingsNavigation();
  const [open, setOpen] = useState(false);
  if (open) return <UninstallPage onBack={() => setOpen(false)} />;
  return (
    <SettingsSection>
      <SettingsRow variant="link" title={t('desktopUninstall.title')} onOpen={() => { select(HERE); setOpen(true); }} />
    </SettingsSection>
  );
}

function UninstallPage({ onBack }: { onBack: () => void }): ReactElement {
  const here = useSearchParams().get(SETTINGS_PARAM) === formatSettingsParam(HERE);
  const [info, setInfo] = useState<{ home: string; platform: string; appImage: string | null } | null>(null);
  const [mode, setMode] = useState<'keep' | 'delete'>('keep');
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!here) return;
    let active = true;
    desktopBridge()?.uninstall?.info().then((value) => { if (active) setInfo(value); })
      .catch((cause: Error) => { if (active) setError(cause.message); });
    return () => { active = false; };
  }, [here]);
  const uninstall = async () => {
    const bridge = desktopBridge()?.uninstall;
    if (!bridge || busy) return;
    setBusy(true); setError('');
    // The shell words its boxes in the app's language, negotiated among the ones it ships.
    try { await bridge.run({ mode, confirmation, locale: getLocale() }); }
    catch (cause) { setError((cause as Error).message); }
    finally { setBusy(false); }
  };
  return (
    <SettingsSubpageView title={t('desktopUninstall.title')} parent={t('settingsDialog.category.system')} onBack={onBack}>
      <p className="m-0 px-1 text-kit-ui text-kit-foreground-2">{t('desktopUninstall.description')}</p>
      <div className="flex flex-col gap-5 rounded-kit-card bg-kit-surface-1 p-4">
        <Radio
          label={t('desktopUninstall.dataChoice')}
          disabled={busy}
          value={mode}
          onValueChange={(value) => { setMode(value === 'delete' ? 'delete' : 'keep'); setConfirmation(''); }}
          options={(['keep', 'delete'] as const).map((value) => ({ value, label: t(`desktopUninstall.${value}`), help: t(`desktopUninstall.${value}Description`) }))}
        />
        {mode === 'delete' && (
          <Input label={t('desktopUninstall.confirmation')} value={confirmation} disabled={busy} autoComplete="off" spellCheck={false}
            onChange={(event) => setConfirmation(event.target.value)} />
        )}
      </div>
      {info && (
        <SettingsSection>
          <SettingsRow variant="value" title={t('desktopUninstall.dataPath')} description={<span className="select-all break-all">{info.home}</span>} />
        </SettingsSection>
      )}
      <div className="flex flex-col gap-2 px-1 text-kit-small text-kit-muted-foreground">
        <p className="m-0">{t('desktopUninstall.external')}</p>
        {info && <p className="m-0">{t(`desktopUninstall.finish.${info.platform === 'darwin' ? 'mac' : info.platform === 'win32' ? 'windows' : info.appImage ? 'appimage' : 'linux'}`)}</p>}
        {error && <p role="alert" className="m-0 text-kit-destructive">{error}</p>}
      </div>
      <div className="flex justify-end">
        <Button variant="danger" loading={busy} disabled={!info || (mode === 'delete' && confirmation !== 'SUPPRIMER')} onClick={() => void uninstall()}>
          {t(busy ? 'desktopUninstall.busy' : 'desktopUninstall.action')}
        </Button>
      </div>
    </SettingsSubpageView>
  );
}
