'use client';

import type { ReactElement } from 'react';
import { t } from '@/lib/i18n';
import { ProviderSection, ProviderSettingRow } from '@/components/provider-page/provider-section';
import { SegmentedChoice } from '@/components/settings/row-controls';
import { useMobile } from '@/hooks/use-mobile';
import { PHONE_HANDS, setPhoneHand, usePhoneHand, type PhoneHand } from '@/lib/phone-hand';

const HAND_LABELS: Record<PhoneHand, string> = {
  right: 'appearance.handRight',
  left: 'appearance.handLeft',
};

/**
 * "Hand": the side of the button that opens the agents. Kept on the device it
 * describes, and shown on a phone only, where that button exists.
 */
export function PhoneHandSetting(): ReactElement | null {
  const mobile = useMobile();
  const hand = usePhoneHand();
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
      </ProviderSection>
    </div>
  );
}
