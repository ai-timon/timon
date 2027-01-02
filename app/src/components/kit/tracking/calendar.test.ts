import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement as h, useState } from 'react';
import { mount } from '../test-support';
import type { CalendarPeriod, CalendarProps } from './calendar';

// Loaded once jsdom is there: the calendar brings React DOM's own checks with it.
async function open(start: CalendarPeriod | null, props: Partial<CalendarProps> = {}) {
  const { Calendar } = await import('./calendar');
  const seen: string[] = [];
  const months: string[] = [];
  let set: (value: CalendarPeriod | null) => void = () => {};
  function Host() {
    const [value, change] = useState(start);
    set = change;
    return h(Calendar, {
      'aria-label': 'Search by date', max: '2026-12-31', onMonthChange: (month) => { months.push(month); }, ...props, value,
      onValueChange: (next) => { seen.push(`${next.from}/${next.to}`); change(next); },
    });
  }
  const page = await mount(h(Host));
  const day = (date: string) => page.get<HTMLButtonElement>(`[data-day="${date}"] button`);
  return { page, seen, months, day, set: (value: CalendarPeriod | null) => set(value) };
}

test('one click is a day, two are a period in either order, a third starts again', async () => {
  const { page, seen, day } = await open(null);
  await page.click(day('2026-12-26'));
  await page.click(day('2026-12-24'));
  assert.equal(page.document.querySelectorAll('[aria-selected="true"]').length, 3);
  await page.click(day('2026-12-29'));
  await page.click(day('2026-12-29'));
  await page.click(day('2026-12-31'));
  assert.deepEqual(seen, ['2026-12-26/2026-12-26', '2026-12-24/2026-12-26', '2026-12-29/2026-12-29', '2026-12-29/2026-12-29', '2026-12-29/2026-12-31']);
  await page.unmount();
});

test('an active day carries a dot and says so, a picked one too', async () => {
  const { page, day } = await open({ from: '2026-12-24', to: '2026-12-24' }, { activeDays: ['2026-12-24', '2026-12-26'], activeLabel: 'has missions' });
  assert.equal(day('2026-12-24').getAttribute('aria-label'), 'Thursday, December 24, 2026, has missions, selected');
  assert.equal(day('2026-12-26').getAttribute('aria-label'), 'Saturday, December 26, 2026, has missions');
  assert.equal(day('2026-12-25').getAttribute('aria-label'), 'Friday, December 25, 2026');
  assert.equal(page.document.querySelectorAll('[data-dot]').length, 2);
  assert.equal(page.get('[role="grid"]').getAttribute('aria-label'), 'December 2026');
  await page.unmount();
});

test('it tells each month it shows, and stops at the last day', async () => {
  const { page, months, seen, day } = await open(null, { max: '2026-12-20' });
  const next = page.get('[aria-label="Next month"]');
  await page.click(next);
  assert.equal(next.getAttribute('aria-disabled'), 'true');
  assert.ok(day('2026-12-21').disabled);
  await page.click(day('2026-12-21'));
  assert.deepEqual(seen, []);
  await page.click(page.get('[aria-label="Previous month"]'));
  assert.equal(page.get('[role="status"]').textContent, 'November 2026');
  assert.deepEqual(months, ['2026-12', '2026-11']);
  await page.unmount();
});

test('a period may cross months, and one set from outside comes into view', async () => {
  const { act } = await import('react');
  const { page, months, seen, day, set } = await open(null);
  await page.click(day('2026-12-03'));
  await page.click(page.get('[aria-label="Previous month"]'));
  await page.click(day('2026-11-28'));
  assert.deepEqual(seen.at(-1), '2026-11-28/2026-12-03');
  assert.equal(months.at(-1), '2026-11', 'the month does not jump under the pointer');
  await act(async () => { set({ from: '2026-09-01', to: '2026-09-30' }); });
  assert.equal(months.at(-1), '2026-09');
  await act(async () => { set(null); });
  assert.equal(months.at(-1), '2026-09');
  await page.unmount();
});

test('the arrows walk the days, past the edge of the month', async () => {
  const { act } = await import('react');
  const { page, months, seen, day } = await open({ from: '2026-12-02', to: '2026-12-02' });
  // The day, not the element: a failed comparison of two elements prints the whole DOM, without end.
  const focused = () => page.document.activeElement?.closest('[data-day]')?.getAttribute('data-day');
  assert.equal(page.document.querySelectorAll('[role="gridcell"] button[tabindex="0"]').length, 1);
  await act(async () => { day('2026-12-02').focus(); });
  await page.key('ArrowRight');
  assert.equal(focused(), '2026-12-03');
  await page.key('ArrowUp');
  assert.equal(months.at(-1), '2026-11');
  assert.equal(focused(), '2026-11-26');
  assert.deepEqual(seen, []);
  await page.unmount();
});
