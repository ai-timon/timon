/** Before another relay takes over, when phones are paired. */
import { confirmAction } from '@timon/ui';
import type { State, Via } from './api.js';
import { t } from './strings.js';

/** Whether someone would lose the relay in use: phones paired through another one already reach nothing. */
export const dependsOnRelay = (state: State): boolean => state.phones.some((phone) => !phone.elsewhere);

/** The phones already paired know one relay: they do not follow. */
export function confirmChange(title: string): Promise<boolean> {
  return confirmAction({
    title, description: t('mobileApp.connection.changeEffects'),
    confirmLabel: t('mobileApp.connection.change'), cancelLabel: t('mobileApp.cancel'),
  });
}

export const addressTitle = (): string => t('mobileApp.connection.addressTitle');
export const switchTitle = (via: Via): string => t('mobileApp.connection.changeTitle', { name: t(`mobileApp.connection.${via}.name`) });
