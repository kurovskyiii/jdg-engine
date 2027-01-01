import type { IndexRow } from '../archive/index-row.ts';
import { monthOf, nextMonth } from '../calendar/month.ts';
import { baseTypeOf, DocType } from '../documents/doc-type.ts';
import type { MonthlyWait } from '../settings/rules.ts';
import { Status } from './status.ts';

// Why: a month is checked on the 21st of the next one, so a document without a day of its own may
// come until then.
const LAST_DAY = '20';

export interface Awaited {
  readonly isOptional: boolean;
  readonly label: string;
  readonly status: Status;
  readonly type: string;
}

const checkIsInvoice = ({ type }: Pick<MonthlyWait, 'type'>): boolean => type === DocType.Invoice;

const papersOf = (awaited: readonly MonthlyWait[]): MonthlyWait[] =>
  awaited.filter((wait) => !checkIsInvoice(wait));

export const paperTypes = (awaited: readonly MonthlyWait[]): string[] =>
  papersOf(awaited).map(({ type }) => type);

// Why: what the owner waits for every month is waited for from the first month it came, since the
// months before it knew no such document.
export function findAwaited(
  awaited: readonly MonthlyWait[],
  rows: readonly IndexRow[],
  {
    month,
    today,
  }: {
    readonly month: string;
    readonly today: string;
  },
): readonly Awaited[] {
  return awaited.flatMap(({ day, isOptional, party, type }) => {
    const months = rows
      .filter((row) => row.party === party && baseTypeOf(row.docType) === type)
      .map(({ date }) => monthOf(date))
      .sort();
    const [first = monthOf(today)] = months;
    if (month < first) {
      return [];
    }
    const due = day === undefined ? `${nextMonth(month)}-${LAST_DAY}` : `${month}-${day}`;
    const missing = today <= due ? Status.Pending : Status.Bad;
    return [
      {
        isOptional,
        label: `no ${type} (${party})`,
        status: months.includes(month) ? Status.Ok : missing,
        type,
      },
    ];
  });
}

export const findPapers = (
  awaited: readonly MonthlyWait[],
  rows: readonly IndexRow[],
  month: string,
): IndexRow[] =>
  rows.filter(
    (row) =>
      monthOf(row.date) === month &&
      papersOf(awaited).some(
        ({ party, type }) => row.party === party && baseTypeOf(row.docType) === type,
      ),
  );
