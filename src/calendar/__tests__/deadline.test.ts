import { describe, expect, it } from 'bun:test';

import { addDays, daysBetween, deadlineOf, MONTH_CLOSES } from '../deadline.ts';

describe('a deadline', () => {
  it('is counted from the month or the year a document is for', () => {
    expect(deadlineOf('2026-12', MONTH_CLOSES)).toBe('2027-01-20');
    expect(
      deadlineOf('2026-12', {
        day: '05',
        monthsLater: 0,
      }),
    ).toBe('2026-12-05');
    expect(
      deadlineOf('2026', {
        monthDay: '04-30',
      }),
    ).toBe('2027-04-30');
  });

  it('moves over the end of a month', () => {
    expect(addDays('2026-12-29', 5)).toBe('2027-01-03');
    expect(daysBetween('2026-12-29', '2027-01-03')).toBe(5);
  });
});
