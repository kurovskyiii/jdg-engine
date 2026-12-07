const MONTH_START = 5;
const MONTH_LENGTH = 7;
const YEAR_LENGTH = 4;

// Why: a sheet shows a month as a date of its first day, so the locale formats it.
export const firstDayOf = (month: string): Date =>
  new Date(
    Number(month.slice(0, YEAR_LENGTH)),
    Number(month.slice(MONTH_START, MONTH_LENGTH)) - 1,
    1,
  );
