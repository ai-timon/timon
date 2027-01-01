'use client';

import { useCallback, useEffect, useState, type ReactElement } from 'react';

import { Button } from '@/components/kit/actions/button';
import { Switch } from '@/components/kit/actions/switch';
import { SettingsRow } from '@/components/kit/display/settings-row';
import { SettingsSection } from '@/components/kit/settings/settings-section';
import { scopeLabel } from '@/components/settings/settings-parts';
import { t } from '@/lib/i18n';
import {
  chargerPushToTalk,
  enregistrerPushToTalk,
  libelleTouche,
  toucheAutorisee,
  type PushToTalkPrefs,
} from '@/lib/push-to-talk';

/**
 * Voice dictation preferences of THIS device: hold-to-talk and its key.
 *
 * Device-local, like the push subscription next door: a keyboard shortcut does
 * not travel from a desktop to a phone, so it lives in `localStorage` and not
 * in the daemon's settings table.
 */
export function VoiceDictationSettings(): ReactElement {
  const [prefs, setPrefs] = useState<PushToTalkPrefs | null>(null);
  const [capture, setCapture] = useState(false);
  const [refus, setRefus] = useState('');

  // Read after mount: `localStorage` doesn't exist while the page is rendered
  // on the server, and a first paint from the default would flip the switch
  // under the user's eyes.
  useEffect(() => { setPrefs(chargerPushToTalk()); }, []);

  const appliquer = useCallback((suivant: PushToTalkPrefs) => {
    setPrefs(suivant);
    enregistrerPushToTalk(suivant);
  }, []);

  useEffect(() => {
    if (!capture || !prefs) return;
    const surTouche = (event: KeyboardEvent) => {
      event.preventDefault();
      event.stopPropagation();
      setRefus('');
      if (event.key === 'Escape') { setCapture(false); return; }
      if (!toucheAutorisee(event.code)) {
        setRefus(t('voiceSettings.keyRefused', { key: libelleTouche(event.code) || event.key }));
        return;
      }
      setCapture(false);
      appliquer({ ...prefs, code: event.code });
    };
    window.addEventListener('keydown', surTouche, true);
    return () => window.removeEventListener('keydown', surTouche, true);
  }, [capture, prefs, appliquer]);

  if (!prefs) return <div aria-busy="true" />;

  return (
    <SettingsSection title={t('voiceSettings.shortcut')} scope={scopeLabel('device')}>
      <SettingsRow variant="switch" title={t('voiceSettings.pushToTalk')} description={t('voiceSettings.pushToTalkDescription')}
        control={(p) => <Switch {...p} checked={prefs.actif} onCheckedChange={(actif) => appliquer({ ...prefs, actif })} />} />
      <SettingsRow variant="action" title={t('voiceSettings.key')} error={refus || undefined}
        description={capture ? t('voiceSettings.keyDescription') : libelleTouche(prefs.code)}
        control={(p) => (
          <Button size="sm" aria-describedby={p['aria-describedby']} aria-pressed={capture}
            onBlur={() => { setCapture(false); setRefus(''); }}
            onClick={() => { setRefus(''); setCapture((v) => !v); }}>
            {capture ? t('voiceSettings.capturing') : t('voiceSettings.changeKey')}
          </Button>
        )} />
    </SettingsSection>
  );
}
