import type { IndexRow } from '../archive/index-row.ts';
import { Section } from '../archive/section.ts';
import { checkIsConfirmationOrCopy, checkIsCorrection } from '../archive/variant.ts';
import { addDays, deadlineOf, MONTH_CLOSES } from '../calendar/deadline.ts';
import { checkIsMonth, monthOf, nextMonth } from '../calendar/month.ts';
import { checkCounts } from '../documents/accounting.ts';
import type { Catalog } from '../documents/catalog.ts';
import { Money } from '../documents/document-kind.ts';
import { valueFor } from '../settings/read-cells.ts';
import type { KeptBack, Party } from '../settings/rules.ts';
import { checkIsXml } from '../text/extension-of.ts';
import { roundToCents } from '../text/parse-money.ts';
import type { Debt } from './debt.ts';
import { readDeclarationFigures } from './declaration-figures.ts';
import { joinInvoiceCopies } from './invoice-copies.ts';

const TRADE = [
  Section.Income,
  Section.Expenses,
] as const;
const PUBLIC = [
  Section.Zus,
  Section.Pit,
] as const;
// Why: the bank may take a few days past the term printed on an invoice.
const GRACE_DAYS = 5;

const invoiceDeadline = ({ date, due }: IndexRow): string =>
  due === '' ? deadlineOf(monthOf(date), MONTH_CLOSES) : addDays(due, GRACE_DAYS);

// Why: what the documents say, before the terms agreed with the party are known.
type Declared = Omit<Debt, 'isKeptRounded' | 'keptBack'>;

const ofInvoice =
  (ledger: Section) =>
  (row: IndexRow): Declared => ({
    amount: row.amount,
    currency: row.currency,
    date: row.date,
    deadline: invoiceDeadline(row),
    documents: [
      row,
    ],
    ledger,
    month: monthOf(row.date),
    party: row.party,
    period: monthOf(row.date),
  });

// Why: a correction says by how much an earlier invoice changes, so it changes the debt and makes none
// of its own; without that invoice it is money owed back.
function applyCorrections(
  invoices: readonly Declared[],
  corrections: readonly Declared[],
): Declared[] {
  const debts = [
    ...invoices,
  ];
  for (const correction of corrections) {
    const at = debts.findLastIndex(
      ({ date, party }) => party === correction.party && date <= correction.date,
    );
    const corrected = debts[at];
    if (corrected) {
      debts[at] = {
        ...corrected,
        amount: roundToCents((corrected.amount ?? 0) + (correction.amount ?? 0)),
        documents: [
          ...corrected.documents,
          ...correction.documents,
        ],
      };
    } else {
      debts.push(correction);
    }
  }
  return debts;
}

const byDate = (one: Declared, other: Declared): number => one.date.localeCompare(other.date);

const invoicesOf =
  (rows: readonly IndexRow[], catalog: Catalog, ledger: Section) =>
  (money: Money): Declared[] =>
    rows
      .filter((row) => checkCounts(catalog.kindOf(row), money, ledger))
      .map(ofInvoice(ledger))
      .sort(byDate);

function tradeDebts(rows: readonly IndexRow[], catalog: Catalog, ledger: Section): Declared[] {
  const counted = invoicesOf(rows, catalog, ledger);
  return applyCorrections(counted(Money.Due), counted(Money.Corrected));
}

// Why: a declaration may be filed as an XML, a printout and a zip, and a calculation made anew
// replaces the one before, so a period has one debt whatever lies in its folder.
function declaredAmount(rows: readonly IndexRow[], total: number | undefined): number | undefined {
  if (total !== undefined) {
    return total;
  }
  const amounts = rows.flatMap((row) =>
    row.amount === undefined
      ? []
      : [
          row,
        ],
  );
  const last = amounts.findLast(checkIsXml) ?? amounts.at(-1);
  return last?.amount;
}

// Why: a correction that raises a declaration is paid on top of it, while one that lowers it leaves the
// money with the office, which counts it towards a later month.
const raisedAmount = (
  amount: number | undefined,
  corrections: readonly IndexRow[],
): number | undefined =>
  amount === undefined ? undefined : Math.max(amount, ...corrections.map((row) => row.amount ?? 0));

function publicDebts(rows: readonly IndexRow[], catalog: Catalog, ledger: Section): Declared[] {
  const filed = rows
    .filter(
      (row) =>
        checkCounts(catalog.kindOf(row), Money.Due, ledger) &&
        checkIsMonth(row.period) &&
        !checkIsConfirmationOrCopy(row),
    )
    .sort((one, other) => one.date.localeCompare(other.date));
  const declared = filed.filter((row) => !checkIsCorrection(row));
  const { dra } = readDeclarationFigures(rows);
  return [
    ...new Set(declared.map(({ period }) => period)),
  ]
    .sort()
    .map((period) => {
      const documents = declared.filter((row) => row.period === period);
      return {
        amount: raisedAmount(
          declaredAmount(documents, ledger === Section.Zus ? dra.get(period)?.total : undefined),
          filed.filter((row) => row.period === period && checkIsCorrection(row)),
        ),
        currency: '',
        date: documents[0]?.date ?? '',
        deadline: deadlineOf(period, MONTH_CLOSES),
        documents,
        ledger,
        month: nextMonth(period),
        party: documents[0]?.party ?? '',
        period,
      };
    });
}

// Why: a later row of a party replaces the one before, as when the rate of a tax changes.
function termsFor(parties: readonly Party[], { party, period }: Declared): KeptBack | undefined {
  return parties
    .find(({ name }) => name === party)
    ?.keptBack.filter(({ since }) => since <= period)
    .sort((one, other) => one.since.localeCompare(other.since))
    .at(-1);
}

export function collectDebts(
  allRows: readonly IndexRow[],
  catalog: Catalog,
  parties: readonly Party[],
): Debt[] {
  const rows = joinInvoiceCopies(allRows);
  return [
    ...TRADE.flatMap((ledger) => tradeDebts(rows, catalog, ledger)),
    ...PUBLIC.flatMap((ledger) => publicDebts(rows, catalog, ledger)),
  ].map((debt) => {
    const terms = termsFor(parties, debt);
    return {
      ...debt,
      isKeptRounded: terms?.isShare ?? false,
      keptBack: terms ? valueFor(terms, debt) : 0,
    };
  });
}

export const collectQuotes = (rows: readonly IndexRow[], catalog: Catalog): Debt[] =>
  TRADE.flatMap((ledger) => invoicesOf(rows, catalog, ledger)(Money.Quoted)).map((quote) => ({
    ...quote,
    isKeptRounded: false,
    keptBack: 0,
  }));
