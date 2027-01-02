import type { Pit5Figures } from '../archive/figures.ts';
import { Status } from '../archive/status.ts';
import { previousMonth } from '../calendar/month.ts';
import type { DeclarationFigures } from '../ledger/declaration-figures.ts';
import { isSameMoney, roundToCents } from '../text/parse-money.ts';

// Why: the minimum monthly składka zdrowotna on the tax scale by the month it is in force from, which
// the law moves every February; undefined ends what is known, so a year without a line here raises no
// false alarm.
const HEALTH_MINIMUMS: Readonly<Record<string, number | undefined>> = {
  '2025-02': 314.96,
  '2026-02': 432.54,
  '2027-02': 445.5,
  '2028-02': undefined,
};

function healthMinimum(period: string): number | undefined {
  const from = Object.keys(HEALTH_MINIMUMS)
    .filter((month) => month <= period)
    .at(-1);
  return from === undefined ? undefined : HEALTH_MINIMUMS[from];
}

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
  const minimum = healthMinimum(period);
  const isOk =
    isSameMoney(declared.healthBase, expected) ||
    (expected < declared.healthBase &&
      (minimum === undefined || isSameMoney(declared.health, minimum)));
  return {
    base: declared.healthBase,
    expected,
    incomeMonth,
    status: isOk ? Status.Ok : Status.Warn,
  };
}
