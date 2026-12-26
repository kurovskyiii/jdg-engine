import { monthRange, yearOf } from '../calendar/month.ts';
import type { Settings } from '../settings/settings.ts';
import type { IndexRow } from './index-row.ts';
import { checkIsConfirmationOrCopy } from './index-row.ts';
import type { MonthRecord } from './month-record.ts';
import { Status } from './status.ts';

// Why: art. 86 Ordynacja podatkowa keeps the books until the end of the fifth year after the year
// whose tax they settle, so a year is kept to 31.12 of year + 6 with the PIT-36 filed in year + 1.
const KEPT_YEARS = 6;
const MONTHS_DUE = '01-21';

type YearItem = 'health' | 'kpir' | 'pit36' | 'taxCert';

interface YearEndDocument {
  readonly due: string;
  readonly label: string;
  readonly missing: Status;
  readonly test: (row: IndexRow, year: string) => boolean;
}

const YEAR_END: Readonly<Record<YearItem, YearEndDocument>> = {
  kpir: {
    due: '01-21',
    label: 'KPiR',
    missing: Status.Bad,
    test: (row, year) => row.docType === 'KPiR' && row.period === year,
  },
  taxCert: {
    due: '04-01',
    label: 'tax certificate from the client',
    missing: Status.Warn,
    test: (row, year) => row.docType === 'Nonresident-Tax' && row.period === year,
  },
  pit36: {
    due: '05-01',
    label: 'PIT-36',
    missing: Status.Bad,
    test: (row, year) => row.docType === 'PIT-36' && row.period === year,
  },
  health: {
    due: '05-21',
    label: 'DRA for April (annual health settlement)',
    missing: Status.Bad,
    test: (row, year) => row.docType === 'DRA' && row.period === `${Number(year) + 1}-04`,
  },
};

export interface YearStatuses {
  readonly health: Status;
  readonly kpir: Status;
  readonly months: Status;
  readonly pit36: Status;
  readonly status: Status;
  readonly taxCert: Status;
}

export interface YearRecord {
  readonly issues: readonly string[];
  readonly keepUntil: string;
  readonly months: string;
  readonly pending: readonly string[];
  readonly statuses: YearStatuses;
  readonly year: string;
}

export interface YearRecordsInput {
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

function checkIsCertificateDue(
  { documents, year }: Year,
  { settings: { client } }: YearRecordsInput,
): boolean {
  return (
    client?.taxCertificate === true &&
    documents.some(
      (row) => row.party === client.name && row.docType === 'Invoice' && yearOf(row.date) === year,
    )
  );
}

function judgeDocument(year: Year, { test, due, missing, label }: YearEndDocument): Status {
  if (year.documents.some((row) => test(row, year.year))) {
    return Status.Ok;
  }
  if (!year.checkIsDue(due)) {
    year.pending.push(`${label} from ${Number(year.year) + 1}-${due}`);
    return Status.NotApplicable;
  }
  year.issues.push(`${year.year}: no ${label}`);
  return missing;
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
    const isCertificateDue = checkIsCertificateDue(year, input);
    const items: Readonly<Record<YearItem, Status>> = {
      kpir: judgeDocument(year, YEAR_END.kpir),
      taxCert: isCertificateDue ? judgeDocument(year, YEAR_END.taxCert) : Status.NotApplicable,
      pit36: judgeDocument(year, YEAR_END.pit36),
      health: judgeDocument(year, YEAR_END.health),
    };
    const statuses = {
      ...items,
      months,
      status: overallStatus([
        months,
        ...Object.values(items),
      ]),
    };
    return {
      issues: year.issues,
      keepUntil: `${Number(name) + KEPT_YEARS}-12-31`,
      months: counted,
      pending: year.pending,
      statuses,
      year: name,
    };
  });
}
