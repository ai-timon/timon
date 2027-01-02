/** The dates of the missions list follow the language of the screen, not a pattern of ours. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Locale } from './i18n';
import { dayLabel, periodLabel, runLabel, timeLabel } from './mission-dates';

const NOW = new Date(2027, 0, 8, 15, 30).getTime();
const at = (year: number, month: number, day: number, hour = 9, minute = 5): number => new Date(year, month - 1, day, hour, minute).getTime();
/** ICU's releases trade one kind of space for another: the words are what matters. */
const plain = (text: string): string => text.replace(/[\u00a0\u2009\u202f]/g, ' ');

const EXPECTED: [Locale, { today: string; yesterday: string; day: string; otherYear: string; time: string; date: string; run: string; range: string }][] = [
  ['fr', { today: 'Aujourd’hui', yesterday: 'Hier', day: 'mar. 5 janv.', otherYear: 'jeu. 31 déc. 2026', time: '09:05', date: '5 janv.', run: '5 janv., 09:05', range: '3–5 janv.' }], // french-ok: the French dates are the case under test
  ['en', { today: 'Today', yesterday: 'Yesterday', day: 'Tue, Jan 5', otherYear: 'Thu, Dec 31, 2026', time: '09:05 AM', date: 'Jan 5', run: 'Jan 5, 09:05 AM', range: 'Jan 3 – 5' }],
  ['ja', { today: '今日', yesterday: '昨日', day: '1月5日(火)', otherYear: '2026年12月31日(木)', time: '09:05', date: '1月5日', run: '1月5日 09:05', range: '01/03～01/05' }],
];

for (const [locale, expected] of EXPECTED) {
  test(`${locale}: headings, hours, runs and periods`, () => {
    assert.equal(plain(dayLabel('2027-01-08', NOW, locale)).replace("'", '’'), expected.today);
    assert.equal(plain(dayLabel('2027-01-07', NOW, locale)), expected.yesterday);
    assert.equal(plain(dayLabel('2027-01-05', NOW, locale)), expected.day);
    assert.equal(plain(dayLabel('2026-12-31', NOW, locale)), expected.otherYear, 'another year is written');
    assert.equal(plain(timeLabel(at(2027, 1, 8), true, NOW, locale)), expected.time);
    assert.equal(plain(timeLabel(at(2027, 1, 5), false, NOW, locale)), expected.time, 'the heading has the day');
    assert.equal(plain(timeLabel(at(2027, 1, 5), true, NOW, locale)), expected.date);
    assert.equal(plain(runLabel(at(2027, 1, 8), NOW, locale)), expected.time);
    assert.equal(plain(runLabel(at(2027, 1, 5), NOW, locale)), expected.run);
    assert.equal(plain(periodLabel({ from: '2027-01-05', to: '2027-01-05' }, NOW, locale)), expected.date);
    assert.equal(plain(periodLabel({ from: '2027-01-03', to: '2027-01-05' }, NOW, locale)), expected.range);
  });
}
