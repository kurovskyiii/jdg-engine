import { describe, expect, it } from 'bun:test';

import { DatePattern, findDate, isoDate } from '../iso-date.ts';
import { monthOf, monthRange, nextMonth, previousMonth, yearOf } from '../month.ts';
import { checkIsPolishMonthName, monthNumber, yearMonth } from '../month-names.ts';

describe('months', () => {
  it('step across a year end both ways', () => {
    expect(previousMonth('2026-01-15')).toBe('2025-12');
    expect(nextMonth('2025-12')).toBe('2026-01');
    expect(monthRange('2025-11', '2026-02')).toEqual([
      '2025-11',
      '2025-12',
      '2026-01',
      '2026-02',
    ]);
    expect(monthOf('2026-03-04')).toBe('2026-03');
    expect(yearOf('2026-03')).toBe('2026');
  });

  it('know their names in Polish, Ukrainian and English', () => {
    expect(monthNumber('Września')).toBe(9);
    expect(monthNumber('листопада')).toBe(11);
    expect(yearMonth('2026', 'February')).toBe('2026-02');
    expect(checkIsPolishMonthName('Grudzień')).toBe(true);
    expect(checkIsPolishMonthName('grudnia')).toBe(false);
  });
});

describe('dates', () => {
  it('are written only for a real calendar day', () => {
    expect(isoDate(2026, 2, 3)).toBe('2026-02-03');
    expect(isoDate(2026, 13, 1)).toBeUndefined();
  });

  it('come from the first pattern that yields a valid one', () => {
    expect(
      findDate('on 31.13.2026 or 5 października 2026', [
        DatePattern.dayMonthYear,
        DatePattern.dayMonthWordYear,
      ]),
    ).toBe('2026-10-05');
    expect(
      findDate('2026-07', [
        /(?<y>20\d\d)-(?<m>\d\d)/,
      ]),
    ).toBe('2026-07-01');
    expect(
      findDate('7 Smarch 2026', [
        DatePattern.dayMonthWordYear,
      ]),
    ).toBeUndefined();
    expect(
      findDate('2026', [
        /(?<y>20\d\d)/,
      ]),
    ).toBeUndefined();
  });
});
