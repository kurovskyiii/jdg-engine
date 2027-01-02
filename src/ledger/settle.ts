import { Section } from '../archive/section.ts';
import { checkHasVariant, Variant } from '../archive/variant.ts';
import { daysBetween } from '../calendar/deadline.ts';
import { nextMonth, previousMonth } from '../calendar/month.ts';
import { isSameMoney, roundToCents, sumOf } from '../text/parse-money.ts';
import type { Debt, Payment } from './debt.ts';
import { currencyOf, isPublic, payableOf, toleranceOf } from './debt.ts';

// Why: an offer may be paid before its invoice is written, and another one half a year late, while
// the same bill of another year is another bill.
const DAYS_BEFORE = 45;
const DAYS_AFTER = 180;
// Why: after three payments it is known how long this party takes.
const KNOWN_FROM = 3;

interface Share {
  readonly amount: number;
  readonly payment: Payment;
}

export interface Settlement {
  readonly debt: Debt;
  readonly shares: Share[];
}

export interface Settled {
  readonly settlements: readonly Settlement[];
  // Why: money that moved without a document that asks for it.
  readonly strays: readonly Payment[];
}

export const paidOf = ({ shares }: Settlement): number => sumOf(shares.map(({ amount }) => amount));

const median = (values: readonly number[]): number =>
  [
    ...values,
  ].sort((one, other) => one - other)[Math.floor(values.length / 2)] ?? 0;

const lagOf = (settlement: Settlement, payment: Payment): number =>
  daysBetween(settlement.debt.date, payment.document.date);

// Why: a purchase is paid on its day and a sale when the client likes, until three payments have shown
// what the party does; then a month whose confirmation is missing stays the one that is missing.
function usualLag(ledger: Section, lags: readonly number[]): number | undefined {
  if (lags.length >= KNOWN_FROM) {
    return median(lags);
  }
  return ledger === Section.Expenses ? 0 : undefined;
}

const checkIsOfItsMonth =
  ({ document }: Payment) =>
  ({ debt }: Settlement): boolean =>
    debt.period === document.period;

// Why: a payment whose month is a guess settles the month it was guessed for first, and without a
// habit money settles the oldest debt, as an accountant, ZUS and the tax office book it.
function pick(
  candidates: readonly Settlement[],
  payment: Payment,
  lags: readonly number[],
): Settlement | undefined {
  const usual = isPublic(payment.ledger) ? undefined : usualLag(payment.ledger, lags);
  if (usual === undefined) {
    return candidates.find(checkIsOfItsMonth(payment)) ?? candidates[0];
  }
  const distance = (settlement: Settlement): number => Math.abs(lagOf(settlement, payment) - usual);
  return [
    ...candidates,
  ].sort((one, other) => distance(one) - distance(other))[0];
}

const checkIsUnpaid = ({ shares }: Settlement): boolean => shares.length === 0;

// Why: a party that keeps a part back as agreed may still pay in full, and both settle the debt.
const checkSettles =
  ({ amount, document, original }: Payment) =>
  (settlement: Settlement): boolean => {
    const { debt } = settlement;
    const currency = currencyOf(debt);
    const paid = currency === currencyOf(document) ? amount : undefined;
    const given = original?.currency === currency ? original.amount : paid;
    return [
      payableOf(debt),
      debt.amount,
    ].some(
      (asked) =>
        asked !== undefined &&
        given !== undefined &&
        isSameMoney(asked - paidOf(settlement), given, toleranceOf(debt)),
    );
  };

// Why: one transfer may pay several debts at once, the oldest first.
function findPaidTogether(
  candidates: readonly Settlement[],
  { amount }: Payment,
): readonly Settlement[] | undefined {
  let sum = 0;
  let tolerance = 0;
  for (const [index, { debt }] of candidates.entries()) {
    sum += payableOf(debt) ?? 0;
    tolerance += toleranceOf(debt);
    if (index > 0 && isSameMoney(sum, amount, tolerance)) {
      return candidates.slice(0, index + 1);
    }
  }
  return undefined;
}

// Why: a payment usually settles the month before its own; one made late or ahead of time has the sum
// of another month near it that is still unpaid.
const periodsAround = (usual: string): string[] => {
  const before = previousMonth(usual);
  return [
    previousMonth(before),
    before,
    usual,
    nextMonth(usual),
  ];
};

// Why: a payment to ZUS or to the tax office is for a month, and any other one is looked for among
// the debts of its party around its day.
const checkIsCandidate =
  ({ document, isPartyHidden, isPeriodAssumed, ledger, party }: Payment) =>
  ({ debt }: Settlement): boolean => {
    if (debt.ledger !== ledger) {
      return false;
    }
    if (isPeriodAssumed) {
      return periodsAround(document.period).includes(debt.period);
    }
    if (document.period !== '') {
      return debt.period === document.period;
    }
    const days = daysBetween(debt.date, document.date);
    return days >= -DAYS_BEFORE && days <= DAYS_AFTER && (isPartyHidden || debt.party === party);
  };

