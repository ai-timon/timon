/**
 * What the command answers, in the language of the person's screen. The same
 * tables as the screen's (`strings.ts`), read here without its plural rules: the
 * sentences under `answer` need none.
 */
import de from '../locales/de.json';
import en from '../locales/en.json';
import es from '../locales/es.json';
import fr from '../locales/fr.json';
import it from '../locales/it.json';
import ja from '../locales/ja.json';
import ko from '../locales/ko.json';
import nl from '../locales/nl.json';
import pl from '../locales/pl.json';
import ptBR from '../locales/pt-BR.json';
import zhCN from '../locales/zh-CN.json';

type Table = Pick<typeof en, 'state' | 'reason' | 'doing' | 'vague' | 'unproven' | 'answer'>;

const TABLES: Record<string, Table> = { de, en, es, fr, it, ja, ko, nl, pl, 'pt-BR': ptBR, 'zh-CN': zhCN };

export type Words = Table & {
  /** The language really used, for dates and durations. */
  tag: string;
  fill(text: string, values: Record<string, string | number>): string;
};

/** `fr-CA` reads French, `pt` Brazilian Portuguese, a language that is not shipped English. */
export function wordsFor(locale: string): Words {
  const wanted = locale.toLowerCase();
  const base = wanted.split('-')[0];
  const tags = Object.keys(TABLES);
  const tag = tags.find((known) => known.toLowerCase() === wanted) ?? tags.find((known) => known.split('-')[0] === base) ?? 'en';
  return {
    ...TABLES[tag]!,
    tag,
    fill: (text, values) => text.replace(/\{(\w+)\}/g, (hole, name: string) => String(values[name] ?? hole)),
  };
}
