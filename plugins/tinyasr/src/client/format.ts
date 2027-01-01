/** Sizes and languages in the reader's language. */
import { getLocale } from '@timon/ui';

export function megabytes(bytes: number): string {
  const value = bytes / 1_000_000;
  return new Intl.NumberFormat(getLocale(), { style: 'unit', unit: 'megabyte', unitDisplay: 'short', maximumFractionDigits: value < 10 ? 1 : 0 }).format(value);
}

/** `inSentence`: as the language writes it in the middle of a sentence; a list capitalises it. */
export function languageName(code: string, inSentence = false): string {
  const locale = getLocale();
  const name = new Intl.DisplayNames([locale], { type: 'language' }).of(code) ?? code;
  return inSentence ? name : name.charAt(0).toLocaleUpperCase(locale) + name.slice(1);
}
