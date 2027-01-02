import { checkIsMonth } from '../calendar/month.ts';
import { monthNumber } from '../calendar/month-names.ts';
import { padTwo } from '../calendar/pad-two.ts';
import { fileNamePart } from '../text/file-name-part.ts';
import { parseMoney, roundToCents } from '../text/parse-money.ts';
import type { Report } from './owner-table.ts';
import type { Wait } from './rules.ts';
import { Every } from './rules.ts';

const SHORTEST_WORD = 3;
const LONGEST_MONTH = 31;
const SHORTEST_MONTH = 28;
const PERCENT = 100;
const EXPECTED = /^every (?:(month)(?: by (\d{1,2}))?|year by (\d{1,2}) (\p{L}+))(, ?optional)?$/iu;
const AMOUNT = /^-?[\d ,.]*\d ?%?$/;

export const MONTHLY_CHOICES: readonly string[] = [
  'Every month',
  'Every month, optional',
  'Every month by 20',
];
export const YEARLY_CHOICES: readonly string[] = [
  'Every year by 1 April',
  'Every year by 1 April, optional',
];

export const listOf = (cell: string, separator: string): string[] =>
  cell
    .split(separator)
    .map((word) => word.trim())
    .filter((word) => word !== '');

export function wordsOf(cell: string, report: Report): string[] {
  const words = listOf(cell, ',');
  for (const word of words.filter(({ length }) => length < SHORTEST_WORD)) {
    report(`"${word}" is too short to recognise anything by`);
  }
  return words;
}

export function checkIsName(column: string, cell: string, report: Report): void {
  if (cell === '' || fileNamePart(cell).replaceAll('_', '-') !== cell) {
    report(`${column} is one short name for files, such as Blue-Door`);
  }
}

const checkIsDay = (day: string | undefined, last: number): boolean =>
  Number(day) >= 1 && Number(day) <= last;

export function readExpected(
  expected: string,
  report: Report,
): Pick<Wait, 'deadline' | 'every' | 'isOptional'> | undefined {
  if (expected === '') {
    return undefined;
  }
  const [, monthly, monthDay, day, monthName = '', optional] = EXPECTED.exec(expected) ?? [];
  const isOptional = optional !== undefined;
  if (monthly !== undefined && (monthDay === undefined || checkIsDay(monthDay, SHORTEST_MONTH))) {
    return {
      deadline: {
        day: monthDay === undefined ? '20' : padTwo(Number(monthDay)),
        monthsLater: monthDay === undefined ? 1 : 0,
      },
      every: Every.Month,
      isOptional,
    };
  }
  const month = monthNumber(monthName);
  if (month !== undefined && checkIsDay(day, LONGEST_MONTH)) {
    return {
      deadline: {
        monthDay: `${padTwo(month)}-${padTwo(Number(day))}`,
      },
      every: Every.Year,
      isOptional,
    };
  }
  report('Expected is chosen from the list; the day and the month may be others');
  return undefined;
}

export interface Difference {
  readonly amount: number;
  readonly isShare: boolean;
}

// Why: a share is taken from the sum it is a share of.
export const valueFor = (
  { amount, isShare }: Difference,
  debt: {
    readonly amount: number | undefined;
  },
): number => roundToCents(isShare ? amount * (debt.amount ?? 0) : amount);

export function readDifference(column: string, cell: string, report: Report): Difference {
  const isShare = cell.endsWith('%');
  const amount = AMOUNT.test(cell) ? parseMoney(cell.replace('%', '')) : undefined;
  if (!amount) {
    report(`${column} is a sum such as 20.00 or a share such as 11%`);
  }
  return {
    amount: (amount ?? 0) / (isShare ? PERCENT : 1),
    isShare,
  };
}

export function readMonth(column: string, cell: string, report: Report): string {
  if (!checkIsMonth(cell)) {
    report(`${column} is a month such as 2026-08`);
  }
  return cell;
}
