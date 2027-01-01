import type { MonthRecord } from '../month-record.ts';
import { Status } from '../status.ts';

export const monthRecordOf = (month: string, status: Status): MonthRecord => ({
  diffPct: undefined,
  dra: 0,
  expenses: {
    issues: [],
    total: 0,
  },
  fee: 0,
  hasDra: true,
  hasUpp: true,
  health: {
    status: Status.NotApplicable,
  },
  invoiced: 0,
  isHoliday: false,
  issues: [],
  links: {},
  month,
  offset: 0,
  papers: [],
  period: month,
  pit5: 0,
  pitPaid: 0,
  received: 0,
  statuses: {
    papers: status,
    diff: status,
    dra: status,
    expenses: status,
    health: status,
    invoice: status,
    offset: status,
    pit: status,
    received: status,
    status,
    upp: status,
    zus: status,
  },
  unchecked: {
    expenses: [],
    other: [],
  },
  zusPaid: 0,
});
