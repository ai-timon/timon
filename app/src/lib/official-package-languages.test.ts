/**
 * A shipped package speaks every language of the app, wherever it keeps its
 * strings: one file per language (`locales/<tag>.json`), or one table of
 * languages next to its code. A missing language falls back on English without
 * a word, and so does a key copied over from English to be translated later.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { officialPackages } from '../../../scripts/official-packages.mjs';
import { isDictionary, messageArguments, SOURCE_LOCALE } from './i18n-core';

const REPO = resolve(process.cwd(), '..');
const PLUGINS = join(REPO, 'plugins');
const LOCALES = join(REPO, 'app', 'src', 'locales');
const TAGS = readdirSync(LOCALES).filter((tag) => existsSync(join(LOCALES, tag, 'meta.json')) && tag !== SOURCE_LOCALE);

type Messages = Map<string, string>;
type Table = { where: string; languages: Map<string, Messages> };

const json = (file: string): unknown => JSON.parse(readFileSync(file, 'utf8'));

function messages(value: unknown, prefix = '', out: Messages = new Map()): Messages {
  if (typeof value === 'string') out.set(prefix, value);
  else if (isDictionary(value)) for (const [key, child] of Object.entries(value)) messages(child, prefix ? `${prefix}.${key}` : key, out);
  return out;
}

function tablesOf(name: string): Table[] {
  const dir = join(PLUGINS, name);
  const out: Table[] = [];
  const locales = join(dir, 'locales');
  if (existsSync(locales)) {
    const files = readdirSync(locales).filter((file) => file.endsWith('.json'));
    out.push({ where: `${name}/locales`, languages: new Map(files.map((file) => [file.slice(0, -'.json'.length), messages(json(join(locales, file)))])) });
  }
  // A table of languages is any JSON of the sources with English among its keys.
  for (const file of readdirSync(join(dir, 'src'), { recursive: true, encoding: 'utf8' }).filter((path) => path.endsWith('.json'))) {
    const table = json(join(dir, 'src', file));
    if (!isDictionary(table) || !isDictionary(table[SOURCE_LOCALE])) continue;
    out.push({ where: relative(PLUGINS, join(dir, 'src', file)), languages: new Map(Object.entries(table).map(([tag, value]) => [tag, messages(value)])) });
  }
  return out;
}

const tables = officialPackages().flatMap(tablesOf);

/** The words a message shows whatever its arguments, or `''` when they are all inside a plural. */
function prose(message: string): string {
  let bare = message;
  for (let before = ''; before !== bare;) {
    before = bare;
    bare = bare.replace(/\{[^{}]*\}/g, '');
  }
  return bare.trim();
}

/** Two words or more; an address, a path or an expression is not a sentence. */
const isSentence = (message: string): boolean => /\p{L}{2,}\s+\p{L}{2,}/u.test(prose(message));

/** Names, the same in every language. */
const NAMES = new Set(['git fetch', 'Hermes Gateway', 'Standard Webhooks', 'TO DO', 'Claude Code']);

test('the scan finds both kinds of tables', () => {
  assert.ok(tables.some(({ where }) => where.endsWith('/locales')));
  assert.ok(tables.some(({ where }) => where.endsWith('.json')));
});

for (const { where, languages } of tables) {
  const english = languages.get(SOURCE_LOCALE) ?? new Map<string, string>();

  test(`${where}: every language of the app, every message, the same arguments`, () => {
    assert.deepEqual(TAGS.filter((tag) => !languages.has(tag)), [], 'languages without a translation');
    for (const tag of TAGS) {
      const translated = languages.get(tag)!;
      assert.deepEqual([...translated.keys()].sort(), [...english.keys()].sort(), tag);
      for (const [key, message] of english) {
        assert.deepEqual([...messageArguments(translated.get(key)!, tag)].sort(), [...messageArguments(message)].sort(), `${tag}: ${key}`);
      }
    }
  });

  test(`${where}: no sentence left in English`, () => {
    // Two close languages can share a sentence; most of them cannot.
    const left = [...english].filter(([key, message]) => isSentence(message) && !NAMES.has(message)
      && TAGS.filter((tag) => languages.get(tag)?.get(key) === message).length > TAGS.length / 2);
    assert.deepEqual(left.map(([name]) => name), []);
  });
}
