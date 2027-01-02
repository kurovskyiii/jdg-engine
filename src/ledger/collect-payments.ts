import type { IndexRow } from '../archive/index-row.ts';
import { Section } from '../archive/section.ts';
import { checkCounts } from '../documents/accounting.ts';
import type { Catalog } from '../documents/catalog.ts';
import { Money } from '../documents/document-kind.ts';
import type { Debt, Payment } from './debt.ts';

const OTHER_SIDE: Readonly<Partial<Record<Section, Section>>> = {
  [Section.Expenses]: Section.Income,
  [Section.Income]: Section.Expenses,
};

const LEDGERS: readonly Section[] = Object.values(Section);

// Why: money that comes from a shop, or goes to a client, gives back what was paid, so it belongs to
// the ledger of that party with the opposite sign.
function ledgerOf({ party }: IndexRow, ledger: Section, debts: readonly Debt[]): Section {
  const other = OTHER_SIDE[ledger];
  const deals = (side: Section | undefined): boolean =>
    debts.some((debt) => debt.ledger === side && debt.party === party);
  return other !== undefined && !deals(ledger) && deals(other) ? other : ledger;
}

export function collectPayments(
  rows: readonly IndexRow[],
  catalog: Catalog,
  debts: readonly Debt[],
): Payment[] {
  return rows
    .flatMap((row) => {
      const kind = catalog.kindOf(row);
      const size = Math.abs(row.amount ?? 0);
      if (checkCounts(kind, Money.Returned, ...LEDGERS) && kind?.accounting) {
        return [
          {
            amount: -size,
            document: row,
            ledger: kind.accounting.ledger,
          },
        ];
      }
      if (!checkCounts(kind, Money.Paid, ...LEDGERS) || !kind?.accounting) {
        return [];
      }
      const own = kind.accounting.ledger;
      const ledger = ledgerOf(row, own, debts);
      return [
        {
          amount: ledger === own ? size : -size,
          document: row,
          ledger,
        },
      ];
    })
    .sort(
      (one, other) =>
        one.document.date.localeCompare(other.document.date) ||
        one.document.fileName.localeCompare(other.document.fileName),
    );
}
