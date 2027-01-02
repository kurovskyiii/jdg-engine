import type { Adjustment, IndexRow } from '../archive/index-row.ts';
import { Section } from '../archive/section.ts';
import {
  checkHasVariant,
  checkIsConfirmationOrCopy,
  checkIsCorrection,
  Variant,
} from '../archive/variant.ts';
import { previousMonth } from '../calendar/month.ts';
import { checkCounts } from '../documents/accounting.ts';
import type { Catalog } from '../documents/catalog.ts';
import { DocType } from '../documents/doc-type.ts';
import { Money } from '../documents/document-kind.ts';
import type { Profile } from '../settings/rules.ts';
import { roundToCents } from '../text/parse-money.ts';
import { findAwaited, findPapers } from './awaited-documents.ts';
import { readDeclarationFigures } from './declaration-figures.ts';
import { findUnchecked } from './find-unchecked.ts';
import { checkHealthBase } from './health-base.ts';
import { joinInvoiceCopies } from './invoice-copies.ts';
import { judgeMonth } from './judge-month.ts';
import { matchExpenses } from './match-expenses.ts';
import { matchIncome } from './match-income.ts';
import type { DocumentLinks, MonthRecord } from './month-record.ts';
import { readExpectations } from './monthly-expectations.ts';

export interface MonthRecordsInput {
  readonly adjustments: readonly Adjustment[];
  readonly catalog: Catalog;
  readonly months: readonly string[];
  readonly rows: readonly IndexRow[];
  readonly settings: Pick<Profile, 'awaited'>;
  readonly today: string;
}

// Why: the PDF of a declaration is the one a person can read, so a link goes to it first.
function linkOf(rows: readonly IndexRow[]): string | undefined {
  const [first] = [
    ...rows,
  ].sort((a, b) => Number(!a.fileName.endsWith('.pdf')) - Number(!b.fileName.endsWith('.pdf')));
  return first ? `https://drive.google.com/file/d/${first.fileId}/view` : undefined;
}

function linksOf(
  documents: Readonly<Record<keyof DocumentLinks, readonly IndexRow[]>>,
): DocumentLinks {
  return Object.fromEntries(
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
}

const totalOf = (rows: readonly IndexRow[]): number =>
  roundToCents(rows.reduce((sum, { amount }) => sum + Math.abs(amount ?? 0), 0));

const checkIsReadableDeclaration = (row: IndexRow): boolean =>
  !checkIsConfirmationOrCopy(row) && !/\.xsl$|\.zip$/.test(row.fileName);

const adjusted = (adjustments: readonly Adjustment[], party: string, month: string): number =>
  roundToCents(
    adjustments
      .filter(
        (adjustment) =>
          !adjustment.isStanding && adjustment.party === party && adjustment.month === month,
      )
      .reduce((sum, { amount }) => sum + amount, 0),
  );

// Why: a month holds the invoices written in it with their payments, and the declarations filed in it
// for the month before.
export function buildMonthRecords({
  rows: allRows,
  adjustments,
  catalog,
  months,
  settings,
  today,
}: MonthRecordsInput): MonthRecord[] {
  const rows = joinInvoiceCopies(allRows);
  const figures = readDeclarationFigures(rows);
  const expensesOf = matchExpenses(rows, catalog);
  const expected = readExpectations(catalog);
  const counted = (money: Money, ledger: Section): IndexRow[] =>
    rows.filter((row) => checkCounts(catalog.kindOf(row), money, ledger));
  const incomeOf = matchIncome({
    adjustments,
    catalog,
    rows,
  });
  const declarations = counted(Money.Due, Section.Zus);
  const zusPaid = counted(Money.Paid, Section.Zus);
  const taxDue = counted(Money.Due, Section.Pit);
  const taxPaid = counted(Money.Paid, Section.Pit);
  return months.map((month) => {
    const period = previousMonth(month);
    const forPeriod = (candidates: readonly IndexRow[]): IndexRow[] =>
      candidates.filter((row) => row.period === period);
    const draDocuments = forPeriod(declarations).filter(
      (row) => checkIsReadableDeclaration(row) && !checkIsCorrection(row),
    );
    const upps = forPeriod(declarations).filter((row) => checkHasVariant(row, Variant.Upp));
    const zusPayments = forPeriod(zusPaid);
    const pit5s = forPeriod(taxDue);
    const pitPayments = forPeriod(taxPaid);
    const income = incomeOf(month);
    const declaredTotal = figures.dra.get(period)?.total;
    return judgeMonth(
      {
        awaited: findAwaited(settings.awaited, rows, {
          month,
          today,
        }),
        dra: declaredTotal
          ? declaredTotal
          : totalOf(draDocuments.filter(({ fileName }) => /\.xml$/.test(fileName))),
        expenses: expensesOf(month),
        hasDra: draDocuments.length > 0,
        hasUpp: upps.length > 0,
        health: checkHealthBase(period, figures),
        income,
        isHoliday: forPeriod(rows).some(({ docType }) => docType === DocType.RwsDecision),
        links: linksOf({
          dra: draDocuments,
          invoice: income.invoices,
          papers: findPapers(settings.awaited, rows, month),
          pit5: pit5s,
          pitPaid: pitPayments,
          received: income.payments,
          upp: upps,
          zus: zusPayments,
        }),
        month,
        offset: adjusted(adjustments, Section.Zus, period),
        period,
        pit5: totalOf(pit5s),
        pitPaid: totalOf(pitPayments),
        unchecked: findUnchecked(allRows, month),
        zusPaid: totalOf(zusPayments),
      },
      {
        expected,
        today,
      },
    );
  });
}
