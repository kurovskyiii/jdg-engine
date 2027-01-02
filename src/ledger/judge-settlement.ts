import { Status } from '../archive/status.ts';
import type { Adjustment } from '../settings/parse-adjustments.ts';
import { valueFor } from '../settings/read-cells.ts';
import { isSameMoney, roundToCents, sumOf } from '../text/parse-money.ts';
import type { Debt } from './debt.ts';
import { checkIsForeign, isPublic, payableOf, toleranceOf } from './debt.ts';
import type { Settlement } from './settle.ts';
import { paidOf } from './settle.ts';

export interface Verdict {
  readonly issue: string | undefined;
  readonly status: Status;
}

export interface JudgedDebt extends Verdict {
  readonly adjustments: readonly Adjustment[];
  readonly debt: Debt;
  // Why: what Adjustments explain of this debt.
  readonly explained: number;
  readonly paid: number;
  readonly settlement: Settlement;
}

const money = (amount: number): string => amount.toFixed(2);

const describe = ({ amount, date, ledger, party, period }: Debt): string =>
  [
    party,
    ...(amount === undefined
      ? []
      : [
          money(amount),
        ]),
    isPublic(ledger) ? `for ${period}` : `(${date})`,
  ].join(' ');

// Why: undefined when the sum of the debt is not known in zloty, and then any payment settles it.
const missingOf = (settlement: Settlement): number | undefined => {
  const payable = checkIsForeign(settlement.debt) ? undefined : payableOf(settlement.debt);
  return payable === undefined ? undefined : roundToCents(payable - paidOf(settlement));
};

// Why: a party may owe several debts of one month while a difference happened to one of them, the one
// it fits; a share is a share of each.
export function shareAdjustments(
  adjustments: readonly Adjustment[],
  settlements: readonly Settlement[],
): ReadonlyMap<Settlement, readonly Adjustment[]> {
  const shared = new Map<Settlement, Adjustment[]>();
  for (const adjustment of adjustments) {
    const { amount, isShare, month, party } = adjustment;
    const own = settlements.filter(({ debt }) => debt.party === party && debt.period === month);
    const isPaid = ({ shares }: Settlement): boolean => shares.length > 0;
    const fits = (settlement: Settlement): boolean =>
      isSameMoney(missingOf(settlement) ?? 0, amount);
    const isShort = (settlement: Settlement): boolean => (missingOf(settlement) ?? 0) * amount > 0;
    const [first] = own;
    const one =
      own.find((settlement) => isPaid(settlement) && fits(settlement)) ??
      own.find((settlement) => isPaid(settlement) && isShort(settlement)) ??
      first;
    for (const settlement of isShare ? own : own.filter((candidate) => candidate === one)) {
      shared.set(settlement, [
        ...(shared.get(settlement) ?? []),
        adjustment,
      ]);
    }
  }
  return shared;
}

const ADVICE = 'if it has a reason, write it in Adjustments';

function describeShort({ debt, shares }: Settlement, missing: number): string {
  const returned = sumOf(shares.map(({ amount }) => Math.min(amount, 0)));
  return returned < 0
    ? `${describe(debt)}: ${money(-returned)} came back, but its correction is not filed`
    : `${describe(debt)}: ${money(missing)} is missing, ${ADVICE}`;
}

// Why: these are all the states a debt may be in, the same for a client, a shop, ZUS and the tax
// office: settled, not due yet, late, short, or paid too much.
function judge(settlement: Settlement, left: number | undefined, today: string): Verdict {
  const { debt, shares } = settlement;
  const isLate = today > debt.deadline;
  const isPaid = shares.length > 0;
  if (left === undefined ? isPaid : isSameMoney(left, 0, toleranceOf(debt))) {
    return {
      issue: undefined,
      status: Status.Ok,
    };
  }
  if (left !== undefined && left < 0) {
    return {
      issue: `${describe(debt)}: paid ${money(-left)} too much, ${ADVICE}`,
      status: Status.Bad,
    };
  }
  if (isPaid && left !== undefined) {
    return {
      issue: describeShort(settlement, left),
      status: isLate ? Status.Bad : Status.Warn,
    };
  }
  return isLate
    ? {
        issue: `no payment for ${describe(debt)}`,
        status: Status.Bad,
      }
    : {
        issue: undefined,
        status: Status.Pending,
      };
}

export function judgeSettlement(
  settlement: Settlement,
  adjustments: readonly Adjustment[],
  today: string,
): JudgedDebt {
  const { debt } = settlement;
  const missing = missingOf(settlement);
  const explained = sumOf(adjustments.map((adjustment) => valueFor(adjustment, debt)));
  return {
    ...judge(
      settlement,
      missing === undefined ? undefined : roundToCents(missing - explained),
      today,
    ),
    adjustments,
    debt,
    explained,
    paid: paidOf(settlement),
    settlement,
  };
}
