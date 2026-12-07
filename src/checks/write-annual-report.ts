import type { YearRecord } from './build-year-records.ts';
import type { Report } from './report.ts';
import { bulleted, pluralize } from './report.ts';

export function writeAnnualReport(years: readonly YearRecord[], link: string): Report | undefined {
  const failing = years.filter(({ issues }) => issues.length > 0);
  if (failing.length === 0) {
    return undefined;
  }
  const issues = failing.flatMap((year) => year.issues);
  const names = failing.map(({ year }) => year).join(', ');
  return {
    body: [
      'Status: ❌',
      `Years: ${names}`,
      '',
      'Issues:',
      ...bulleted(issues),
      '',
      `Annual sheet: ${link}`,
    ].join('\n'),
    subject: `❌ JDG - Annual / ${names} · ${pluralize(issues.length, 'issue')}`,
  };
}
