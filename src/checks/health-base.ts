import type { Pit5Figures } from '../archive/figures.ts';
import { Status } from '../archive/status.ts';
import { previousMonth } from '../calendar/month.ts';
import type { DeclarationFigures } from '../ledger/declaration-figures.ts';
import { isSameMoney, roundToCents } from '../text/parse-money.ts';

// Why: the minimum monthly składka zdrowotna on the tax scale, in force from February of its year to
// the next January; a DRA pays it when the income of the month is lower.
const HEALTH_MINIMUM_2025 = 314.96;
const HEALTH_MINIMUM_2026 = 432.54;
const HEALTH_MINIMUM_2027 = 445.5;
const HEALTH_MINIMUMS: readonly number[] = [
  HEALTH_MINIMUM_2025,
  HEALTH_MINIMUM_2026,
  HEALTH_MINIMUM_2027,
];
const YEAR_START = {
  cost: 0,
  inc: 0,
  rev: 0,
  soc: 0,
} as const satisfies Pit5Figures;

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
export function checkHealthBase(period: string, { dra, pit5 }: DeclarationFigures): HealthBase {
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
    (expected < declared.healthBase && HEALTH_MINIMUMS.includes(declared.health));
  return {
    base: declared.healthBase,
    expected,
    incomeMonth,
    status: isOk ? Status.Ok : Status.Warn,
  };
}
