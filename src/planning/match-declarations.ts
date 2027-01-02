import type { Figures } from '../archive/figures.ts';
import { checkIsDraFigures } from '../archive/figures.ts';
import { Section } from '../archive/section.ts';
import { nextMonth, previousMonth } from '../calendar/month.ts';
import { checkCounts } from '../documents/accounting.ts';
import type { DocumentKind } from '../documents/document-kind.ts';
import { Money } from '../documents/document-kind.ts';
import { isSameMoney } from '../text/parse-money.ts';
import type { FoundEntry, KnownArchive, KnownDeclaration } from './plan-entry.ts';

interface PeriodDocument {
  readonly amount: number | undefined;
  readonly data: Figures | undefined;
  readonly period: string | undefined;
}

const keyOf = (ledger: Section, period: string): string => `${ledger}|${period}`;

// Why: only ZUS and the tax are declared for a month and then paid, so only they have a period that
// a payment may miss.
const declaredLedger = (kind: DocumentKind | undefined, money: Money): Section | undefined =>
  checkCounts(kind, money, Section.Zus, Section.Pit) ? kind?.accounting?.ledger : undefined;

export function declarationOf(
  kind: DocumentKind | undefined,
  { amount, data, period = '' }: PeriodDocument,
): KnownDeclaration | undefined {
  const ledger = declaredLedger(kind, Money.Due);
  const due = amount ?? (data && checkIsDraFigures(data) ? data.total : undefined);
  return ledger && due
    ? {
        amount: due,
        ledger,
        period,
      }
    : undefined;
}

export function paymentKeyOf(
  kind: DocumentKind | undefined,
  { period = '' }: Pick<PeriodDocument, 'period'>,
): string | undefined {
  const ledger = declaredLedger(kind, Money.Paid);
  return ledger && keyOf(ledger, period);
}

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
    ...found.flatMap((document) => declarationOf(document.kind, document) ?? []),
  ];
  const paid = new Set(known.paid);
  for (const document of found) {
    const key = document.isPeriodAssumed ? undefined : paymentKeyOf(document.kind, document);
    if (key !== undefined) {
      paid.add(key);
    }
  }
  const payments = found
    .filter((document) => document.isPeriodAssumed && declaredLedger(document.kind, Money.Paid))
    .sort((one, other) => (one.date ?? '').localeCompare(other.date ?? ''));
  for (const payment of payments) {
    const { amount = 0, kind, period: usual } = payment;
    const ledger = declaredLedger(kind, Money.Paid);
    if (ledger && usual !== undefined) {
      const period =
        periodsAround(usual).find(
          (candidate) =>
            !paid.has(keyOf(ledger, candidate)) &&
            declarations.some(
              (declaration) =>
                declaration.ledger === ledger &&
                declaration.period === candidate &&
                isSameMoney(declaration.amount, Math.abs(amount)),
            ),
        ) ?? usual;
      if (period !== usual) {
        payment.notes = [
          ...payment.notes,
          `counted for ${period}: its declaration has this amount and no payment yet`,
        ];
      }
      payment.period = period;
      paid.add(keyOf(ledger, period));
    }
  }
}
