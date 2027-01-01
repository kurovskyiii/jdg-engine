import type { IndexRow } from '../archive/index-row.ts';
import { checkIsConfirmationOrCopy } from '../archive/variant.ts';
import { monthRange, yearOf } from '../calendar/month.ts';
import type { Catalog } from '../documents/catalog.ts';
import type { YearlyExpectation } from '../documents/document-kind.ts';
import { Importance } from '../documents/document-kind.ts';
import type { Settings } from '../settings/settings.ts';
import type { MonthRecord } from './month-record.ts';
import { Status } from './status.ts';

// Why: art. 86 Ordynacja podatkowa keeps the books until the end of the fifth year after the year
// whose tax they settle, so a year is kept to 31.12 of year + 6 with the PIT-36 filed in year + 1.
const KEPT_YEARS = 6;
const MONTHS_DUE = '01-21';

const MISSING: Readonly<Record<Importance, Status>> = {
  [Importance.Required]: Status.Bad,
  [Importance.Advised]: Status.Warn,
  [Importance.Informative]: Status.Info,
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
  readonly catalog: Catalog;
  readonly monthRecords: readonly MonthRecord[];
  readonly rows: readonly IndexRow[];
  readonly settings: Pick<Settings, 'client' | 'firstMonth'>;
  readonly today: string;
}

interface Year {
  readonly checkIsDue: (monthDay: string) => boolean;
  readonly documents: readonly IndexRow[];
  readonly issues: string[];
  readonly pending: string[];
  readonly year: string;
}

function judgeMonths(
  year: Year,
  input: YearRecordsInput,
): readonly [
  Status,
  string,
] {
  const { firstMonth } = input.settings;
  const months = monthRange(
    year.year === yearOf(firstMonth) ? firstMonth : `${year.year}-01`,
    `${year.year}-12`,
  );
  const statuses = months.map(
    (month) => input.monthRecords.find((record) => record.month === month)?.statuses.status,
  );
  const okCount = statuses.filter((status) => status === Status.Ok).length;
  const counted = `${okCount}/${months.length}`;
  if (!year.checkIsDue(MONTHS_DUE)) {
    return [
      Status.NotApplicable,
      counted,
    ];
  }
  if (okCount === months.length) {
    return [
      Status.Ok,
      counted,
    ];
  }
  const status =
    statuses.includes(Status.Bad) || statuses.includes(undefined) ? Status.Bad : Status.Warn;
  year.issues.push(`${year.year}: months OK ${counted} (see Checklist)`);
  return [
    status,
    counted,
  ];
}

interface YearKind {
  readonly expectation: YearlyExpectation;
  readonly types: readonly string[];
}

const yearKinds = ({ kinds }: Catalog): YearKind[] =>
  kinds
    .flatMap(({ types, yearly }) =>
      yearly
        ? [
            {
              expectation: yearly,
              types,
            },
          ]
        : [],
    )
    .sort((one, other) => one.expectation.due.localeCompare(other.expectation.due));

function judgeDocument(year: Year, { expectation, types }: YearKind): Status {
  const { due, importance, isExpected, label, periodOf } = expectation;
  const period = periodOf?.(year.year) ?? year.year;
  if (isExpected?.(year.documents, year.year) === false) {
    return Status.NotApplicable;
  }
  if (year.documents.some((row) => types.includes(row.docType) && row.period === period)) {
    return Status.Ok;
  }
  if (!year.checkIsDue(due)) {
    year.pending.push(`${label} from ${Number(year.year) + 1}-${due}`);
    return Status.NotApplicable;
  }
  year.issues.push(`${year.year}: no ${label}`);
  return MISSING[importance];
}

function overallStatus(statuses: readonly Status[]): Status {
  for (const status of [
    Status.Bad,
    Status.Warn,
    Status.NotApplicable,
  ]) {
    if (statuses.includes(status)) {
      return status;
    }
  }
  return Status.Ok;
}

// Why: each year-end document is judged only after its deadline in the next year.
export function buildYearRecords(input: YearRecordsInput): YearRecord[] {
  const documents = input.rows.filter((row) => !checkIsConfirmationOrCopy(row));
  const expected = yearKinds(input.catalog);
  const years: string[] = [];
  for (
    let year = Number(yearOf(input.settings.firstMonth));
    year <= Number(yearOf(input.today));
    year += 1
  ) {
    years.push(String(year));
  }
  return years.map((name) => {
    const year: Year = {
      checkIsDue: (monthDay) => input.today >= `${Number(name) + 1}-${monthDay}`,
      documents,
      issues: [],
      pending: [],
      year: name,
    };
    const [months, counted] = judgeMonths(year, input);
    const judged = expected.map((kind) => ({
      label: kind.expectation.label,
      status: judgeDocument(year, kind),
    }));
    const statuses = {
      months,
      status: overallStatus([
        months,
        ...judged.map(({ status }) => status),
      ]),
    };
    return {
      documents: judged,
      issues: year.issues,
      keepUntil: `${Number(name) + KEPT_YEARS}-12-31`,
      months: counted,
      pending: year.pending,
      statuses,
      year: name,
    };
  });
}
