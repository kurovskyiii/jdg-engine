import type { YearRecord } from '../build-year-records.ts';
import { Status } from '../status.ts';

export const yearRecordOf = (year: string, issues: readonly string[]): YearRecord => ({
  issues,
  keepUntil: `${Number(year) + 6}-12-31`,
  months: '12/12',
  pending: [],
  statuses: {
    health: Status.Ok,
    kpir: Status.Ok,
    months: Status.Ok,
    pit36: Status.Ok,
    status: Status.Ok,
    taxCert: Status.Ok,
  },
  year,
});
