import type { IndexRow } from '../archive/index-row.ts';
import { Status, worstStatus } from '../archive/status.ts';
import type { Deadline } from '../calendar/deadline.ts';
import { deadlineOf } from '../calendar/deadline.ts';
import { monthRange, yearOf } from '../calendar/month.ts';
import type { Catalog } from '../documents/catalog.ts';
import type { Wait } from '../settings/rules.ts';
import { Every } from '../settings/rules.ts';
import { collectExpected, judgeExpected } from './expectations.ts';
import type { MonthRecord } from './month-record.ts';

// Why: art. 86 Ordynacja podatkowa keeps the books until the end of the fifth year after the year
// whose tax they settle, so a year is kept to 31.12 of year + 6 with the PIT-36 filed in year + 1.
const KEPT_YEARS = 6;
const MONTHS_CLOSE: Deadline = {
  monthDay: '01-20',
};

export interface YearDocument {
  readonly label: string;
  readonly status: Status;
}

export interface YearStatuses {
  readonly months: Status;
  readonly status: Status;
}

export interface YearRecord {
  readonly documents: readonly YearDocument[];
  readonly issues: readonly string[];
  readonly keepUntil: string;
  readonly months: string;
  readonly pending: readonly string[];
  readonly statuses: YearStatuses;
  readonly year: string;
}

export interface YearRecordsInput {
  readonly awaited: readonly Wait[];
  readonly catalog: Catalog;
  readonly firstMonth: string;
  readonly monthRecords: readonly MonthRecord[];
  readonly rows: readonly IndexRow[];
  readonly today: string;
}

interface MonthsOfYear {
  readonly counted: string;
  readonly issue: string | undefined;
  readonly status: Status;
}

function judgeMonths(
  year: string,
  { firstMonth, monthRecords, today }: YearRecordsInput,
): MonthsOfYear {
  const months = monthRange(year === yearOf(firstMonth) ? firstMonth : `${year}-01`, `${year}-12`);
  const statuses = months.map(
    (month) => monthRecords.find((record) => record.month === month)?.statuses.status,
  );
  const okCount = statuses.filter((status) => status === Status.Ok).length;
  const counted = `${okCount}/${months.length}`;
  if (today <= deadlineOf(year, MONTHS_CLOSE) || okCount === months.length) {
    return {
      counted,
      issue: undefined,
      status: today <= deadlineOf(year, MONTHS_CLOSE) ? Status.Pending : Status.Ok,
    };
  }
  return {
    counted,
    issue: `months OK ${counted} (see Checklist)`,
    status:
      statuses.includes(Status.Bad) || statuses.includes(undefined) ? Status.Bad : Status.Warn,
  };
}

// Why: each year-end document is judged only after its deadline in the next year.
export function buildYearRecords(input: YearRecordsInput): YearRecord[] {
  const { awaited, catalog, firstMonth, rows, today } = input;
  const yearly = collectExpected(awaited, rows, catalog).filter(
    ({ every }) => every === Every.Year,
  );
  const years: string[] = [];
  for (let year = Number(yearOf(firstMonth)); year <= Number(yearOf(today)); year += 1) {
    years.push(String(year));
  }
  return years.map((year) => {
    const months = judgeMonths(year, input);
    const outcomes = yearly
      .flatMap(
        (expected) =>
          judgeExpected(expected, rows, {
            period: year,
            today,
          }) ?? [],
      )
      .sort((one, other) => one.deadline.localeCompare(other.deadline));
    return {
      documents: outcomes.map(({ expected: { label }, status }) => ({
        label,
        status,
      })),
      issues: [
        ...(months.issue === undefined
          ? []
          : [
              months.issue,
            ]),
        ...outcomes
          .filter(({ issue }) => issue !== undefined)
          .map(({ expected: { label } }) => `no ${label}`),
      ].map((issue) => `${year}: ${issue}`),
      keepUntil: `${Number(year) + KEPT_YEARS}-12-31`,
      months: months.counted,
      pending: outcomes
        .filter(({ status }) => status === Status.Pending)
        .map(({ deadline, expected: { label } }) => `${label} by ${deadline}`),
      statuses: {
        months: months.status,
        status: worstStatus([
          months.status,
          ...outcomes.map(({ status }) => status),
        ]),
      },
      year,
    };
  });
}
