import type { Adjustment, IndexRow } from '../archive/index-row.ts';
import { Section } from '../archive/section.ts';
import { monthOf } from '../calendar/month.ts';
import { checkCounts } from '../documents/accounting.ts';
import type { Catalog } from '../documents/catalog.ts';
import { Money } from '../documents/document-kind.ts';
import { roundToCents } from '../text/parse-money.ts';
import type { Settlement } from './settle-invoices.ts';
import { checkIsForeign, settleInvoices } from './settle-invoices.ts';

const PERCENT = 100;
// Why: a fee or a rounding moves a difference a little.
const TOLERANCE_PCT = 0.2;
// Why: once is a mistake and twice may be a coincidence, while a difference seen three times is how
// this client pays: a tax withheld abroad, a fee of his bank.
const USUAL_FROM = 3;

export interface MonthIncome {
  // Why: the money that came in the month, whatever month it was invoiced in.
  readonly cash: number;
  readonly diffPct: number | undefined;
  readonly fee: number;
  readonly invoiced: number;
  readonly invoices: readonly IndexRow[];
  readonly payments: readonly IndexRow[];
  readonly received: number;
  readonly strays: readonly string[];
  readonly unpaid: readonly IndexRow[];
  readonly unusual: readonly string[];
}

export interface IncomeInput {
  readonly adjustments: readonly Adjustment[];
  readonly catalog: Catalog;
  readonly rows: readonly IndexRow[];
}

const sumOf = (amounts: readonly number[]): number =>
  roundToCents(amounts.reduce((sum, amount) => sum + amount, 0));

export const describeRow = (row: IndexRow): string =>
  `${row.party}${row.amount ? ` ${Math.abs(row.amount).toFixed(2)}` : ''} (${row.date})`;

interface Paid {
  readonly diffPct: number;
  readonly settlement: Settlement;
}

// Why: the books are in zloty, so an invoice in another currency is worth what was paid for it.
const invoicedFor = ({ invoice, received }: Settlement): number =>
  checkIsForeign(invoice) ? received : (invoice.amount ?? 0);

const checkIsNear = (one: number, other: number): boolean => Math.abs(one - other) <= TOLERANCE_PCT;

const describeDifference = ({ diffPct, settlement: { invoice } }: Paid): string =>
  `received ${Math.abs(diffPct).toFixed(1)}% ${diffPct < 0 ? 'less' : 'more'} than the invoice ${describeRow(invoice)}`;

export function matchIncome({
  adjustments,
  catalog,
  rows,
}: IncomeInput): (month: string) => MonthIncome {
  const counted = (money: Money): IndexRow[] =>
    rows.filter((row) => checkCounts(catalog.kindOf(row), money, Section.Income));
  const payments = counted(Money.Paid);
  const { settlements, strays } = settleInvoices(counted(Money.Due), payments);
  const feeOf = ({ invoice }: Settlement): number =>
    sumOf(
      adjustments
        .filter(({ month, party }) => party === invoice.party && month === monthOf(invoice.date))
        .map(({ amount }) => amount),
    );
  const paid: Paid[] = settlements
    .filter((settlement) => settlement.payments.length > 0 && !checkIsForeign(settlement.invoice))
    .map((settlement) => {
      const amount = settlement.invoice.amount ?? 0;
      return {
        diffPct: amount
          ? ((settlement.received + feeOf(settlement) - amount) / amount) * PERCENT
          : 0,
        settlement,
      };
    });
  const checkIsUsual = ({ diffPct, settlement: { invoice } }: Paid): boolean =>
    checkIsNear(diffPct, 0) ||
    paid.filter(
      (other) =>
        other.settlement.invoice.party === invoice.party && checkIsNear(other.diffPct, diffPct),
    ).length >= USUAL_FROM;
  return (month) => {
    const inMonth = settlements.filter(({ invoice }) => monthOf(invoice.date) === month);
    const paidInMonth = paid.filter(({ settlement }) => inMonth.includes(settlement));
    const straysInMonth = strays.filter(({ date }) => monthOf(date) === month);
    const compared = sumOf(paidInMonth.map(({ settlement }) => settlement.invoice.amount ?? 0));
    const fee = sumOf([
      ...new Map(
        inMonth.map((settlement) => [
          settlement.invoice.party,
          feeOf(settlement),
        ]),
      ).values(),
    ]);
    return {
      cash: sumOf(
        payments.filter(({ date }) => monthOf(date) === month).map(({ amount = 0 }) => amount),
      ),
      diffPct: compared
        ? paidInMonth.reduce(
            (sum, { diffPct, settlement }) =>
              sum + (diffPct * (settlement.invoice.amount ?? 0)) / compared,
            0,
          )
        : undefined,
      fee,
      invoiced: sumOf(inMonth.map(invoicedFor)),
      invoices: inMonth.map(({ invoice }) => invoice),
      payments: [
        ...inMonth.flatMap((settlement) => settlement.payments),
        ...straysInMonth,
      ],
      received: sumOf([
        ...inMonth.map(({ received }) => received),
        ...straysInMonth.map(({ amount = 0 }) => amount),
      ]),
      strays: straysInMonth.map((payment) => `no invoice for the payment ${describeRow(payment)}`),
      unpaid: inMonth
        .filter((settlement) => settlement.payments.length === 0)
        .map(({ invoice }) => invoice),
      unusual: paidInMonth.filter((item) => !checkIsUsual(item)).map(describeDifference),
    };
  };
}
