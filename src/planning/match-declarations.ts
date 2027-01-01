import { nextMonth, previousMonth } from '../calendar/month.ts';
import type { Figures } from '../documents/figures.ts';
import { checkIsDraFigures } from '../documents/figures.ts';
import type { FoundEntry, KnownArchive, KnownDeclaration } from './plan-entry.ts';

const CENT = 0.01;

interface PeriodDocument {
  readonly amount: number | undefined;
  readonly data: Figures | undefined;
  readonly docType: string | undefined;
  readonly party: string | undefined;
  readonly period: string | undefined;
}

const keyOf = (party: string, period: string): string => `${party}|${period}`;

export function declarationOf({
  docType,
  party = '',
  period = '',
  amount,
  data,
}: PeriodDocument): KnownDeclaration | undefined {
  if (docType !== 'DRA' && docType !== 'PIT-5') {
    return undefined;
  }
  const due = amount ?? (data && checkIsDraFigures(data) ? data.total : undefined);
  return due
    ? {
        amount: due,
        party,
        period,
      }
    : undefined;
}

export const paymentKeyOf = ({
  docType,
  party = '',
  period = '',
}: PeriodDocument): string | undefined =>
  (docType === 'Payment' && party === 'ZUS') || docType === 'PIT-Payment'
    ? keyOf(party, period)
    : undefined;

// Why: a payment made in a month usually settles the month before; one made late or ahead of time
// has the amount of another declaration that is still unpaid. Equal amounts go to the usual month
// first and then to the oldest debt, as ZUS and the tax office book them.
const periodsAround = (usual: string): string[] => {
  const before = previousMonth(usual);
  return [
    usual,
    previousMonth(before),
    before,
    nextMonth(usual),
  ];
};

export function matchDeclarations(
  entries: readonly FoundEntry[],
  known: Pick<KnownArchive, 'declarations' | 'paid'>,
): void {
  const found = entries.map((entry) => entry.found);
  const declarations = [
    ...known.declarations,
    ...found.flatMap((document) => declarationOf(document) ?? []),
  ];
  const paid = new Set(known.paid);
  for (const document of found) {
    const key = document.isPeriodAssumed ? undefined : paymentKeyOf(document);
    if (key !== undefined) {
      paid.add(key);
    }
  }
  const payments = found
    .filter((document) => document.isPeriodAssumed && paymentKeyOf(document) !== undefined)
    .sort((one, other) => (one.date ?? '').localeCompare(other.date ?? ''));
  for (const payment of payments) {
    const { party = '', period: usual, amount = 0 } = payment;
    if (usual !== undefined) {
      const period =
        periodsAround(usual).find(
          (candidate) =>
            !paid.has(keyOf(party, candidate)) &&
            declarations.some(
              (declaration) =>
                declaration.party === party &&
                declaration.period === candidate &&
                Math.abs(declaration.amount - Math.abs(amount)) < CENT,
            ),
        ) ?? usual;
      if (period !== usual) {
        payment.notes = [
          ...payment.notes,
          `counted for ${period}: its declaration has this amount and no payment yet`,
        ];
      }
      payment.period = period;
      paid.add(keyOf(party, period));
    }
  }
}
