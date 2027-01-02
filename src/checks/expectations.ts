import type { IndexRow } from '../archive/index-row.ts';
import { Section } from '../archive/section.ts';
import { Status } from '../archive/status.ts';
import {
  checkHasVariant,
  checkIsConfirmationOrCopy,
  checkIsCorrection,
} from '../archive/variant.ts';
import { deadlineOf } from '../calendar/deadline.ts';
import { monthOf, nextMonth, yearOf } from '../calendar/month.ts';
import type { Catalog } from '../documents/catalog.ts';
import { baseTypeOf, DocType } from '../documents/doc-type.ts';
import type { Expectation } from '../documents/document-kind.ts';
import { Importance } from '../documents/document-kind.ts';
import { isPublic } from '../ledger/debt.ts';
import type { Wait } from '../settings/rules.ts';
import { Every } from '../settings/rules.ts';

// Why: a document some period has to have, whoever asks for it, the law or the owner; a month and a
// year are checked by the same rule.
export interface Expected {
  readonly confirmedBy: Expectation['confirmedBy'];
  readonly deadline: Expectation['deadline'];
  readonly every: Every;
  readonly importance: Importance;
  // Why: what the owner waits for begins with the first such document, since the periods before it knew
  // no such paper, while the law asks from the first month of the firm.
  readonly isFromFirst: boolean;
  // Why: an optional paper is shown as missing in its own column and never touches the month.
  readonly isOptional: boolean;
  readonly label: string;
  readonly matches: (row: IndexRow) => boolean;
  readonly periodOf: (period: string) => string;
  // Why: the ledger whose column shows it, if it is a matter of money.
  readonly section: Section | undefined;
}

export interface Outcome {
  readonly deadline: string;
  readonly documents: readonly IndexRow[];
  readonly expected: Expected;
  readonly issue: string | undefined;
  readonly status: Status;
}

const MISSING: Readonly<Record<Importance, Status>> = {
  [Importance.Required]: Status.Bad,
  [Importance.Advised]: Status.Warn,
};

const same = (period: string): string => period;

const fromLaw = ({ kinds }: Catalog): Expected[] =>
  kinds.flatMap(({ expected = [], section, types }) =>
    expected.map(
      ({ confirmedBy, deadline, every, importance, label, periodOf = same }): Expected => ({
        confirmedBy,
        deadline,
        every,
        importance,
        isFromFirst: false,
        isOptional: false,
        label,
        matches: ({ docType }) => types.includes(docType),
        periodOf,
        section,
      }),
    ),
  );

// Why: a party may sell to the owner or buy from him, and only its invoices tell which.
const ledgerOfInvoices = (
  party: string,
  rows: readonly IndexRow[],
  catalog: Catalog,
): Section | undefined =>
  rows
    .filter((row) => row.party === party && row.docType === DocType.Invoice)
    .map((row) => catalog.kindOf(row)?.section)
    .find((section) => section !== undefined) ?? Section.Income;

const fromOwner = (
  waits: readonly Wait[],
  rows: readonly IndexRow[],
  catalog: Catalog,
): Expected[] =>
  waits.map(({ deadline, every, isOptional, party, type }) => ({
    confirmedBy: undefined,
    deadline,
    every,
    importance: Importance.Advised,
    isFromFirst: true,
    isOptional,
    label: `${type} (${party})`,
    matches: (row) => row.party === party && baseTypeOf(row.docType) === type,
    periodOf: same,
    section: type === DocType.Invoice ? ledgerOfInvoices(party, rows, catalog) : undefined,
  }));

export const collectExpected = (
  waits: readonly Wait[],
  rows: readonly IndexRow[],
  catalog: Catalog,
): Expected[] => [
  ...fromLaw(catalog),
  ...fromOwner(waits, rows, catalog),
];

// Why: a paper that names no period is for the month, or the year, of its date.
function periodFor(row: IndexRow, every: Every): string {
  if (row.period !== '') {
    return row.period;
  }
  return every === Every.Month ? monthOf(row.date) : yearOf(row.date);
}

// Why: one that never came is waited for from the month under way, and a paper of a year from the year
// that closed last.
function firstPeriod(own: readonly IndexRow[], every: Every, today: string): string {
  const [first] = own.map((row) => periodFor(row, every)).sort();
  return first ?? (every === Every.Month ? monthOf(today) : String(Number(yearOf(today)) - 1));
}

// Why: the month whose row of the Checklist shows a document: what is declared for a month is declared
// in the next one.
export const shownIn = ({ section }: Expected, period: string): string =>
  section !== undefined && isPublic(section) ? nextMonth(period) : period;

export const checkIsPaper = ({ section }: Expected): boolean => section === undefined;

// Why: until its deadline a missing document is still to come, not missing; undefined when the period
// knows no such document.
export function judgeExpected(
  expected: Expected,
  rows: readonly IndexRow[],
  {
    period,
    today,
  }: {
    readonly period: string;
    readonly today: string;
  },
): Outcome | undefined {
  const { every, importance, isFromFirst, label, matches, periodOf } = expected;
  const asked = periodOf(period);
  const own = rows.filter(
    (row) => matches(row) && !checkIsConfirmationOrCopy(row) && !checkIsCorrection(row),
  );
  const documents = own.filter((row) => periodFor(row, every) === asked);
  const deadline = deadlineOf(period, expected.deadline);
  if (isFromFirst && asked < firstPeriod(own, every, today)) {
    return undefined;
  }
  if (documents.length > 0) {
    return {
      deadline,
      documents,
      expected,
      issue: undefined,
      status: Status.Ok,
    };
  }
  const isLate = today > deadline;
  return {
    deadline,
    documents,
    expected,
    issue: isLate ? `no ${label}${isFromFirst ? '' : ` for ${asked}`}` : undefined,
    status: isLate ? MISSING[importance] : Status.Pending,
  };
}

// Why: a declaration counts only once the office confirms it, so its confirmation is waited for as
// soon as the declaration itself is filed.
export function judgeConfirmation(
  { deadline, documents: confirmed, expected }: Outcome,
  rows: readonly IndexRow[],
  today: string,
): Outcome | undefined {
  const { confirmedBy, importance, label, matches } = expected;
  const [declared] = confirmed;
  if (confirmedBy === undefined || declared === undefined) {
    return undefined;
  }
  const documents = rows.filter(
    (row) => matches(row) && row.period === declared.period && checkHasVariant(row, confirmedBy),
  );
  const isLate = today > deadline;
  const missing = isLate ? MISSING[importance] : Status.Pending;
  return {
    deadline,
    documents,
    expected,
    issue:
      documents.length === 0 && isLate
        ? `no ${confirmedBy} for ${label} ${declared.period}`
        : undefined,
    status: documents.length > 0 ? Status.Ok : missing,
  };
}
