/**
 * The library's conventions (README.md in this folder), checked on every file
 * of it: a component added by anyone is held to them without a line here.
 */
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, join, relative, sep } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import postcss from 'postcss';
import tailwindcss from 'tailwindcss';
import palette from 'tailwindcss/colors';
import ts from 'typescript';
import tailwindConfig from '../../../tailwind.config';
import { cn } from './cn';
import { KIT_COLORS, KIT_RADII, KIT_SHADOWS, KIT_SIZES } from './scale';
import { KIT_ADDITIONS, KIT_SHEETS, type KitFamily } from './sheets';

const KIT = dirname(fileURLToPath(import.meta.url));
const FAMILIES = Object.keys(KIT_SHEETS) as KitFamily[];

/* ---------- reading the library ---------- */

type Source = { file: string; text: string; tree: ts.SourceFile };

function sources(dir: string): Source[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sources(path);
    if (!/\.tsx?$/.test(entry.name) || /\.test\.tsx?$/.test(entry.name) || entry.name === 'test-support.ts') return [];
    const text = readFileSync(path, 'utf8');
    return [{ file: relative(KIT, path).split(sep).join('/'), text, tree: ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true) }];
  });
}

function walk(node: ts.Node, visit: (node: ts.Node) => void): void {
  visit(node);
  ts.forEachChild(node, (child) => walk(child, visit));
}

/** Every string the code holds, comments and imports left out. */
function strings(tree: ts.SourceFile): string[] {
  const found: string[] = [];
  walk(tree, (node) => {
    if (ts.isStringLiteralLike(node) && !ts.isImportDeclaration(node.parent) && !ts.isExportDeclaration(node.parent)) found.push(node.text);
    if (ts.isTemplateExpression(node)) found.push(node.head.text, ...node.templateSpans.map((span) => span.literal.text));
  });
  return found;
}

/** `kit-hover:bg-x` is `{ variants: ['kit-hover'], utility: 'bg-x' }`; a colon inside brackets does not count. */
function split(token: string): { variants: string[]; utility: string } {
  const parts = token.split(/:(?![^[]*\])/);
  return { variants: parts.slice(0, -1), utility: parts.at(-1)!.replace(/^!/, '') };
}

const PALETTE = Object.keys(palette).filter((name) => !['inherit', 'current', 'transparent'].includes(name));
const APP_COLOURS = Object.keys(tailwindConfig.theme?.extend?.colors ?? {});
const FOREIGN_COLOUR = new RegExp(`^(?:bg|text|fill|stroke|from|via|to|caret|accent|decoration|placeholder)-(?:${[...PALETTE, ...APP_COLOURS].join('|')})(?:[-/]|$)`);
const EDGE = /^-?(?:border|ring|outline|divide)(?:-|$)/;
const NOT_AN_EDGE = /^border-(?:0|none|collapse|separate|spacing-.+)$/;
const GRID = new Set(['0', '0.5', '1', '1.5', '2', '2.5', '3', '4', '5', '6', '8', '12', '16']);
const SPACE = /^-?(?:[pm][xytrblse]?|gap|gap-[xy]|space-[xy])-(px|[\d.]+|\[.+\])$/;

