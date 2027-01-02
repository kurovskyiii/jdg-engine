import { padTwo } from './pad-two.ts';

const MONTHS_IN_YEAR = 12;
const YEAR_LENGTH = 4;
const MONTH_LENGTH = 7;
const MONTH_START = 5;

const MONTH = /^20\d\d-(?:0[1-9]|1[0-2])$/;
const YEAR = /^20\d\d$/;

export const checkIsMonth = (period: string): boolean => MONTH.test(period);

export const checkIsYear = (period: string): boolean => YEAR.test(period);

export const monthOf = (date: string): string => date.slice(0, MONTH_LENGTH);

export const yearOf = (dateOrMonth: string): string => dateOrMonth.slice(0, YEAR_LENGTH);

function shiftMonth(month: string, by: number): string {
  const index =
    Number(yearOf(month)) * MONTHS_IN_YEAR +
    Number(month.slice(MONTH_START, MONTH_LENGTH)) -
    1 +
    by;
  return `${Math.floor(index / MONTHS_IN_YEAR)}-${padTwo((index % MONTHS_IN_YEAR) + 1)}`;
}

export const previousMonth = (dateOrMonth: string): string => shiftMonth(monthOf(dateOrMonth), -1);

export const nextMonth = (month: string): string => shiftMonth(month, 1);

export function monthRange(from: string, to: string): string[] {
  const months: string[] = [];
  for (let month = from; month <= to; month = nextMonth(month)) {
    months.push(month);
  }
  return months;
}