type Finder = (
  candidates: readonly Settlement[],
  payment: Payment,
  lags: readonly number[],
) => readonly Settlement[];

const oneOf = (settlement: Settlement | undefined): readonly Settlement[] =>
  settlement
    ? [
        settlement,
      ]
    : [];

const findExact: Finder = (candidates, payment, lags) =>
  oneOf(pick(candidates.filter(checkSettles(payment)), payment, lags));

// Why: then come several debts paid at once, a payment short of a fee, and a part of a debt; one
// more payment for a month goes to that month, however much was paid for it already.
const findInexact: Finder = (near, payment, lags) => {
  const candidates = payment.isPeriodAssumed ? near.filter(checkIsOfItsMonth(payment)) : near;
  const unpaid = candidates.filter(checkIsUnpaid);
  const isPart = (settlement: Settlement): boolean =>
    paidOf(settlement) + payment.amount <= (settlement.debt.amount ?? 0);
  return (
    findPaidTogether(unpaid, payment) ??
    oneOf(
      pick(unpaid, payment, lags) ??
        candidates.find(isPart) ??
        (payment.document.period === '' ? undefined : candidates[0]),
    )
  );
};

const checkIsOverpaid = (settlement: Settlement): boolean =>
  paidOf(settlement) > (settlement.debt.amount ?? 0);

// Why: an office gives back what was settled over a year and not the payment of one month, while a
// shop gives back what was paid for a purchase.
const findGivenBack: Finder = (candidates, { ledger }) =>
  oneOf(
    candidates.findLast(checkIsOverpaid) ??
      (isPublic(ledger)
        ? undefined
        : candidates.findLast((settlement) => !checkIsUnpaid(settlement))),
  );

// Why: what names its party and its month comes before what has to guess one of them.
const checkIsGuess = ({ isPartyHidden, isPeriodAssumed }: Payment): boolean =>
  isPartyHidden || isPeriodAssumed;

const checkIsGivenBack = ({ amount }: Payment): boolean => amount < 0;

// Why: a transfer of a cent proves that an account is the owner's and pays for nothing.
const checkIsVerification = ({ document }: Payment): boolean =>
  checkHasVariant(document, Variant.Verification);

const PASSES: readonly {
  readonly find: Finder;
  readonly takes: (payment: Payment) => boolean;
}[] = [
  {
    find: findExact,
    takes: (payment) => !checkIsGivenBack(payment) && !checkIsGuess(payment),
  },
  {
    find: findExact,
    takes: (payment) => !checkIsGivenBack(payment) && checkIsGuess(payment),
  },
  // Why: the rest of a debt paid in parts is exact once the first part is known.
  {
    find: (candidates, payment, lags) => {
      const exact = findExact(candidates, payment, lags);
      return exact.length > 0 ? exact : findInexact(candidates, payment, lags);
    },
    takes: (payment) => !checkIsGivenBack(payment) && !payment.isPartyHidden,
  },
  {
    find: findGivenBack,
    takes: checkIsGivenBack,
  },
];

// Why: each of the debts paid at once takes what it asks for, and the last one what is left.
function share({ amount }: Payment, found: readonly Settlement[]): number[] {
  let left = amount;
  return found.map(({ debt }, index) => {
    const own = index === found.length - 1 ? left : (payableOf(debt) ?? 0);
    left = roundToCents(left - own);
    return own;
  });
}

// Why: one settlement serves clients, shops, ZUS and the tax office, so whatever one of them can do,
// pay in parts, at once, short or back, the others can too. What a payment settles is told by the exact
// sum first, so a part never takes the place of a full one.
export function settle(debts: readonly Debt[], payments: readonly Payment[]): Settled {
  const settlements: Settlement[] = debts.map((debt) => ({
    debt,
    shares: [],
  }));
  const lagsOf = new Map<string, number[]>();
  let left = payments.filter((payment) => !checkIsVerification(payment));
  for (const { find, takes } of PASSES) {
    left = left.filter((payment) => {
      if (!takes(payment)) {
        return true;
      }
      const key = `${payment.ledger}|${payment.party}`;
      const lags = lagsOf.get(key) ?? [];
      const found = find(settlements.filter(checkIsCandidate(payment)), payment, lags);
      const amounts = share(payment, found);
      found.forEach((settlement, index) => {
        settlement.shares.push({
          amount: amounts[index] ?? 0,
          payment,
        });
      });
      lagsOf.set(key, [
        ...lags,
        ...found.slice(0, 1).map((settlement) => lagOf(settlement, payment)),
      ]);
      return found.length === 0;
    });
  }
  return {
    settlements,
    strays: [
      ...left,
      ...payments.filter(checkIsVerification),
    ],
  };
}
