/**
 * The `datetime-local` value shape (`YYYY-MM-DDTHH:mm`, local time) split into
 * a day and an hour and joined back, for the product's date picker. Kept apart
 * from the component so it loads without React.
 */

export const DEFAULT_TIME = '09:00';

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

/** An `HH:mm` between 00:00 and 23:59. */
function isTime(time: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(time);
}

/** `YYYY-MM-DDTHH:mm` → its date and time parts; `null` when it does not parse or names no real day or time. */
export function splitLocalValue(value: string): { date: Date; time: string } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}:\d{2})/.exec(value);
  if (!m) return null;
  const [year, month, day, time] = [Number(m[1]), Number(m[2]), Number(m[3]), m[4]!];
  const date = new Date(year, month - 1, day);
  // `Date` rolls an out-of-range month or day over (31 February → 3 March), so
  // the parts read back differ from the ones written whenever the day is not real.
  const realDay = date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
  return realDay && isTime(time) ? { date, time } : null;
}

/** A day and an `HH:mm` → `YYYY-MM-DDTHH:mm`; `''` (no value) for an invalid day, 09:00 for an invalid time. */
export function joinLocalValue(date: Date, time: string): string {
  if (Number.isNaN(date.getTime())) return '';
  const hm = isTime(time) ? time : DEFAULT_TIME;
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${hm}`;
}
