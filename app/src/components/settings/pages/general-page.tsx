'use client';

/** Settings › Interface › General: what the screen in front of the reader looks like, and how they type. */
import type { ReactElement } from 'react';
import { Select } from '@/components/kit/actions/select';
import { SettingsRow } from '@/components/kit/display/settings-row';
import { SettingsSection } from '@/components/kit/settings/settings-section';
import { WORKING_ENTER_MODES, type WorkingEnterMode } from '@/components/chat/chat-appearance';
import { useChatAppearanceControls } from '@/components/chat/chat-appearance-menu';
import { InterfaceSizeRow } from '@/plugins-client/ui-theme-zoom';
import { PhoneHandSetting } from '@/plugins-client/ui-theme-phone-hand';
import { t } from '@/lib/i18n';
import { LanguageRow } from '../language-settings';
import { scopeLabel } from '../settings-parts';

export function GeneralPage(): ReactElement {
  return (
    <>
      <SettingsSection title={t('settingsPages.general.display')} scope={scopeLabel('device')}>
        <LanguageRow />
        <InterfaceSizeRow />
      </SettingsSection>
      <SettingsSection title={t('settingsPages.general.typing')} scope={scopeLabel('you')}>
        <EnterRow />
      </SettingsSection>
      <PhoneHandSetting />
    </>
  );
}

/** The same preference as the appearance menu of the chat, where the message is written. */
function EnterRow(): ReactElement {
  const { appearance, setEnterMode } = useChatAppearanceControls();
  return (
    <SettingsRow
      variant="select"
      title={t('chatPage.appearance.enterWhileWorking')}
      description={t('settingsPages.general.enterHint')}
      control={(p) => (
        <Select {...p} size="sm" value={appearance.enterWhileWorking}
          options={WORKING_ENTER_MODES.map((mode) => ({ value: mode, label: t(`settingsPages.general.enterMode.${mode}`) }))}
          onValueChange={(mode) => setEnterMode(mode as WorkingEnterMode)} />
      )}
    />
  );
}
