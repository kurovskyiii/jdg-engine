import { EntryStatus } from '../archive/entry-status.ts';
import type { IndexRow } from '../archive/index-row.ts';
import { monthChecked, readPeriodFolder, Section } from '../archive/section.ts';

export interface Unchecked {
  readonly expenses: readonly string[];
  readonly other: readonly string[];
}

export const selectUnchecked = (rows: readonly IndexRow[]): IndexRow[] =>
  rows.filter(({ status }) => status === EntryStatus.Check);

export function findUnchecked(rows: readonly IndexRow[], month: string): Unchecked {
  const expenses: string[] = [];
  const other: string[] = [];
  for (const { fileName, folder } of selectUnchecked(rows)) {
    const place = readPeriodFolder(folder);
    if (place && monthChecked(place) === month) {
      (place.section === Section.Expenses ? expenses : other).push(`check ${fileName} (Index)`);
    }
  }
  return {
    expenses,
    other,
  };
}
