'use client';

import type { ReactElement } from 'react';
import { Button } from '@/components/kit/actions/button';
import { PillTabs } from '@/components/kit/actions/pill-tabs';
import { SettingsRow } from '@/components/kit/display/settings-row';
import { SettingsSection } from '@/components/kit/settings/settings-section';
import { useMobile } from '@/hooks/use-mobile';
import { t } from '@/lib/i18n';
import { PHONE_HANDS, resetPhoneHeight, setPhoneHand, usePhoneHand, usePhoneHeight, type PhoneHand } from '@/lib/phone-hand';

const HAND_LABELS: Record<PhoneHand, string> = {
  right: 'appearance.handRight',
  left: 'appearance.handLeft',
};

/**
 * "Hand": the side of the button that opens the agents, and the way back to its
 * corner once it was moved. Kept on the device it describes, and shown on a
 * phone only, where that button exists.
 */
export function PhoneHandSetting(): ReactElement | null {
  const mobile = useMobile();
  const hand = usePhoneHand();
  const moved = usePhoneHeight() !== null;
  if (!mobile) return null;
  return (
    <SettingsSection title={t('appearance.phoneTitle')} data-phone-hand-setting="">
      <SettingsRow
        variant="segmented"
        title={t('appearance.hand')}
        description={t('settingsPages.general.handHint')}
        control={({ disabled, ...p }) => (
          <PillTabs {...p} aria-label={t('appearance.hand')} aria-disabled={disabled || undefined} size="xs" data-choice="phone-hand"
            options={PHONE_HANDS.map((id) => ({ value: id, label: t(HAND_LABELS[id]) }))}
            value={hand} onValueChange={(id) => setPhoneHand(id as PhoneHand)} />
        )}
      />
      {moved && (
        <SettingsRow
          variant="action"
          title={t('appearance.agentsButton')}
          control={({ disabled: _never, ...p }) => (
            <Button size="sm" aria-describedby={p['aria-labelledby']} onClick={resetPhoneHeight} data-phone-height-reset="">{t('appearance.putBack')}</Button>
          )}
        />
      )}
    </SettingsSection>
  );
}
