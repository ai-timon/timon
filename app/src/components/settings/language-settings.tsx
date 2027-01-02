'use client';

/**
 * Settings › Interface › General, the language. The choice is a cookie the
 * server reads to render the next page in it (`lib/locale-server.ts`), so a
 * change reloads the page: every string already on screen was rendered in the
 * old language.
 *
 * The list is the catalog the locale build discovered (docs/I18N.md): "System
 * language", then every language present, each in its own name — someone
 * lost in a language they do not read finds theirs.
 */
import { useEffect, useState, type ReactElement } from 'react';
import { Select } from '@/components/kit/actions/select';
import { SettingsRow } from '@/components/kit/display/settings-row';
import { availableLocales, t, type Locale } from '@/lib/i18n';
import {
  localeCookie, negotiateLocale, readLocaleChoice, resolveLocale, selectableLocales, type LocaleChoice,
} from '@/lib/locale-preference';

export function LanguageRow(): ReactElement {
  const [choice, setChoice] = useState<LocaleChoice | null>(null);
  const [system, setSystem] = useState<Locale>('en');
  const languages = selectableLocales(availableLocales());

  useEffect(() => {
    const stored = readLocaleChoice(document.cookie);
    // A cookie may hold a tag that resolves to another one (`pt` → `pt-BR`): show the one in use.
    setChoice(stored === 'auto' ? 'auto' : resolveLocale(stored, null));
    setSystem(negotiateLocale(navigator.languages.length > 0 ? navigator.languages : navigator.language));
  }, []);

  const apply = (next: LocaleChoice): void => {
    if (next === choice) return;
    document.cookie = localeCookie(next);
    setChoice(next);
    window.location.reload();
  };

  const systemName = languages.find((info) => info.tag === system)?.name ?? system;

  return (
    <SettingsRow
      variant="select"
      title={t('languageSettings.label')}
      description={t('languageSettings.hint')}
      control={(p) => (
        <Select
          {...p}
          size="sm"
          // Before the cookie is read, nothing is shown as chosen.
          value={choice ?? ''}
          options={[
            { value: 'auto', label: t('languageSettings.auto', { language: systemName }) },
            ...languages.map((info) => ({ value: info.tag, label: info.name })),
          ]}
          onValueChange={(value) => apply(value)}
        />
      )}
    />
  );
}
