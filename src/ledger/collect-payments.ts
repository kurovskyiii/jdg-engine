import type { IndexRow } from '../archive/index-row.ts';
import { Section } from '../archive/section.ts';
import { checkCounts } from '../documents/accounting.ts';
import type { Catalog } from '../documents/catalog.ts';
import { Money, UNKNOWN_PARTY } from '../documents/document-kind.ts';
import type { Debt, Payment, PaymentReading } from './debt.ts';
import { findSameGroup, findSameName } from './resolve-party.ts';

const OTHER_SIDE: Readonly<Partial<Record<Section, Section>>> = {
  [Section.Expenses]: Section.Income,
  [Section.Income]: Section.Expenses,
};

const LEDGERS: readonly Section[] = Object.values(Section);

export type PaymentReadings = ReadonlyMap<string, PaymentReading>;

const partiesIn = (debts: readonly Debt[], ledger: Section | undefined): string[] =>
  debts.filter((debt) => debt.ledger === ledger).map(({ party }) => party);

interface Side {
  readonly ledger: Section;
  readonly party: string;
}

// Why: money that comes from a shop, or goes to a client, gives back what was paid, so it belongs to
// the ledger of that party with the opposite sign.
function sideOf(
  { party }: IndexRow,
  ledger: Section,
  {
    debts,
    isNew,
  }: {
    readonly debts: readonly Debt[];
    readonly isNew: boolean;
  },
): Side {
  const own = partiesIn(debts, ledger);
  const other = OTHER_SIDE[ledger];
  const same = findSameName(own, party);
  if (same !== undefined || other === undefined || party === UNKNOWN_PARTY) {
    return {
      ledger,
      party: same ?? party,
    };
  }
  const returned = findSameName(partiesIn(debts, other), party);
  if (returned !== undefined) {
    return {
      ledger: other,
      party: returned,
    };
  }
  const group = isNew && ledger === Section.Income ? findSameGroup(own, party) : undefined;
  return {
    ledger,
    party: group ?? party,
  };
}

export function collectPayments(
  rows: readonly IndexRow[],
  {
    catalog,
    debts,
    readings = new Map(),
  }: {
    readonly catalog: Catalog;
    readonly debts: readonly Debt[];
    readonly readings?: PaymentReadings;
  },
): Payment[] {
  return rows
    .flatMap((row): Payment[] => {
      const kind = catalog.kindOf(row);
      const isReturned = checkCounts(kind, Money.Returned, ...LEDGERS);
      if (!kind?.accounting || !(isReturned || checkCounts(kind, Money.Paid, ...LEDGERS))) {
        return [];
      }
      const own = kind.accounting.ledger;
      const reading = readings.get(row.fileId);
      const { ledger, party } = sideOf(row, own, {
        debts,
        isNew: reading !== undefined,
      });
      const isStranger =
        reading !== undefined &&
        ledger === Section.Income &&
        !partiesIn(debts, ledger).includes(party);
      const size = Math.abs(row.amount ?? 0);
      return [
        {
          amount: isReturned || ledger !== own ? -size : size,
          document: row,
          isPartyHidden: party === UNKNOWN_PARTY || isStranger,
          isPeriodAssumed: reading?.isPeriodAssumed ?? false,
          ledger,
          original: reading?.original,
          party,
        },
      ];
    })
    .sort(
      (one, other) =>
        one.document.date.localeCompare(other.document.date) ||
        one.document.fileName.localeCompare(other.document.fileName),
    );
}
