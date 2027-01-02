import { nextMonth, yearOf } from './month.ts';
import { padTwo } from './pad-two.ts';

// Why: a deadline is the last good day, counted from the month or the year a document is for.
export type Deadline =
  | {
      readonly day: string;
      readonly monthsLater: number;
    }
  | {
      readonly monthDay: string;
    };

// Why: an owner without staff declares and pays a month by the 20th of the next one, so that is the
// day the papers of a month are complete.
export const MONTH_CLOSES: Deadline = {
  day: '20',
  monthsLater: 1,
};

export function deadlineOf(period: string, deadline: Deadline): string {
  if ('monthDay' in deadline) {
    return `${Number(yearOf(period)) + 1}-${deadline.monthDay}`;
  }
  let month = period;
  for (let later = 0; later < deadline.monthsLater; later += 1) {
    month = nextMonth(month);
  }
  return `${month}-${deadline.day}`;
}

const DAY_MS = 86_400_000;

export function addDays(date: string, days: number): string {
  const day = new Date(Date.parse(date) + days * DAY_MS);
  return `${day.getUTCFullYear()}-${padTwo(day.getUTCMonth() + 1)}-${padTwo(day.getUTCDate())}`;
}

export const daysBetween = (from: string, to: string): number =>
  (Date.parse(to) - Date.parse(from)) / DAY_MS;