/** What a class of the library may not be, or null. */
function classOffence(token: string): string | null {
  const { variants, utility } = split(token);
  if (EDGE.test(utility) && !NOT_AN_EDGE.test(utility) && !variants.some((variant) => /focus-visible|forced-colors/.test(variant))) return 'an edge around an element';
  if (/^shadow-(?!kit-|none$)/.test(utility)) return 'a shadow of its own';
  if (FOREIGN_COLOUR.test(utility)) return 'a colour from outside the library';
  if (/#[\da-f]{3,8}\b|\b(?:rgba?|hsla?|oklch)\(/i.test(utility)) return 'a colour written by hand';
  if (/^text-(?:xs|sm|base|lg|\d?xl|\[(?:length:)?[\d.]+(?:px|r?em)\])$/.test(utility) && token !== 'kit-coarse:text-base') return 'a text size off the scale';
  const space = SPACE.exec(utility)?.[1];
  if (space && !GRID.has(space) && !/var\(|env\(|calc\(/.test(space)) return 'a space off the grid';
  return null;
}

/** An edge drawn through an inline style. */
function styleOffences(tree: ts.SourceFile): string[] {
  const found: string[] = [];
  walk(tree, (node) => {
    if (ts.isPropertyAssignment(node) && /^['"]?(?:border(?!Radius|Collapse|Spacing)|outline|boxShadow)/.test(node.name.getText())) found.push(node.getText());
  });
  return found;
}

const LIBRARY = sources(KIT);
/** The files that hold classes: the others here only handle their names. */
const PAINTED = LIBRARY.filter(({ file }) => !['cn.ts', 'scale.ts', 'sheets.ts', 'tailwind-preset.ts'].includes(file));

/* ---------- tokens ---------- */

const css = postcss.parse(readFileSync(join(KIT, '..', '..', 'styles', 'kit.css'), 'utf8'));
function tokensOf(selector: string): string[] {
  const names: string[] = [];
  css.walkRules((rule) => { if (rule.selectors.includes(selector)) rule.walkDecls((decl) => { names.push(decl.prop); }); });
  return names;
}

test('the stylesheet only adds tokens of its own', () => {
  css.walkRules((rule) => {
    assert.match(rule.selector, /^(?::root(?:\.light)?|\[data-kit-(?:theme|density)='\w+'\]|,|\s)+$/, 'it paints nothing by itself');
    rule.walkDecls((decl) => { assert.match(decl.prop, /^--kit-/); });
  });
});

test('light and dark, basic and expert, each answer every token the other sets', () => {
  assert.deepEqual(tokensOf("[data-kit-theme='light']").sort(), tokensOf("[data-kit-theme='dark']").sort());
  assert.deepEqual(tokensOf("[data-kit-density='expert']").sort(), tokensOf("[data-kit-density='basic']").sort());
});

test('every token a utility or a component names exists', () => {
  const known = new Set([...tokensOf(':root'), '--kit-fill']);
  const named = [...KIT_COLORS, ...KIT_SIZES, ...KIT_RADII, ...KIT_SHADOWS].map((name) => `--kit-${name}`);
  const read = [css.toString(), ...LIBRARY.flatMap(({ tree }) => strings(tree))].flatMap((text) => [...text.matchAll(/var\((--kit-[\w-]*\w)/g)].map((match) => match[1]!));
  assert.deepEqual([...new Set([...named, ...read])].filter((name) => !known.has(name)), []);
});

test('`cn` tells the library’s text sizes from its colours', () => {
  assert.equal(cn('text-kit-ui text-kit-foreground'), 'text-kit-ui text-kit-foreground');
  assert.equal(cn('text-kit-ui', 'text-kit-small'), 'text-kit-small');
  assert.equal(cn('h-kit-control-height rounded-kit-card shadow-kit-2', 'h-8 rounded-kit-item shadow-kit-3'), 'h-8 rounded-kit-item shadow-kit-3');
});

/* ---------- components ---------- */

test('the rule on classes refuses what it should, and nothing else', () => {
  for (const token of ['border', 'border-kit-primary', 'hover:ring-1', 'outline', 'focus:outline-none', 'divide-y', 'shadow-md', 'shadow-[inset_0_0_0_1px_red]',
    'bg-card', 'text-muted-foreground', 'dark:bg-zinc-900', 'text-white', 'bg-[#fff]', 'text-sm', 'text-[13px]', 'p-7', 'gap-[5px]']) {
    assert.ok(classOffence(token), `${token} passes`);
  }
  for (const token of ['focus-visible:outline', 'focus-visible:outline-kit-ring', 'forced-colors:border', 'border-0', 'border-collapse', 'shadow-kit-2', 'shadow-none',
    'bg-kit-primary/20', 'text-current', 'bg-transparent', 'text-kit-ui', 'kit-coarse:text-base', 'text-left', 'px-4', '-ml-2', 'p-kit-card-padding', 'pb-[env(safe-area-inset-bottom)]']) {
    assert.equal(classOffence(token), null, token);
  }
});

test('flat, on the library’s colours, sizes and grid', () => {
  const offences = PAINTED.flatMap(({ file, tree }) => [
    ...strings(tree).flatMap((text) => text.split(/\s+/)).flatMap((token) => { const why = classOffence(token); return why ? [`${file}: ${token} is ${why}`] : []; }),
    ...styleOffences(tree).map((style) => `${file}: ${style} is an edge or a shadow in a style`),
  ]);
  assert.deepEqual(offences, []);
});

test('every `kit-` class means something to Tailwind', async () => {
  const tokens = [...new Set(PAINTED.flatMap(({ tree }) => strings(tree)).flatMap((text) => text.split(/\s+/)).filter((token) => /(?:^|[:-])kit-/.test(token) && !token.startsWith('--') && !token.startsWith('[')))];
  assert.ok(tokens.length > 10, 'no class found: the reading lost its target');
  const { css: out } = await postcss([tailwindcss({ ...tailwindConfig, content: [{ raw: tokens.join(' '), extension: 'html' }] })]).process('@tailwind utilities;', { from: undefined });
  const plain = out.replaceAll('\\2c ', ',').replace(/\\(.)/g, '$1');
  const exists = (token: string): boolean => {
    for (let at = plain.indexOf(`.${token}`); at >= 0; at = plain.indexOf(`.${token}`, at + 1)) if (!/[\w-]/.test(plain[at + token.length + 1] ?? '')) return true;
    return false;
  };
  assert.deepEqual(tokens.filter((token) => !exists(token)), []);
});

test('nothing comes from the app’s own primitives', () => {
  const offences = LIBRARY.flatMap(({ file, text }) => [...text.matchAll(/from ['"](@\/components\/ui\/[^'"]+|@\/lib\/utils)['"]/g)].map((match) => `${file}: ${match[1]}`));
  assert.deepEqual(offences, []);
});

test('a text field is 16 px under a finger, or iOS zooms the page on it', () => {
  const offences = PAINTED.filter(({ text }) => (
    [...text.matchAll(/<(?:input|textarea)\b[^>]*/g)].some((match) => !/type="(?:checkbox|radio|range|file|hidden)"/.test(match[0])) && !text.includes('kit-coarse:text-base')
  ));
  assert.deepEqual(offences.map(({ file }) => file), []);
});

/* ---------- families ---------- */

const kebab = (sheet: string): string => sheet.replace(/(?<!^)([A-Z])/g, '-$1').toLowerCase();

test('the 64 sheets each belong to one family', () => {
  const all = FAMILIES.flatMap((family) => [...KIT_SHEETS[family]]);
  assert.equal(all.length, 64);
  assert.equal(new Set(all).size, 64);
});

test('the README gives the same sheets to the same families', () => {
  const readme = readFileSync(join(KIT, 'README.md'), 'utf8');
  for (const family of FAMILIES) {
    const row = readme.split('\n').find((line) => line.startsWith(`| \`${family}/\` |`));
    assert.ok(row, `no row for ${family}`);
    assert.deepEqual([...row.split('|')[3]!.matchAll(/\w+/g)].map((match) => match[0]).sort(), [...KIT_SHEETS[family]].sort(), family);
  }
});

test('the components added since have a name of their own and a row in the README', () => {
  const readme = readFileSync(join(KIT, 'README.md'), 'utf8');
  const known = new Set<string>(FAMILIES.flatMap((family) => [...KIT_SHEETS[family]]));
  for (const [family, added] of Object.entries(KIT_ADDITIONS)) {
    for (const name of added) { assert.ok(!known.has(name), `${name} exists already`); known.add(name); }
    const row = readme.split('\n').find((line) => line.startsWith(`| \`${family}/\` |`));
    assert.ok(row, `no row for ${family}`);
    assert.deepEqual([...row.split('|')[3]!.matchAll(/\w+/g)].map((match) => match[0]).sort(), [...added].sort(), family);
  }
});

test('a component is in its family, under its name, exported and tested', () => {
  for (const [family, list] of Object.entries({ ...KIT_SHEETS, ...KIT_ADDITIONS })) {
    const dir = join(KIT, family);
    const index = readFileSync(join(dir, 'index.ts'), 'utf8');
    const stems = readdirSync(dir).filter((name) => name.endsWith('.tsx') && !name.includes('.test.')).map((name) => basename(name, '.tsx'));
    const sheets = new Map<string, string>(list.map((sheet) => [kebab(sheet), sheet]));
    for (const stem of stems) {
      const sheet = sheets.get(stem);
      if (!sheet) {
        assert.ok([...sheets.keys()].some((name) => stem.startsWith(`${name}-`) && stems.includes(name)), `${family}/${stem}.tsx is neither a sheet of ${family} nor a part of one`);
        continue;
      }
      assert.match(readFileSync(join(dir, `${stem}.tsx`), 'utf8'), new RegExp(`export (?:function|const) ${sheet}\\b`), `${family}/${stem}.tsx does not export ${sheet}`);
      assert.ok([`${stem}.test.ts`, `${stem}.test.tsx`].some((name) => existsSync(join(dir, name))), `${family}/${stem} has no test`);
      assert.ok(index.includes(`'./${stem}'`), `${family}/index.ts does not export ${stem}`);
    }
  }
});
