import { nextMonth } from '../calendar/month.ts';
import { EntryStatus } from '../planning/plan-entry.ts';
import type { IndexRow } from './index-row.ts';

const MONTH_FOLDER = /^Periods\/(\d{4})\/(\d\d)\/(\w+)$/;
const EXPENSES = 'Expenses';

export interface Unchecked {
  readonly expenses: readonly string[];
  readonly other: readonly string[];
}

// Why: declarations and taxes of a month are settled in the next one, where the Checklist shows them.
function shownIn({ folder }: IndexRow): string | undefined {
  const [, year, month, section] = MONTH_FOLDER.exec(folder) ?? [];
  if (section === undefined) {
    return undefined;
  }
  const own = `${year}-${month}`;
  return section === 'ZUS' || section === 'PIT' ? nextMonth(own) : own;
}

export const selectUnchecked = (rows: readonly IndexRow[]): IndexRow[] =>
  rows.filter(({ status }) => status === EntryStatus.Check);

export function findUnchecked(rows: readonly IndexRow[], month: string): Unchecked {
  const own = selectUnchecked(rows).filter((row) => shownIn(row) === month);
  const namesOf = (isExpense: boolean): string[] =>
    own
      .filter(({ folder }) => folder.endsWith(`/${EXPENSES}`) === isExpense)
      .map(({ fileName }) => `check ${fileName} (Index)`);
  return {
    expenses: namesOf(true),
    other: namesOf(false),
  };
}
