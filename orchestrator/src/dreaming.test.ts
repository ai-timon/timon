/**
 * The dream window is read on the local clock, so "already ran today" must be
 * too: with the UTC day, a window crossing UTC midnight ran the pass twice.
 * And only a section that is one (parenthesised) hint is an unfilled template.
 */
import './test-home.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as settle } from 'node:timers/promises';

process.env.TZ = 'Etc/GMT+8'; // UTC-8 all year: UTC midnight is 16:00 local
process.env.TIMON_DREAM_ENABLED = '1';
process.env.TIMON_DREAM_HOUR = '15';
process.env.TIMON_DREAM_WINDOW_H = '3';
process.env.TIMON_DREAM_OPP_MAX = '0'; // no model call
process.env.TIMON_DREAM_SPACING_MS = '0';

const { dbApi } = await import('./db.js');
const { localDay } = await import('./log-file.js');
const { readDreamInstructionsRaw, realSection, startDreamer } = await import('./dreaming.js');

test('dreaming runs once per local day when its window crosses UTC midnight', async (t) => {
  const start = new Date('2026-03-10T23:00:00Z');
  assert.equal(start.getHours(), 15, 'the test time zone is applied');
  t.mock.timers.enable({ apis: ['setInterval', 'Date'], now: start });
  const passes = t.mock.method(dbApi, 'listProjectRows', () => []);
  const stop = startDreamer();
  t.after(stop);

  const halfHours = async (count: number) => {
    for (let i = 0; i < count; i++) {
      t.mock.timers.tick(30 * 60_000);
      await settle();
    }
  };
  await halfHours(6); // 15:30 to 18:00 local, across 00:00 UTC
  assert.equal(passes.mock.callCount(), 1);
  await halfHours(48); // the next local day
  assert.equal(passes.mock.callCount(), 2);
});

test('the day key follows the local calendar, not the UTC one', () => {
  const evening = new Date('2026-03-05T02:00:00Z'); // 18:00 the day before, local
  assert.equal(evening.toISOString().slice(0, 10), '2026-03-05');
  assert.equal(localDay(evening), '2026-03-04');
});

test('a section left empty or as one parenthesised hint is ignored', () => {
  for (const placeholder of [
    '', '  \n ', '<!-- note -->', '(to fill in)', '\n(add notes here)\n',
    '(directives (both phases) - e.g. "this month")', '(a hint wrapped\nover two lines)',
  ]) {
    assert.equal(realSection(placeholder), '', JSON.stringify(placeholder));
  }
});

test('every section of the shipped template is ignored', () => {
  const sections = readDreamInstructionsRaw().replace(/<!--[\s\S]*?-->/g, '').split(/^##\s+.*$/m).slice(1);
  assert.equal(sections.length, 3);
  for (const section of sections) assert.equal(realSection(section), '', section);
});

test('real directives that start and end with a parenthesis are kept', () => {
  for (const content of [
    '(Note) First rule\nSecond rule (see docs)',
    '(Note)\n\nDo X\n\nFollow Y (v2)',
    '(foo) and (bar)',
    '(a) (b)',
    'Plain directive',
  ]) {
    assert.equal(realSection(`\n${content}\n`), content);
  }
});
