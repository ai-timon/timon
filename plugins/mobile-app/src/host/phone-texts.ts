/**
 * What the daemon itself writes or says to a phone, in the language of that phone. Not in the
 * locale files of the package: those follow the screen of Timon, these the app, which ships the
 * same languages. `push` never quotes a conversation: the push service reads it. `call` is spoken.
 * `name`: the language, as the voice is told.
 */
import texts from './phone-texts.json' with { type: 'json' };

export type PhoneLanguage = keyof typeof texts;
type PhoneTexts = {
  name: string;
  push: { question: string; reply: string; test: string; body: string };
  call: { nothing: string; refused: string; silent: string; unread: string };
};
export const PHONE_TEXTS: Readonly<Record<PhoneLanguage, PhoneTexts>> = texts;

const primaryOf = (tag: string): string => (tag.split(/[-_]/)[0] ?? '').toLowerCase();

export const isPhoneLanguage = (value: unknown): value is PhoneLanguage => typeof value === 'string' && Object.hasOwn(PHONE_TEXTS, value);

/** The language a phone asked for, whatever its region (`pt`, `pt-PT` and `pt-BR` are one); missing or unknown, French. */
export function phoneLanguage(value: unknown): PhoneLanguage {
  if (isPhoneLanguage(value)) return value;
  const primary = typeof value === 'string' ? primaryOf(value) : '';
  return Object.keys(PHONE_TEXTS).filter(isPhoneLanguage).find((language) => primaryOf(language) === primary) ?? 'fr';
}
