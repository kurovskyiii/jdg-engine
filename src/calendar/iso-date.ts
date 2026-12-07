import { monthNumber } from './month-names.ts';
import { padTwo } from './pad-two.ts';

const FIRST_YEAR = 2000;
const LAST_YEAR = 2100;
const MONTHS_IN_YEAR = 12;
const LONGEST_MONTH = 31;

export const DatePattern = {
  dayMonthYear: /(?<d>\d\d)[.\-/](?<m>\d\d)[.\-/](?<y>20\d\d)/,
  dayMonthWordYear: /(?<d>\d{1,2})\s(?<mn>[A-Za-zĄĆĘŁŃÓŚŹŻąćęłńóśźżА-Яа-яІіЇїЄє]+)\s(?<y>20\d\d)/,
  delivered: /Data dor[eę]czenia:? (?<y>20\d\d)-(?<m>\d\d)-(?<d>\d\d)/,
  filledIn: /Data wype[lł]nienia \(dd\/mm\/rrrr\) (?<d>\d\d)\/(?<m>\d\d)\/(?<y>20\d\d)/,
  yearMonthDay: /(?<y>20\d\d)-(?<m>\d\d)-(?<d>\d\d)/,
} as const;

export function isoDate(year: number, month: number, day: number): string | undefined {
  const isValid =
    year > FIRST_YEAR &&
    year < LAST_YEAR &&
    month >= 1 &&
    month <= MONTHS_IN_YEAR &&
    day >= 1 &&
    day <= LONGEST_MONTH;
  return isValid ? `${year}-${padTwo(month)}-${padTwo(day)}` : undefined;
}

function monthOfGroups(groups: Readonly<Record<string, string | undefined>>): number {
  if (groups.m !== undefined) {
    return Number(groups.m);
  }
  return groups.mn === undefined ? Number.NaN : (monthNumber(groups.mn) ?? Number.NaN);
}

export function findDate(text: string, patterns: readonly RegExp[]): string | undefined {
  for (const pattern of patterns) {
    const groups = pattern.exec(text)?.groups;
    const date = groups && isoDate(Number(groups.y), monthOfGroups(groups), Number(groups.d ?? 1));
    if (date) {
      return date;
    }
  }
  return undefined;
}
