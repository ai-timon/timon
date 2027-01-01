/**
 * Where something lives in the Settings dialog, as the user reads it there:
 * `Settings → AI models → Providers`.
 *
 * Messages interpolate it (`{settingsPath}`) instead of copying the labels:
 * a copied path went stale every time a tab was renamed or moved (TODO #447:
 * "Settings → Voice", "Settings › Backends"). `settings-path.test.ts` refuses
 * a hand-written path in the locale files.
 *
 * A former address is named where the tab is now: a plugin built before a move
 * still sends people to the right place.
 */
import { t } from './i18n';
import { formatSettingsParam, parseSettingsParam, type SettingsCategoryId } from './settings-layout';

const SEPARATOR = ' → ';

export function settingsPath(category: SettingsCategoryId, tab?: string): string {
  const place = parseSettingsParam(formatSettingsParam({ category, tab: tab ?? null })) ?? { category, tab };
  const parts = [t('nav.settings'), t(`settingsDialog.category.${place.category}`)];
  if (place.tab) parts.push(t(`settingsDialog.tab.${place.category}.${place.tab}`));
  return parts.join(SEPARATOR);
}

/** The account's own panes at the foot of the dialog (`Settings → Profile`), which are not categories. */
export function settingsAccountPath(view: 'profile' | 'license'): string {
  return [t('nav.settings'), t(view === 'profile' ? 'session.profile' : 'session.license')].join(SEPARATOR);
}
