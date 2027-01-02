/**
 * The dates of the missions list, all written by `Intl` in the language of the
 * screen: what a row, a heading or a searched period says of a moment. `now`
 * and `locale` are there for the tests.
 */
import type { CalendarPeriod } from '@/components/kit/tracking';
import type { Locale } from './i18n';
import { formatDate, formatDateRange, formatDateTime, formatRelativeDay, formatTime } from './intl';
import { dayOf } from './mission-list';

const midnight = (day: string): Date => new Date(`${day}T00:00`);

/** The year only when it is another one. */
const yearOf = (now: number, ...days: string[]): Intl.DateTimeFormatOptions =>
  (days.every((day) => day.slice(0, 4) === dayOf(now).slice(0, 4)) ? {} : { year: 'numeric' });

/** "Today", "Yesterday", then the short date. */
export function dayLabel(day: string, now: number = Date.now(), locale?: Locale): string {
  if (day === dayOf(now)) return formatRelativeDay(0, locale);
  const today = new Date(now);
  if (day === dayOf(new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1).getTime())) return formatRelativeDay(-1, locale);
  return formatDate(midnight(day), { weekday: 'short', day: 'numeric', month: 'short', ...yearOf(now, day) }, locale);
}

/** The hour; `dated`, where no heading gives the day, the date when it is not today. The row's tooltip has the year. */
export function timeLabel(at: number, dated: boolean, now: number = Date.now(), locale?: Locale): string {
  return dated && dayOf(at) !== dayOf(now) ? formatDate(at, { day: 'numeric', month: 'short' }, locale) : formatTime(at, undefined, locale);
}

/** What tells one run of a routine from another: its hour, after its date when it is not today. */
export function runLabel(at: number, now: number = Date.now(), locale?: Locale): string {
  if (dayOf(at) === dayOf(now)) return formatTime(at, undefined, locale);
  return formatDateTime(at, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', ...yearOf(now, dayOf(at)) }, locale);
}

export function periodLabel({ from, to }: CalendarPeriod, now: number = Date.now(), locale?: Locale): string {
  const options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', ...yearOf(now, from, to) };
  return from === to ? formatDate(midnight(from), options, locale) : formatDateRange(midnight(from), midnight(to), options, locale);
}
