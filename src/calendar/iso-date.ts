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
  filledIn: /Data (?:wype[lł]nienia|nadania) \(dd\/mm\/rrrr\) (?<d>\d\d)\/(?<m>\d\d)\/(?<y>20\d\d)/,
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

const DATE_FORMATS: readonly string[] = [
  String.raw`(?<y>20\d\d)[-.](?<m>\d\d)[-.](?<d>\d\d)`,
  String.raw`(?<d>\d{1,2})[.\-/](?<m>\d{1,2})[.\-/](?<y>20\d\d)`,
  String.raw`(?<d>\d{1,2})\.? (?<mn>\p{L}+)\.?,? (?<y>20\d\d)`,
  String.raw`(?<mn>\p{L}{3,9})\.? (?<d>\d{1,2})(?:st|nd|rd|th)?,? (?<y>20\d\d)`,
  String.raw`(?<m>\d{1,2})\/(?<d>\d{1,2})\/(?<y>20\d\d)`,
];

// Why: an office or a program writes the date after a label its own way ("2027-01-05", "5.01.2027",
// "5 stycznia 2027", "January 5, 2027"), so the label tells which date it is and any of the forms may
// follow it; the American order of digits comes last, for a day past the 12th.
export const datesAfter = (label: string, flags = 'iu'): RegExp[] =>
  DATE_FORMATS.map((format) => new RegExp(label + format, flags));

const allMatches = (text: string, { source, flags }: RegExp): RegExpMatchArray[] => [
  ...text.matchAll(new RegExp(source, flags.includes('g') ? flags : `${flags}g`)),
];

export const findDates = (text: string, patterns: readonly RegExp[]): string[] =>
  patterns.flatMap((pattern) =>
    allMatches(text, pattern).flatMap(
      ({ groups = {} }) =>
        isoDate(Number(groups.y), monthOfGroups(groups), Number(groups.d ?? 1)) ?? [],
    ),
  );

export const findDate = (text: string, patterns: readonly RegExp[]): string | undefined =>
  findDates(text, patterns)[0];
