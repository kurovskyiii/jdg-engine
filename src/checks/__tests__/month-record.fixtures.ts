import type { IndexRow } from '../../archive/index-row.ts';
import { Section } from '../../archive/section.ts';
import { Status } from '../../archive/status.ts';
import { SAMPLE_CATALOG } from '../../catalog/__tests__/sample-catalog.fixtures.ts';
import { LONG_AFTER } from '../../ledger/__tests__/ledger.fixtures.ts';
import type { LedgerInput, LedgerMonth } from '../../ledger/build-ledger.ts';
import { buildLedger } from '../../ledger/build-ledger.ts';
import { SAMPLE_SETTINGS } from '../../settings/__tests__/settings.fixtures.ts';
import type { MonthRecordsInput } from '../build-month-records.ts';
import { buildMonthRecords } from '../build-month-records.ts';
import type { MonthRecord } from '../month-record.ts';

type Changes = Partial<LedgerInput & MonthRecordsInput>;

// Why: a month of the sample firm as the engine judges it, from the rows of the Index alone.
export function judgedMonth(
  month: string,
  rows: readonly IndexRow[],
  changes: Changes = {},
): MonthRecord {
  const input = {
    adjustments: [],
    awaited: SAMPLE_SETTINGS.awaited,
    catalog: SAMPLE_CATALOG,
    parties: [],
    rows,
    today: LONG_AFTER,
    ...changes,
  };
  const [record] = buildMonthRecords({
    ...input,
    ledger: buildLedger(input),
    months: [
      month,
    ],
  });
  if (!record) {
    throw new Error('no record');
  }
  return record;
}

const NOTHING: LedgerMonth = {
  cash: 0,
  debts: [],
  differencePct: undefined,
  explained: 0,
  issues: [],
  owed: 0,
  paid: 0,
  payments: [],
  status: Status.NotApplicable,
};

export const monthRecordOf = (month: string, status: Status): MonthRecord => ({
  issues: [],
  ledgers: {
    [Section.Expenses]: NOTHING,
    [Section.Income]: NOTHING,
    [Section.Pit]: NOTHING,
    [Section.Zus]: NOTHING,
  },
  links: {},
  month,
  period: month,
  statuses: {
    diff: status,
    dra: status,
    expenses: status,
    health: status,
    invoice: status,
    offset: status,
    papers: status,
    pit: status,
    received: status,
    status,
    upp: status,
    zus: status,
  },
});
