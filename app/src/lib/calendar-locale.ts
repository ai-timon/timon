import { de, enUS, es, fr, it, ja, ko, nl, pl, pt, ptBR, zhCN, type Locale as CalendarLocale } from 'react-day-picker/locale';

/**
 * The calendar's month and weekday names and first day of the week come from
 * its own locale objects, not from `Intl`: one per language the product ships
 * or plans to. A language without one gets the calendar of its primary
 * language (`pt-PT` → `pt`), else English.
 */
const CALENDAR_LOCALES: Readonly<Record<string, CalendarLocale>> = {
  en: enUS, de, es, fr, it, ja, ko, nl, pl, pt, 'pt-BR': ptBR, 'zh-CN': zhCN,
};

export function calendarLocale(tag: string): CalendarLocale {
  return CALENDAR_LOCALES[tag] ?? CALENDAR_LOCALES[tag.split('-')[0] ?? ''] ?? enUS;
}
