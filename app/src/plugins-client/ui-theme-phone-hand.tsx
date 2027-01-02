'use client';

import type { ReactElement } from 'react';
import { t } from '@/lib/i18n';
import { ProviderSection, ProviderSettingRow } from '@/components/provider-page/provider-section';
import { Button } from '@/components/ui/button';
import { SegmentedChoice } from '@/components/settings/row-controls';
import { useMobile } from '@/hooks/use-mobile';
import { PHONE_HANDS, resetPhoneHeight, setPhoneHand, usePhoneHand, usePhoneHeight, type PhoneHand } from '@/lib/phone-hand';

const HAND_LABELS: Record<PhoneHand, string> = {
  right: 'appearance.handRight',
  left: 'appearance.handLeft',
};

/**
 * "Hand": the side of the button that opens the agents, and the way back to its
 * corner once it was moved. Kept on the device it
 * describes, and shown on a phone only, where that button exists.
 */
export function PhoneHandSetting(): ReactElement | null {
  const mobile = useMobile();
  const hand = usePhoneHand();
  const moved = usePhoneHeight() !== null;
  if (!mobile) return null;
  return (
    <div data-phone-hand-setting="">
      <ProviderSection title={t('appearance.phoneTitle')}>
        <ProviderSettingRow
          title={t('appearance.hand')}
          action={(
            <SegmentedChoice
              name="phone-hand"
              label={t('appearance.hand')}
              options={PHONE_HANDS.map((id) => ({ id, label: t(HAND_LABELS[id]) }))}
              value={hand}
              onChoose={setPhoneHand}
            />
          )}
        />
        {moved && (
          <ProviderSettingRow
            title={t('appearance.agentsButton')}
            action={<Button type="button" size="sm" variant="ghost" onClick={resetPhoneHeight} data-phone-height-reset>{t('appearance.putBack')}</Button>}
          />
        )}
      </ProviderSection>
    </div>
  );
}
