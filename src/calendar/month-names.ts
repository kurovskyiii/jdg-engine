import { padTwo } from './pad-two.ts';

const MONTH_NUMBERS: ReadonlyMap<string, number> = new Map(
  [
    [
      'styczeń',
      'stycznia',
      'січня',
      'january',
      'jan',
      'januar',
    ],
    [
      'luty',
      'lutego',
      'лютого',
      'february',
      'feb',
      'februar',
    ],
    [
      'marzec',
      'marca',
      'березня',
      'march',
      'mar',
      'märz',
    ],
    [
      'kwiecień',
      'kwietnia',
      'квітня',
      'april',
      'apr',
    ],
    [
      'maj',
      'maja',
      'травня',
      'may',
      'mai',
    ],
    [
      'czerwiec',
      'czerwca',
      'червня',
      'june',
      'jun',
      'juni',
    ],
    [
      'lipiec',
      'lipca',
      'липня',
      'july',
      'jul',
      'juli',
    ],
    [
      'sierpień',
      'sierpnia',
      'серпня',
      'august',
      'aug',
    ],
    [
      'wrzesień',
      'września',
      'вересня',
      'september',
      'sep',
      'sept',
    ],
    [
      'październik',
      'października',
      'жовтня',
      'october',
      'oct',
      'oktober',
    ],
    [
      'listopad',
      'listopada',
      'листопада',
      'november',
      'nov',
    ],
    [
      'grudzień',
      'grudnia',
      'грудня',
      'december',
      'dec',
      'dezember',
    ],
  ].flatMap((names, index) =>
    names.map(
      (
        name,
      ): [
        string,
        number,
      ] => [
        name,
        index + 1,
      ],
    ),
  ),
);

const POLISH_MONTH_NAMES =
  /^(?:styczeń|luty|marzec|kwiecień|maj|czerwiec|lipiec|sierpień|wrzesień|październik|listopad|grudzień)$/;

export const monthNumber = (name: string): number | undefined =>
  MONTH_NUMBERS.get(name.toLowerCase());

export const yearMonth = (year: string, monthName: string): string =>
  `${year}-${padTwo(monthNumber(monthName) ?? 0)}`;

export const checkIsPolishMonthName = (word: string): boolean =>
  POLISH_MONTH_NAMES.test(word.toLowerCase());
