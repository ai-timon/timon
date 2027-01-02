/** Durations and dates, written the same way by the command and by the screen. */

const unit = (value: number, name: 'hour' | 'minute', locale: string): string =>
  new Intl.NumberFormat(locale, { style: 'unit', unit: name, unitDisplay: 'short' }).format(value);

/** In hours and minutes: a goal is never measured closer. */
export function duration(ms: number, locale: string): string {
  const total = Math.max(0, Math.floor(ms / 60_000));
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  return [...(hours ? [unit(hours, 'hour', locale)] : []), ...(minutes || !hours ? [unit(minutes, 'minute', locale)] : [])].join(' ');
}

/** With its time zone when the daemon writes it: the person may be elsewhere. */
export const moment = (at: number, locale: string, zone = false): string => new Intl.DateTimeFormat(locale, {
  day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', ...(zone ? { timeZoneName: 'short' } : {}),
}).format(at);
