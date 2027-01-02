import type { Pit5Figures } from '../archive/figures.ts';
import { Status } from '../archive/status.ts';
import { previousMonth, yearOf } from '../calendar/month.ts';
import type { DeclarationFigures } from '../ledger/declaration-figures.ts';
import { isSameMoney, roundToCents } from '../text/parse-money.ts';

const YEAR_START = {
  cost: 0,
  inc: 0,
  rev: 0,
  soc: 0,
} as const satisfies Pit5Figures;

// Why: the minimum changes every February, so December and the January after it belong to one year.
const contributionYear = (period: string): string => yearOf(previousMonth(period));

// Why: a month with less income is declared on the minimum base, which the law moves every year and
// the declarations show by themselves: nobody declares less than the minimum, so a base above the income
// is the minimum only while no other month of the same year has a lower one.
function checkMayBeMinimum(period: string, { dra }: DeclarationFigures): boolean {
  const own = dra.get(period)?.healthBase ?? 0;
  return [
    ...dra,
  ].every(
    ([other, { healthBase }]) =>
      contributionYear(other) !== contributionYear(period) ||
      healthBase >= own ||
      isSameMoney(healthBase, own),
  );
}

export type HealthBase =
  | {
      readonly base: number;
      readonly expected: number;
      readonly incomeMonth: string;
      readonly status: Status.Ok | Status.Warn;
    }
  | {
      readonly status: Status.NotApplicable;
    };

// Why: on the tax scale the DRA for a month is based on the income of the month before, the
// difference of two year-to-date PIT-5 figures.
export function checkHealthBase(period: string, figures: DeclarationFigures): HealthBase {
  const { dra, pit5 } = figures;
  const declared = dra.get(period);
  const incomeMonth = previousMonth(period);
  const upTo = pit5.get(incomeMonth);
  const before = incomeMonth.endsWith('-01') ? YEAR_START : pit5.get(previousMonth(incomeMonth));
  if (!declared || !upTo || !before) {
    return {
      status: Status.NotApplicable,
    };
  }
  const expected = roundToCents(upTo.inc - upTo.soc - (before.inc - before.soc));
  const isOk =
    isSameMoney(declared.healthBase, expected) ||
    (expected < declared.healthBase && checkMayBeMinimum(period, figures));
  return {
    base: declared.healthBase,
    expected,
    incomeMonth,
    status: isOk ? Status.Ok : Status.Warn,
  };
}
