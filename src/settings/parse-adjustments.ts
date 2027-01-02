import type { OwnerTable, Report, RowReading } from './owner-table.ts';
import { readRows, rowsOf, STATUS_HINT } from './owner-table.ts';
import type { Difference } from './read-cells.ts';
import { checkIsName, readDifference, readMonth } from './read-cells.ts';

export type AdjustmentColumn =
  | 'Amount'
  | 'Comment'
  | 'Document link'
  | 'Party'
  | 'Period'
  | 'Status'
  | 'Type';

export const ADJUSTMENTS: OwnerTable<AdjustmentColumn> = {
  choices: {},
  columns: [
    'Period',
    'Party',
    'Type',
    'Amount',
    'Comment',
    'Document link',
    'Status',
  ],
  hints: {
    Amount: 'What was not received or not paid: a sum such as 20.00 or a share such as 5%',
    Comment: 'Why, in your own words',
    'Document link': 'What proves it',
    Party: 'Whose payment differs: a party, ZUS or US',
    Period: 'The one month it happened in. What is missing every month belongs to Parties',
    Status: STATUS_HINT,
    Type: 'What it is: Bank fee, Overpayment offset…',
  },
  widths: {
    Amount: 110,
    Comment: 420,
    'Document link': 240,
    Party: 110,
    Period: 110,
    Status: 260,
    Type: 170,
  },
};

// Why: a difference that happened once, in one month, and has an explanation of its own.
export interface Adjustment extends Difference {
  readonly month: string;
  readonly party: string;
  readonly type: string;
}

function readAdjustment(
  row: Readonly<Record<AdjustmentColumn, string>>,
  report: Report,
): Adjustment {
  checkIsName('Party', row.Party, report);
  if (row.Type === '') {
    report('say in Type what it is, such as Bank fee');
  }
  return {
    ...readDifference('Amount', row.Amount, report),
    month: readMonth('Period', row.Period, report),
    party: row.Party,
    type: row.Type,
  };
}

export const parseAdjustments = (cells: readonly (readonly string[])[]): RowReading<Adjustment>[] =>
  readRows(rowsOf(ADJUSTMENTS, cells), readAdjustment);
