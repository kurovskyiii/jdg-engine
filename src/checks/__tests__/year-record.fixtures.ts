import { Status } from '../../archive/status.ts';
import type { YearRecord } from '../build-year-records.ts';

export const yearRecordOf = (year: string, issues: readonly string[]): YearRecord => ({
  documents: [],
  issues,
  keepUntil: `${Number(year) + 6}-12-31`,
  months: '12/12',
  pending: [],
  statuses: {
    months: Status.Ok,
    status: Status.Ok,
  },
  year,
});
