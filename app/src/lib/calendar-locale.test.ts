import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { calendarLocale } from './calendar-locale';

test('every language of the interface has its calendar', () => {
  const tags = readdirSync(fileURLToPath(new URL('../locales', import.meta.url)), { withFileTypes: true }).filter((entry) => entry.isDirectory() && !entry.name.startsWith('.')).map((entry) => entry.name);
  assert.ok(tags.includes('zh-CN'));
  assert.deepEqual(tags.filter((tag) => tag !== 'en' && calendarLocale(tag).code === 'en-US'), []);
});

test('a variant takes the calendar of its language, an unknown one English', () => {
  assert.equal(calendarLocale('pt-PT').code, 'pt');
  assert.equal(calendarLocale('xx').code, 'en-US');
});
