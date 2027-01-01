import type { IndexRow } from '../archive/index-row.ts';
import { Section } from '../archive/section.ts';
import { checkHasVariant, Variant } from '../archive/variant.ts';
import { monthOf } from '../calendar/month.ts';
import { checkCounts } from '../documents/accounting.ts';
import type { Catalog } from '../documents/catalog.ts';
import { BOOKS_CURRENCY, Money, UNKNOWN_PARTY } from '../documents/document-kind.ts';
import { roundToCents } from '../text/parse-money.ts';

const CENT = 0.01;
const DAY_MS = 86_400_000;
// Why: a yearly bill has the same amount each year, so an invoice and its payment are looked for
// close to each other only.
const PAIR_DAYS = 45;

export interface MonthExpenses {
  readonly issues: readonly string[];
  readonly total: number;
}

interface Pair {
  readonly invoice: IndexRow;
  readonly payment: IndexRow;
}

const NOTHING_SPENT: MonthExpenses = {
  issues: [],
  total: 0,
};

// Why: a bank transfer of 0.01 that verifies an account buys nothing, so it has no invoice.
const checkIsVerification = (row: IndexRow): boolean => checkHasVariant(row, Variant.Verification);

const sumOf = ({ amount }: IndexRow): number => Math.abs(amount ?? 0);

const daysBetween = (a: IndexRow, b: IndexRow): number =>
  Math.abs(Date.parse(a.date) - Date.parse(b.date)) / DAY_MS;

const checkIsNear = (payment: IndexRow, invoice: IndexRow): boolean =>
  daysBetween(payment, invoice) <= PAIR_DAYS;

const checkIsSameParty = (payment: IndexRow, invoice: IndexRow): boolean =>
  payment.party === invoice.party;

const checkIsForeign = ({ currency }: IndexRow): boolean =>
  currency !== '' && currency !== BOOKS_CURRENCY;

const TESTS: readonly ((payment: IndexRow, invoice: IndexRow) => boolean)[] = [
  (payment, invoice) =>
    checkIsSameParty(payment, invoice) &&
    payment.currency === invoice.currency &&
    Math.abs(sumOf(payment) - sumOf(invoice)) < CENT,
  // Why: a card or a payment service hides who was paid, and the amount still tells.
  (payment, invoice) =>
    payment.party === UNKNOWN_PARTY && Math.abs(sumOf(payment) - sumOf(invoice)) < CENT,
  // Why: a price in another currency never equals the zloty charged for it, so such an invoice belongs
  // to the nearest payment to its seller.
  (payment, invoice) =>
    checkIsSameParty(payment, invoice) && checkIsForeign(invoice) && !checkIsForeign(payment),
  // Why: some layouts hide the total, and such an invoice belongs to the nearest payment left.
  (payment, invoice) => checkIsSameParty(payment, invoice) && !invoice.amount,
];

function pairUp(payments: readonly IndexRow[], invoices: readonly IndexRow[]): Pair[] {
  const pairs: Pair[] = [];
  for (const checkIsSamePurchase of TESTS) {
    for (const payment of payments) {
      const [invoice] = invoices
        .filter(
          (candidate) =>
            !pairs.some((pair) => pair.payment === payment || pair.invoice === candidate) &&
            checkIsNear(payment, candidate) &&
            checkIsSamePurchase(payment, candidate),
        )
        .sort((a, b) => daysBetween(payment, a) - daysBetween(payment, b));
      if (invoice) {
        pairs.push({
          invoice,
          payment,
        });
      }
    }
  }
  return pairs;
}

const describeRow = (row: IndexRow): string =>
  `${row.party}${row.amount ? ` ${sumOf(row).toFixed(2)}` : ''} (${row.date})`;

// Why: money leaves on the day of the payment, so an expense belongs to the month it was paid in;
// one without a payment yet is reported in the month of its invoice.
export function matchExpenses(
  rows: readonly IndexRow[],
  catalog: Catalog,
): (month: string) => MonthExpenses {
  const byDate = [
    ...rows,
  ].sort((a, b) => a.date.localeCompare(b.date) || a.fileName.localeCompare(b.fileName));
  const counted = (money: Money): IndexRow[] =>
    byDate.filter((row) => checkCounts(catalog.kindOf(row), money, Section.Expenses));
  const payments = counted(Money.Paid);
  const invoices = counted(Money.Due);
  const pairs = pairUp(payments, invoices);
  const byMonth = new Map<string, MonthExpenses>();
  const add = ({ date }: IndexRow, amount: number, issues: readonly string[]): void => {
    const month = monthOf(date);
    const spent = byMonth.get(month) ?? NOTHING_SPENT;
    byMonth.set(month, {
      issues: [
        ...spent.issues,
        ...issues,
      ],
      total: roundToCents(spent.total + amount),
    });
  };
  for (const payment of payments) {
    const isComplete =
      checkIsVerification(payment) || pairs.some((pair) => pair.payment === payment);
    add(
      payment,
      sumOf(payment),
      isComplete
        ? []
        : [
            `no invoice for the expense ${describeRow(payment)}`,
          ],
    );
  }
  for (const invoice of invoices) {
    if (!pairs.some((pair) => pair.invoice === invoice)) {
      add(invoice, 0, [
        `no payment for the expense ${describeRow(invoice)}`,
      ]);
    }
  }
  return (month) => byMonth.get(month) ?? NOTHING_SPENT;
}
