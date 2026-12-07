import { padTwo } from './pad-two.ts';

const MONTH_NUMBERS: ReadonlyMap<string, number> = new Map(
  [
    [
      'styczeń',
      'stycznia',
      'січня',
      'january',
    ],
    [
      'luty',
      'lutego',
      'лютого',
      'february',
    ],
    [
      'marzec',
      'marca',
      'березня',
      'march',
    ],
    [
      'kwiecień',
      'kwietnia',
      'квітня',
      'april',
    ],
    [
      'maj',
      'maja',
      'травня',
      'may',
    ],
    [
      'czerwiec',
      'czerwca',
      'червня',
      'june',
    ],
    [
      'lipiec',
      'lipca',
      'липня',
      'july',
    ],
    [
      'sierpień',
      'sierpnia',
      'серпня',
      'august',
    ],
    [
      'wrzesień',
      'września',
      'вересня',
      'september',
    ],
    [
      'październik',
      'października',
      'жовтня',
      'october',
    ],
    [
      'listopad',
      'listopada',
      'листопада',
      'november',
    ],
    [
      'grudzień',
      'grudnia',
      'грудня',
      'december',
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
