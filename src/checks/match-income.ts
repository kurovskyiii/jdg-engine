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
  readonly unexplainedPct: number;
}

// Why: the books are in zloty, so an invoice in another currency is worth what was paid for it.
const invoicedFor = ({ invoice, received }: Settlement): number =>
  checkIsForeign(invoice) ? received : (invoice.amount ?? 0);

const describeDifference = ({ settlement: { invoice }, unexplainedPct }: Paid): string =>
  `received ${Math.abs(unexplainedPct).toFixed(1)}% ${unexplainedPct < 0 ? 'less' : 'more'} than expected for the invoice ${describeRow(invoice)}, explain it in Adjustments`;

// Why: what a client always keeps back is written down once, and a later entry replaces it, as when
// the rate of a tax changes; nothing is taken for granted because it happened before.
function standingFor(adjustments: readonly Adjustment[], invoice: IndexRow): Adjustment[] {
  const [latest] = adjustments
    .filter(
      ({ isStanding, month, party }) =>
        isStanding && party === invoice.party && month <= monthOf(invoice.date),
    )
    .sort((one, other) => other.month.localeCompare(one.month));
  return latest
    ? [
        latest,
      ]
    : [];
}

export function matchIncome({
  adjustments,
  catalog,
  rows,
}: IncomeInput): (month: string) => MonthIncome {
  const counted = (money: Money): IndexRow[] =>
    rows.filter((row) => checkCounts(catalog.kindOf(row), money, Section.Income));
  const payments = counted(Money.Paid);
  const { settlements, strays } = settleInvoices(counted(Money.Due), payments);
  const explainedBy = (some: readonly Adjustment[], { amount: invoiced = 0 }: IndexRow): number =>
    sumOf(some.map(({ amount, isShare }) => (isShare ? amount * invoiced : amount)));
  const feeOf = ({ invoice }: Settlement): number =>
    explainedBy(
      adjustments.filter(
        ({ isStanding, month, party }) =>
          !isStanding && party === invoice.party && month === monthOf(invoice.date),
      ),
      invoice,
    );
  const paid: Paid[] = settlements
    .filter((settlement) => settlement.payments.length > 0 && !checkIsForeign(settlement.invoice))
    .map((settlement) => {
      const { invoice, received } = settlement;
      const shareOf = (difference: number): number =>
        invoice.amount ? (difference / invoice.amount) * PERCENT : 0;
      const difference = received + feeOf(settlement) - (invoice.amount ?? 0);
      return {
        diffPct: shareOf(difference),
        settlement,
        unexplainedPct: shareOf(
          difference + explainedBy(standingFor(adjustments, invoice), invoice),
        ),
      };
    });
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
      unusual: paidInMonth
        .filter(({ unexplainedPct }) => Math.abs(unexplainedPct) > TOLERANCE_PCT)
        .map(describeDifference),
    };
  };
}
