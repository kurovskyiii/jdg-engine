import type { IndexRow } from '../archive/index-row.ts';
import { Section } from '../archive/section.ts';
import { Status, worstStatus } from '../archive/status.ts';
import { previousMonth } from '../calendar/month.ts';
import type { Catalog } from '../documents/catalog.ts';
import type { Ledger, LedgerMonth } from '../ledger/build-ledger.ts';
import { readDeclarationFigures } from '../ledger/declaration-figures.ts';
import type { Wait } from '../settings/rules.ts';
import { Every } from '../settings/rules.ts';
import { roundToCents, showMoney } from '../text/parse-money.ts';
import type { Outcome } from './expectations.ts';
import {
  checkIsPaper,
  collectExpected,
  judgeConfirmation,
  judgeExpected,
  shownIn,
} from './expectations.ts';
import { findUnchecked } from './find-unchecked.ts';
import type { HealthBase } from './health-base.ts';
import { checkHealthBase } from './health-base.ts';
import type { DocumentKey, DocumentLinks, MonthRecord } from './month-record.ts';

export interface MonthRecordsInput {
  readonly awaited: readonly Wait[];
  readonly catalog: Catalog;
  readonly ledger: Ledger;
  readonly months: readonly string[];
  readonly rows: readonly IndexRow[];
  readonly today: string;
}

// Why: the PDF of a document is the one a person can read, so a link goes to it first.
function linkOf(rows: readonly IndexRow[]): string | undefined {
  const [first] = [
    ...rows,
  ].sort((a, b) => Number(!a.fileName.endsWith('.pdf')) - Number(!b.fileName.endsWith('.pdf')));
  return first ? `https://drive.google.com/file/d/${first.fileId}/view` : undefined;
}

const linksOf = (documents: Readonly<Record<DocumentKey, readonly IndexRow[]>>): DocumentLinks =>
  Object.fromEntries(
    Object.entries(documents).flatMap(([key, rows]) => {
      const link = linkOf(rows);
      return link
        ? [
            [
              key,
              link,
            ],
          ]
        : [];
    }),
  );

const debtDocuments = ({ debts }: LedgerMonth): IndexRow[] =>
  debts.flatMap(({ debt }) => debt.documents);

// Why: nothing to judge is no good news, so an empty cell stays grey.
const statusOf = (statuses: readonly Status[]): Status => {
  const known = statuses.filter((status) => status !== Status.NotApplicable);
  return known.length > 0 ? worstStatus(known) : Status.NotApplicable;
};

const outcomeStatus = (outcomes: readonly Outcome[]): Status =>
  statusOf(outcomes.map(({ status }) => status));

const describeHealth = (health: HealthBase): string[] =>
  health.status === Status.Warn
    ? [
        `health base in DRA ${showMoney(health.base)} ≠ income of ${health.incomeMonth} ${showMoney(health.expected)}`,
      ]
    : [];

const PERCENT = 100;

// Why: the monthly report leaves out what is already explained, which it tells by this ending.
export const EXPLAINED = '(Adjustments)';

const explainedBy = ({ debts }: LedgerMonth): string[] => [
  ...new Set(
    debts.flatMap(({ adjustments, debt }) =>
      adjustments.map(({ amount, isShare, type }) => {
        const shown = isShare ? `${roundToCents(amount * PERCENT)}%` : showMoney(amount);
        return `${debt.party}: ${type} ${shown} ${EXPLAINED}`;
      }),
    ),
  ),
];

interface MonthOutcomes {
  readonly confirmed: readonly Outcome[];
  readonly expected: readonly Outcome[];
}

function judgeMonth(
  { ledger, rows }: Pick<MonthRecordsInput, 'ledger' | 'rows'>,
  month: string,
  { confirmed, expected }: MonthOutcomes,
): MonthRecord {
  const ledgers = {
    [Section.Expenses]: ledger.month(Section.Expenses, month),
    [Section.Income]: ledger.month(Section.Income, month),
    [Section.Pit]: ledger.month(Section.Pit, month),
    [Section.Zus]: ledger.month(Section.Zus, month),
  };
  const income = ledgers[Section.Income];
  const expenses = ledgers[Section.Expenses];
  const pit = ledgers[Section.Pit];
  const zus = ledgers[Section.Zus];
  const period = previousMonth(month);
  const health = checkHealthBase(period, readDeclarationFigures(rows));
  const unchecked = findUnchecked(rows, month);
  const inSection = (section: Section): Outcome[] =>
    expected.filter((outcome) => outcome.expected.section === section);
  const papers = expected.filter((outcome) => checkIsPaper(outcome.expected));
  const dra = outcomeStatus(inSection(Section.Zus));
  const shown = {
    diff: income.differencePct === undefined ? Status.NotApplicable : income.status,
    dra,
    expenses: statusOf([
      expenses.status,
      ...inSection(Section.Expenses).map(({ status }) => status),
      ...unchecked.expenses.map(() => Status.Warn),
    ]),
    health: health.status,
    invoice: statusOf([
      ...inSection(Section.Income).map(({ status }) => status),
      ...income.debts.map(() => Status.Ok),
    ]),
    offset: zus.explained === 0 ? Status.NotApplicable : Status.Info,
    papers: outcomeStatus(papers),
    pit: pit.status,
    received: income.status,
    upp: outcomeStatus(confirmed),
    // Why: how much is to be paid is known from the DRA, so without it the payment is missing as well.
    zus: zus.status === Status.NotApplicable ? dra : zus.status,
  };
  const counted = expected.filter((outcome) => !outcome.expected.isOptional);
  const inLedgers = [
    income,
    expenses,
    zus,
    pit,
  ];
  return {
    issues: [
      ...[
        ...counted,
        ...confirmed,
      ].flatMap(({ issue }) => issue ?? []),
      ...inLedgers.flatMap(({ issues }) => issues),
      ...inLedgers.flatMap(explainedBy),
      ...describeHealth(health),
      ...unchecked.expenses,
      ...unchecked.other,
    ],
    ledgers,
    links: linksOf({
      dra: inSection(Section.Zus).flatMap(({ documents }) => documents),
      invoice: debtDocuments(income),
      papers: papers.flatMap(({ documents }) => documents),
      pit5: debtDocuments(pit),
      pitPaid: pit.payments,
      received: income.payments,
      upp: confirmed.flatMap(({ documents }) => documents),
      zus: zus.payments,
    }),
    month,
    period,
    statuses: {
      ...shown,
      status: worstStatus([
        ...counted.map(({ status }) => status),
        ...confirmed.map(({ status }) => status),
        ...inLedgers.map(({ status }) => status),
        shown.expenses,
        shown.health,
        ...unchecked.other.map(() => Status.Warn),
      ]),
    },
  };
}

// Why: a month holds the invoices written in it with their payments, and the declarations filed in it
// for the month before.
export function buildMonthRecords(input: MonthRecordsInput): MonthRecord[] {
  const { awaited, catalog, months, rows, today } = input;
  const monthly = collectExpected(awaited, rows, catalog).filter(
    ({ every }) => every === Every.Month,
  );
  return months.map((month) => {
    const expected = monthly.flatMap((one) => {
      const period = shownIn(one, month) === month ? month : previousMonth(month);
      return (
        judgeExpected(one, rows, {
          period,
          today,
        }) ?? []
      );
    });
    return judgeMonth(input, month, {
      confirmed: expected.flatMap((outcome) => judgeConfirmation(outcome, rows, today) ?? []),
      expected,
    });
  });
}
