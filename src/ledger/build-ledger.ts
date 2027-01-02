import type { IndexRow } from '../archive/index-row.ts';
import { Section } from '../archive/section.ts';
import { Status, worstStatus } from '../archive/status.ts';
import { checkHasVariant, Variant } from '../archive/variant.ts';
import { deadlineOf, MONTH_CLOSES } from '../calendar/deadline.ts';
import { checkIsMonth, monthOf, nextMonth } from '../calendar/month.ts';
import type { Catalog } from '../documents/catalog.ts';
import type { Adjustment } from '../settings/parse-adjustments.ts';
import type { Party } from '../settings/rules.ts';
import { showMoney, sumOf } from '../text/parse-money.ts';
import { collectDebts } from './collect-debts.ts';
import { collectPayments } from './collect-payments.ts';
import type { Payment } from './debt.ts';
import { checkIsForeign, isPublic } from './debt.ts';
import type { JudgedDebt, Verdict } from './judge-settlement.ts';
import { judgeSettlement, shareAdjustments } from './judge-settlement.ts';
import { settle } from './settle.ts';

const PERCENT = 100;

export interface LedgerMonth {
  // Why: the money that moved in the month itself, whatever it was for.
  readonly cash: number;
  readonly debts: readonly JudgedDebt[];
  readonly differencePct: number | undefined;
  readonly explained: number;
  readonly issues: readonly string[];
  readonly owed: number;
  readonly paid: number;
  readonly payments: readonly IndexRow[];
  readonly status: Status;
}

export interface Ledger {
  // Why: an adjustment that explains no debt is a slip of the owner, and is told to him.
  readonly idle: readonly Adjustment[];
  month(ledger: Section, month: string): LedgerMonth;
}

export interface LedgerInput {
  readonly adjustments: readonly Adjustment[];
  readonly catalog: Catalog;
  readonly parties: readonly Party[];
  readonly rows: readonly IndexRow[];
  readonly today: string;
}

const monthOfStray = ({ document, ledger }: Payment): string =>
  isPublic(ledger) && checkIsMonth(document.period)
    ? nextMonth(document.period)
    : monthOf(document.date);

// Why: a cost without an invoice is lost, while a sale may have been made without one, so the first is
// wrong and the second only worth a look; a DRA is waited for by itself, a payment for a whole year
// settles its return, and a transfer of a cent that verifies an account buys nothing.
function judgeStray({ amount, document, ledger }: Payment, today: string): Verdict {
  const isFine =
    amount < 0 ||
    ledger === Section.Zus ||
    checkHasVariant(document, Variant.Verification) ||
    (ledger === Section.Pit && !checkIsMonth(document.period));
  if (isFine) {
    return {
      issue: undefined,
      status: Status.Ok,
    };
  }
  if (today <= deadlineOf(monthOf(document.date), MONTH_CLOSES)) {
    return {
      issue: undefined,
      status: Status.Pending,
    };
  }
  const asked = ledger === Section.Pit ? 'PIT-5' : 'invoice';
  return {
    issue: `no ${asked} for the payment ${document.party} ${showMoney(amount)} (${document.date})`,
    status: ledger === Section.Expenses ? Status.Bad : Status.Warn,
  };
}

// Why: the books are in zloty, so a debt in another currency is worth what was paid for it.
const owedFor = ({ debt, paid }: JudgedDebt): number =>
  checkIsForeign(debt) ? paid : (debt.amount ?? paid);

function differenceOf(debts: readonly JudgedDebt[]): number | undefined {
  const compared = debts.filter(
    ({ debt, settlement }) =>
      settlement.shares.length > 0 && !checkIsForeign(debt) && debt.amount !== undefined,
  );
  const owed = sumOf(compared.map(owedFor));
  const received = sumOf(compared.map(({ explained, paid }) => paid + explained));
  return owed === 0 ? undefined : ((received - owed) / owed) * PERCENT;
}

export function buildLedger(input: LedgerInput): Ledger {
  const { adjustments, catalog, parties, rows, today } = input;
  const debts = collectDebts(rows, catalog, parties);
  const payments = collectPayments(rows, {
    catalog,
    debts,
  });
  const { settlements, strays } = settle(debts, payments);
  const shared = shareAdjustments(adjustments, settlements);
  const judged = settlements.map((settlement) =>
    judgeSettlement(settlement, shared.get(settlement) ?? [], today),
  );
  const used = new Set(
    [
      ...shared.values(),
    ].flat(),
  );
  return {
    idle: adjustments.filter((adjustment) => !used.has(adjustment)),
    month: (ledger, month) => {
      const inMonth = judged.filter(({ debt }) => debt.ledger === ledger && debt.month === month);
      const ownStrays = strays.filter(
        (stray) => stray.ledger === ledger && monthOfStray(stray) === month,
      );
      const strayVerdicts = ownStrays.map((stray) => judgeStray(stray, today));
      const all = [
        ...inMonth,
        ...strayVerdicts,
      ];
      return {
        cash: sumOf(
          payments
            .filter(
              (payment) => payment.ledger === ledger && monthOf(payment.document.date) === month,
            )
            .map(({ amount }) => amount),
        ),
        debts: inMonth,
        differencePct: differenceOf(inMonth),
        explained: sumOf(inMonth.map(({ explained }) => explained)),
        issues: all.flatMap(({ issue }) => issue ?? []),
        owed: sumOf(inMonth.map(owedFor)),
        paid: sumOf([
          ...inMonth.map(({ paid }) => paid),
          ...ownStrays.map(({ amount }) => Math.max(amount, 0)),
        ]),
        payments: [
          ...inMonth.flatMap(({ settlement }) =>
            settlement.shares.map(({ payment }) => payment.document),
          ),
          ...ownStrays.map(({ document }) => document),
        ],
        status:
          all.length > 0 ? worstStatus(all.map(({ status }) => status)) : Status.NotApplicable,
      };
    },
  };
}
