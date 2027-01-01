import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.TIMON_HOME = mkdtempSync(join(tmpdir(), 'timon-taught-'));
const { TeachBody, cronOf, describeStep, looksSecret, renderTaughtSkill, secretStep, skillIdFor } = await import('./taught-skill.js');
const { parseSkillFrontmatter } = await import('../skills.js');

const base = { name: 'Pay the rent', start_url: 'https://bank.example/', agent: 'scout', steps: [{ kind: 'navigate', url: 'https://bank.example/' }] };

test('the skill id is a bounded lower-case slug under the chrome- prefix', () => {
  assert.equal(skillIdFor('Télécharger ma facture !'), 'chrome-telecharger-ma-facture'); // french-ok: accents are what the test is about
  assert.equal(skillIdFor('  '), 'chrome-journey');
  assert.equal(skillIdFor('A', '-2'), 'chrome-a-2');
  assert.ok(skillIdFor('x'.repeat(200)).length <= 'chrome-'.length + 48);
});

test('a name cut right after a word leaves no trailing hyphen, nor a double one before a suffix', () => {
  const word = 'x'.repeat(47); // the separator is the 48th character
  assert.equal(skillIdFor(`${word} tail`), `chrome-${word}`);
  assert.equal(skillIdFor(`${word} tail`, '-2'), `chrome-${word}-2`);
  assert.equal(skillIdFor(`${word} tail`, '-3'), `chrome-${word}-3`);
});

test('the rendered skill carries standard frontmatter and declares no tools to pre-authorise', () => {
  const parsed = TeachBody.parse({ ...base, description: 'Line one\nline two' });
  const text = renderTaughtSkill('chrome-pay-the-rent', parsed);
  assert.match(text, /^---\nname: chrome-pay-the-rent\ndescription: "Line one line two"\n---\n/);
  assert.deepEqual(parseSkillFrontmatter(text), {}, 'no allowed-tools: an extension token never widens what an agent may do');
});

test('a step reads as a sentence, a label wins, a variable is never replaced by a value', () => {
  assert.equal(describeStep({ kind: 'key', key: 'Enter' }), 'Press Enter');
  assert.equal(describeStep({ kind: 'scroll', direction: 'up' }), 'Scroll up');
  assert.equal(describeStep({ kind: 'click', target: { name: 'Pay' }, label: 'Confirm the payment' }), 'Confirm the payment');
  assert.equal(describeStep({ kind: 'type', target: { name: 'Pass' }, variable: 'secret' }), 'Type the value of {{secret}} into “Pass”');
});

test('a typed step needs exactly one of a value and a variable, and a used variable must be declared', () => {
  const t = (step: unknown, variables?: unknown) => TeachBody.safeParse({ ...base, steps: [step], variables }).success;
  assert.equal(t({ kind: 'type', target: {}, value: 'a' }), true);
  assert.equal(t({ kind: 'type', target: {} }), false);
  assert.equal(t({ kind: 'type', target: {}, variable: 'pw' }), false);
  assert.equal(t({ kind: 'type', target: {}, variable: 'pw' }, [{ name: 'pw' }]), true);
  assert.equal(t({ kind: 'type', target: {}, variable: 'Bad Name' }, [{ name: 'Bad Name' }]), false);
});

test('card-like literals are secrets', () => {
  assert.equal(looksSecret('4242 4242 4242 4242'), true);
  assert.equal(looksSecret('4242-4242-4242-4242'), true);
  assert.equal(looksSecret('2025'), false);
  assert.equal(secretStep([{ kind: 'key', key: 'a' }, { kind: 'type', target: {}, value: '4242424242424242' }]), 1);
});

test('a routine becomes a five-field cron', () => {
  assert.equal(cronOf({ every: 'day', at: '07:05' }), '5 7 * * *');
  assert.equal(cronOf({ every: 'weekday', at: '18:00' }), '0 18 * * 1-5');
  assert.equal(cronOf({ every: 'week', at: '09:00' }, new Date(2026, 10, 28)), '0 9 * * 6');
});

test('a weekly routine runs on the day it is in its own time zone', () => {
  const now = new Date('2026-10-13T02:00:00Z'); // still Monday in Los Angeles, already Tuesday in Tokyo
  assert.equal(cronOf({ every: 'week', at: '09:00', tz: 'America/Los_Angeles' }, now), '0 9 * * 1');
  assert.equal(cronOf({ every: 'week', at: '09:00', tz: 'Asia/Tokyo' }, now), '0 9 * * 2');
});

test('an unknown time zone falls back to the day of this machine instead of throwing', () => {
  const now = new Date('2026-10-13T02:00:00Z');
  assert.equal(cronOf({ every: 'week', at: '09:00', tz: 'Not/AZone' }, now), `0 9 * * ${now.getDay()}`);
  assert.equal(cronOf({ every: 'week', at: '09:00', tz: '' }, now), `0 9 * * ${now.getDay()}`);
});
