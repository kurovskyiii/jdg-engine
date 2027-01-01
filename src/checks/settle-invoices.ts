import type { IndexRow } from '../archive/index-row.ts';
import { BOOKS_CURRENCY } from '../documents/document-kind.ts';

const CENT = 0.01;
const DAY_MS = 86_400_000;
// Why: a client may pay an offer before its invoice is written, and another one half a year late.
const DAYS_BEFORE = 45;
const DAYS_AFTER = 180;
// Why: after three payments it is known how long this client takes.
const KNOWN_FROM = 3;

export interface Settlement {
  readonly invoice: IndexRow;
  readonly payments: IndexRow[];
  received: number;
}

export interface Settled {
  readonly settlements: readonly Settlement[];
  // Why: money that came without an invoice.
  readonly strays: readonly IndexRow[];
}

export const checkIsForeign = ({ currency }: IndexRow): boolean =>
  currency !== '' && currency !== BOOKS_CURRENCY;

const byDate = (one: IndexRow, other: IndexRow): number =>
  one.date.localeCompare(other.date) || one.fileName.localeCompare(other.fileName);

const daysFrom = (invoice: IndexRow, payment: IndexRow): number =>
  (Date.parse(payment.date) - Date.parse(invoice.date)) / DAY_MS;

const checkIsEqual = (one: number, other: number): boolean => Math.abs(one - other) < CENT;

const median = (values: readonly number[]): number =>
  [
    ...values,
  ].sort((one, other) => one - other)[Math.floor(values.length / 2)] ?? 0;

const settle = (settlement: Settlement, payment: IndexRow, amount: number): void => {
  settlement.payments.push(payment);
  settlement.received += amount;
};

// Why: money settles the oldest debt, as an accountant books it, until the habit of the client is
// known; then a month whose confirmation is missing stays the one that is missing.
function pickByHabit(
  candidates: readonly Settlement[],
  payment: IndexRow,
  lags: readonly number[],
): Settlement | undefined {
  if (lags.length < KNOWN_FROM) {
    return candidates[0];
  }
  const usual = median(lags);
  const distance = ({ invoice }: Settlement): number =>
    Math.abs(daysFrom(invoice, payment) - usual);
  return [
    ...candidates,
  ].sort((one, other) => distance(one) - distance(other))[0];
}

// Why: one transfer may pay several invoices at once, the oldest first.
function findPaidTogether(
  candidates: readonly Settlement[],
  amount: number,
): readonly Settlement[] | undefined {
  let sum = 0;
  for (const [index, { invoice }] of candidates.entries()) {
    sum += invoice.amount ?? 0;
    if (index > 0 && checkIsEqual(sum, amount)) {
      return candidates.slice(0, index + 1);
    }
  }
  return undefined;
}

// Why: the same amount tells first, then several invoices paid at once, a payment short of a fee or a
// tax, and the rest of an invoice paid in parts; what fits none came without an invoice.
function settleOne(
  ofClient: readonly Settlement[],
  payment: IndexRow,
  lags: readonly number[],
): Settlement | undefined {
  const amount = Math.abs(payment.amount ?? 0);
  const unpaid = ofClient.filter((settlement) => settlement.payments.length === 0);
  const exact = unpaid.filter(({ invoice }) => checkIsEqual(invoice.amount ?? 0, amount));
  const together = exact.length > 0 ? undefined : findPaidTogether(unpaid, amount);
  if (together) {
    for (const settlement of together) {
      settle(settlement, payment, settlement.invoice.amount ?? 0);
    }
    return together[0];
  }
  const found =
    pickByHabit(exact.length > 0 ? exact : unpaid, payment, lags) ??
    ofClient.find(({ invoice, received }) => received + amount <= (invoice.amount ?? 0) + CENT);
  if (found) {
    settle(found, payment, amount);
  }
  return found;
}

// Why: every invoice of every client looks for its money, so nobody has to be named beforehand.
export function settleInvoices(
  invoices: readonly IndexRow[],
  payments: readonly IndexRow[],
): Settled {
  const settlements: Settlement[] = [
    ...invoices,
  ]
    .sort(byDate)
    .map((invoice) => ({
      invoice,
      payments: [],
      received: 0,
    }));
  const lagsOf = new Map<string, number[]>();
  const strays = [
    ...payments,
  ]
    .sort(byDate)
    .filter((payment) => {
      const ofClient = settlements.filter(({ invoice }) => {
        const days = daysFrom(invoice, payment);
        return invoice.party === payment.party && days >= -DAYS_BEFORE && days <= DAYS_AFTER;
      });
      const lags = lagsOf.get(payment.party) ?? [];
      const settled = settleOne(ofClient, payment, lags);
      if (settled) {
        lagsOf.set(payment.party, [
          ...lags,
          daysFrom(settled.invoice, payment),
        ]);
      }
      return !settled;
    });
  return {
    settlements,
    strays,
  };
}
