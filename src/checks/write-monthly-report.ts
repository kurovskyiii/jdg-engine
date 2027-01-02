import { Status } from '../archive/status.ts';
import { EXPLAINED } from './build-month-records.ts';
import type { MonthRecord } from './month-record.ts';
import type { Report } from './report.ts';
import { bulleted, pluralize } from './report.ts';

export interface MonthlyReportInput {
  readonly integrity: readonly string[];
  readonly link: string;
  readonly month: string;
  readonly records: readonly MonthRecord[];
  readonly unchecked: number;
  readonly unsorted: number;
}

export function writeMonthlyReport({
  records,
  month,
  unchecked,
  unsorted,
  integrity,
  link,
}: MonthlyReportInput): Report {
  const record = records.find((candidate) => candidate.month === month);
  const issues = record
    ? record.issues.filter((issue) => !issue.endsWith(EXPLAINED))
    : [
        `no data for ${month}`,
      ];
  const isOk =
    record?.statuses.status === Status.Ok && !unsorted && !unchecked && integrity.length === 0;
  const mark = isOk ? '✅' : '❌';
  const lines = [
    `Status: ${mark}`,
    `Period: ${month}`,
    `Unsorted files: ${unsorted}`,
    `Files to check: ${unchecked}`,
    `Integrity problems: ${integrity.length || '-'}`,
  ];
  if (!isOk && issues.length > 0) {
    lines.push('', 'Issues:', ...bulleted(issues));
  }
  if (integrity.length > 0) {
    lines.push('', 'Integrity:', ...bulleted(integrity));
  }
  lines.push('', `Checklist: ${link}`);
  const count =
    (isOk ? 0 : issues.length) + (unsorted ? 1 : 0) + (unchecked ? 1 : 0) + integrity.length;
  return {
    body: lines.join('\n'),
    subject: `${mark} JDG - Monthly / ${month}${isOk ? '' : ` · ${pluralize(count, 'issue')}`}`,
  };
}
